import { Analysis } from '../models/Analysis.js';
import { Patient } from '../models/Patient.js';
import { ApiError, asyncHandler } from '../middleware/errorHandler.js';
import { deleteUploadedFile, saveBase64Overlay } from '../services/imageStorageService.js';

function parseJsonField(raw, fallback) {
  if (raw === undefined || raw === null || raw === '') return fallback;
  if (typeof raw === 'object') return raw;
  try {
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

export const createAnalysis = asyncHandler(async (req, res) => {
  if (!req.file) {
    throw new ApiError(400, 'Original fundus image is required');
  }

  const originalImageUrl = `/uploads/originals/${req.file.filename}`;

  try {
    const { patientId, segmentationOverlayBase64, notes, modelInfo } = req.body;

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

    const segInput = parseJsonField(req.body.segmentationResult, {});
    const clsInput = parseJsonField(req.body.classificationResult, {});
    const advInput = parseJsonField(req.body.advancedClassificationResult, {});

    const segmentationOverlayUrl = saveBase64Overlay(segmentationOverlayBase64);

    const parsedCdr =
      req.body.cdrValue !== undefined && req.body.cdrValue !== '' && req.body.cdrValue !== null
        ? Number(req.body.cdrValue)
        : segInput.cdr !== undefined && segInput.cdr !== null
          ? Number(segInput.cdr)
          : null;

    const cdrValue = parsedCdr !== null && !Number.isNaN(parsedCdr) ? parsedCdr : null;

    const analysis = await Analysis.create({
      doctorId: req.user._id,
      doctorName: req.user.name,
      patientId: patient._id,
      originalImageUrl,
      segmentationOverlayUrl,
      segmentationResult: {
        cdr: cdrValue,
        diagnosis: String(segInput.diagnosis || ''),
        available: Boolean(segInput.available ?? (cdrValue !== null || Boolean(segmentationOverlayUrl))),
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

    res.status(201).json({ analysis: populated });
  } catch (err) {
    deleteUploadedFile(originalImageUrl);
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
    filter['classificationResult.predictedClass'] = new RegExp(`^${String(classification).trim()}$`, 'i');
  }

  if (stage) {
    filter['advancedClassificationResult.predictedClass'] = String(stage).trim();
  }

  if (String(search).trim()) {
    const regex = new RegExp(String(search).trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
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
    analyses,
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
    .populate('patientId', 'patientName patientCode age gender contactInformation medicalHistory')
    .lean();

  if (!analysis) {
    throw new ApiError(404, 'Analysis report not found');
  }

  res.status(200).json({ analysis });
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

  res.status(200).json({ patient, analyses });
});

export const deleteAnalysis = asyncHandler(async (req, res) => {
  const analysis = await Analysis.findOne({
    _id: req.params.id,
    doctorId: req.user._id,
  });

  if (!analysis) {
    throw new ApiError(404, 'Analysis report not found');
  }

  deleteUploadedFile(analysis.originalImageUrl);
  deleteUploadedFile(analysis.segmentationOverlayUrl);
  await analysis.deleteOne();

  res.status(200).json({ message: 'Analysis report deleted successfully' });
});

