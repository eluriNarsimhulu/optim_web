import mongoose from 'mongoose';
import jwt from 'jsonwebtoken';
import { Analysis } from '../models/Analysis.js';
import { Patient } from '../models/Patient.js';
import { User } from '../models/User.js';
import { env } from '../config/env.js';
import { AUTH_COOKIE_NAME } from '../middleware/auth.js';
import { ApiError, asyncHandler } from '../middleware/errorHandler.js';
import {
  attachAuthorizedImageUrls,
  createSignedDirectUpload,
  deleteAnalysisStoredAssets,
  deleteCloudinaryAsset,
  fetchAuthenticatedAsset,
  uploadAnalysisImage,
  verifyImageAccessToken,
  verifySignedUploadReceipt,
} from '../services/imageStorageService.js';

function parseJsonField(raw, fallback) {
  if (raw === undefined || raw === null || raw === '') return fallback;
  if (typeof raw === 'object') return raw;
  try {
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

export const getUploadSignature = asyncHandler(async (req, res) => {
  const analysisId = new mongoose.Types.ObjectId().toString();
  const kind = ['original', 'overlay', 'mask'].includes(req.body?.kind)
    ? req.body.kind
    : 'original';

  const signed = createSignedDirectUpload({
    doctorId: req.user._id,
    analysisId,
    kind,
  });

  res.status(200).json(signed);
});

export const createAnalysis = asyncHandler(async (req, res) => {
  const {
    patientId,
    segmentationOverlayBase64,
    segmentationMaskBase64,
    notes,
    modelInfo,
    uploadReceiptToken,
    preuploadedOriginalAsset,
  } = req.body;

  if (!req.file && !preuploadedOriginalAsset) {
    throw new ApiError(400, 'Original fundus image is required');
  }

  if (!patientId) {
    throw new ApiError(400, 'Patient selection is required');
  }

  const patient = await Patient.findOne({
    _id: patientId,
    doctorId: req.user._id,
  });

  if (!patient) {
    throw new ApiError(404, 'Selected patient not found');
  }

  let analysisId = new mongoose.Types.ObjectId();
  let originalAsset = null;
  let segmentationOverlayAsset = null;
  let segmentationMaskAsset = null;
  const uploadedDuringRequest = [];

  try {
    if (req.file) {
      originalAsset = await uploadAnalysisImage({
        input: req.file.buffer,
        analysisId,
        kind: 'original',
      });
      uploadedDuringRequest.push(originalAsset);
    } else {
      const parsedOriginal = parseJsonField(preuploadedOriginalAsset, null);
      const receipt = verifySignedUploadReceipt(uploadReceiptToken, req.user._id);
      if (
        !parsedOriginal ||
        parsedOriginal.publicId !== receipt.publicId
      ) {
        throw new ApiError(400, 'Direct upload metadata does not match signed receipt');
      }
      if (mongoose.Types.ObjectId.isValid(receipt.analysisId)) {
        analysisId = new mongoose.Types.ObjectId(receipt.analysisId);
      }
      originalAsset = {
        publicId: String(parsedOriginal.publicId),
        assetId: String(parsedOriginal.assetId || ''),
        resourceType: String(parsedOriginal.resourceType || 'image'),
        deliveryType: 'authenticated',
        format: String(parsedOriginal.format || ''),
        width: typeof parsedOriginal.width === 'number' ? parsedOriginal.width : null,
        height: typeof parsedOriginal.height === 'number' ? parsedOriginal.height : null,
        bytes: typeof parsedOriginal.bytes === 'number' ? parsedOriginal.bytes : null,
        version: typeof parsedOriginal.version === 'number' ? parsedOriginal.version : null,
      };
    }

    if (segmentationOverlayBase64) {
      segmentationOverlayAsset = await uploadAnalysisImage({
        input: segmentationOverlayBase64,
        analysisId,
        kind: 'overlay',
      });
      if (segmentationOverlayAsset) {
        uploadedDuringRequest.push(segmentationOverlayAsset);
      }
    }

    if (segmentationMaskBase64) {
      segmentationMaskAsset = await uploadAnalysisImage({
        input: segmentationMaskBase64,
        analysisId,
        kind: 'mask',
      });
      if (segmentationMaskAsset) {
        uploadedDuringRequest.push(segmentationMaskAsset);
      }
    }

    const segInput = parseJsonField(req.body.segmentationResult, {});
    const clsInput = parseJsonField(req.body.classificationResult, {});
    const advInput = parseJsonField(req.body.advancedClassificationResult, {});

    const parsedCdr =
      req.body.cdrValue !== undefined && req.body.cdrValue !== '' && req.body.cdrValue !== null
        ? Number(req.body.cdrValue)
        : segInput.cdr !== undefined && segInput.cdr !== null
          ? Number(segInput.cdr)
          : null;

    const cdrValue = parsedCdr !== null && !Number.isNaN(parsedCdr) ? parsedCdr : null;

    const analysis = await Analysis.create({
      _id: analysisId,
      doctorId: req.user._id,
      doctorName: req.user.name,
      patientId: patient._id,
      originalImageUrl: `/api/analyses/${analysisId}/images/original`,
      segmentationOverlayUrl: segmentationOverlayAsset
        ? `/api/analyses/${analysisId}/images/overlay`
        : '',
      segmentationMaskUrl: segmentationMaskAsset
        ? `/api/analyses/${analysisId}/images/mask`
        : '',
      originalAsset,
      segmentationOverlayAsset,
      segmentationMaskAsset,
      segmentationResult: {
        cdr: cdrValue,
        diagnosis: String(segInput.diagnosis || ''),
        available: Boolean(
          segInput.available ?? (cdrValue !== null || Boolean(segmentationOverlayAsset))
        ),
      },
      classificationResult: {
        predictedClass: String(clsInput.predictedClass || ''),
        probabilities: clsInput.probabilities || {},
        available: Boolean(clsInput.available ?? Boolean(clsInput.predictedClass)),
      },
      advancedClassificationResult: {
        predictedClass: String(advInput.predictedClass || ''),
        confidence:
          advInput.confidence !== undefined && advInput.confidence !== null
            ? Number(advInput.confidence)
            : null,
        probabilities: advInput.probabilities || {},
        available: Boolean(advInput.available ?? Boolean(advInput.predictedClass)),
      },
      cdrValue,
      modelInfo: String(modelInfo || 'OphthalAI Glaucoma Suite'),
      notes: String(notes || '').trim(),
      analysisDate: new Date(),
    });

    patient.lastExamAt = analysis.analysisDate;
    await patient.save();

    const populated = await Analysis.findById(analysis._id)
      .populate('patientId', 'patientName patientCode age gender')
      .lean();

    res.status(201).json({
      analysis: attachAuthorizedImageUrls(populated, req.user._id),
    });
  } catch (err) {
    // Cleanup any assets uploaded during this failed request to prevent orphaned files
    for (const asset of uploadedDuringRequest) {
      try {
        await deleteCloudinaryAsset(asset);
      } catch (cleanupErr) {
        console.error('Failed to clean up orphaned Cloudinary asset:', cleanupErr.message);
      }
    }
    throw err;
  }
});

export const listAnalyses = asyncHandler(async (req, res) => {
  const {
    search = '',
    classification = '',
    stage = '',
    sortBy = 'date',
    sortOrder = 'desc',
    page = '1',
    limit = '10',
  } = req.query;

  const filter = { doctorId: req.user._id };

  if (classification) {
    filter['classificationResult.predictedClass'] = new RegExp(
      `^${String(classification).trim()}$`,
      'i'
    );
  }

  if (stage) {
    filter['advancedClassificationResult.predictedClass'] = String(stage).trim();
  }

  if (String(search).trim()) {
    const regex = new RegExp(
      String(search).trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'),
      'i'
    );
    const matchingPatients = await Patient.find({
      doctorId: req.user._id,
      $or: [{ patientName: regex }, { patientCode: regex }],
    })
      .select('_id')
      .lean();

    filter.patientId = { $in: matchingPatients.map((p) => p._id) };
  }

  const pageNum = Math.max(1, parseInt(String(page), 10) || 1);
  const limitNum = Math.min(50, Math.max(1, parseInt(String(limit), 10) || 10));
  const dir = sortOrder === 'asc' ? 1 : -1;
  const sortField = sortBy === 'cdr' ? 'cdrValue' : 'analysisDate';

  const [analyses, total] = await Promise.all([
    Analysis.find(filter)
      .populate('patientId', 'patientName patientCode age gender')
      .sort({ [sortField]: dir, _id: dir })
      .skip((pageNum - 1) * limitNum)
      .limit(limitNum)
      .lean(),
    Analysis.countDocuments(filter),
  ]);

  res.status(200).json({
    analyses: analyses.map((a) => attachAuthorizedImageUrls(a, req.user._id)),
    pagination: {
      total,
      page: pageNum,
      limit: limitNum,
      totalPages: Math.max(1, Math.ceil(total / limitNum)),
    },
  });
});

export const getAnalysisById = asyncHandler(async (req, res) => {
  const analysis = await Analysis.findOne({
    _id: req.params.id,
    doctorId: req.user._id,
  })
    .populate(
      'patientId',
      'patientName patientCode age gender contactInformation medicalHistory'
    )
    .lean();

  if (!analysis) {
    throw new ApiError(404, 'Analysis report not found');
  }

  res.status(200).json({
    analysis: attachAuthorizedImageUrls(analysis, req.user._id),
  });
});

export const getPatientAnalyses = asyncHandler(async (req, res) => {
  const patient = await Patient.findOne({
    _id: req.params.id,
    doctorId: req.user._id,
  }).lean();

  if (!patient) {
    throw new ApiError(404, 'Patient not found');
  }

  const analyses = await Analysis.find({
    doctorId: req.user._id,
    patientId: patient._id,
  })
    .sort({ analysisDate: -1 })
    .lean();

  res.status(200).json({
    patient,
    analyses: analyses.map((a) => attachAuthorizedImageUrls(a, req.user._id)),
  });
});

/**
 * Authorized image proxy serving authenticated Cloudinary medical images.
 * Accepts either the standard authenticated session cookie/Bearer token OR a
 * short-lived (5m) analysis-scoped signed image token issued to that doctor.
 */
export const streamAnalysisImage = asyncHandler(async (req, res) => {
  const { id, kind } = req.params;
  if (!['original', 'overlay', 'mask'].includes(kind)) {
    throw new ApiError(400, 'Invalid image type requested');
  }

  let doctorId = null;

  if (req.query.token) {
    try {
      const decoded = verifyImageAccessToken(req.query.token);
      if (decoded.analysisId !== String(id) || decoded.kind !== kind) {
        throw new ApiError(403, 'Image access token does not match requested resource');
      }
      doctorId = decoded.sub;
    } catch (err) {
      if (err instanceof ApiError) throw err;
      throw new ApiError(401, 'Image access token is invalid or expired');
    }
  } else {
    let sessionToken = req.cookies?.[AUTH_COOKIE_NAME];
    if (!sessionToken && req.headers.authorization?.startsWith('Bearer ')) {
      sessionToken = req.headers.authorization.slice(7).trim();
    }
    if (!sessionToken) {
      throw new ApiError(401, 'Authentication required');
    }
    const decoded = jwt.verify(sessionToken, env.jwtSecret);
    const user = await User.findById(decoded.sub).select('_id isEmailVerified').lean();
    if (!user) {
      throw new ApiError(401, 'User account not found');
    }
    if (!user.isEmailVerified) {
      throw new ApiError(403, 'Email verification required');
    }
    doctorId = String(user._id);
  }

  const analysis = await Analysis.findOne({
    _id: id,
    doctorId,
  }).lean();

  if (!analysis) {
    throw new ApiError(404, 'Analysis report not found');
  }

  const asset =
    kind === 'original'
      ? analysis.originalAsset
      : kind === 'overlay'
        ? analysis.segmentationOverlayAsset
        : analysis.segmentationMaskAsset;

  if (!asset || !asset.publicId) {
    throw new ApiError(404, 'Requested image asset is not available');
  }

  const { buffer, contentType } = await fetchAuthenticatedAsset(asset);

  res.setHeader('Content-Type', contentType);
  res.setHeader('Cache-Control', 'private, no-store, max-age=0');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.status(200).send(buffer);
});

export const deleteAnalysis = asyncHandler(async (req, res) => {
  const analysis = await Analysis.findOne({
    _id: req.params.id,
    doctorId: req.user._id,
  });

  if (!analysis) {
    throw new ApiError(404, 'Analysis report not found');
  }

  await deleteAnalysisStoredAssets(analysis);
  await analysis.deleteOne();

  res.status(200).json({ message: 'Analysis report deleted successfully' });
});
