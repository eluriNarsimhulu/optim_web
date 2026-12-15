import { Patient } from '../models/Patient.js';
import { Analysis } from '../models/Analysis.js';
import { generateNextPatientCode } from '../models/Counter.js';
import { ApiError, asyncHandler } from '../middleware/errorHandler.js';
import { deleteUploadedFile } from '../services/imageStorageService.js';

function parseContactInfo(body) {
  if (body.contactInformation && typeof body.contactInformation === 'object') {
    return {
      phone: String(body.contactInformation.phone || '').trim(),
      address: String(body.contactInformation.address || '').trim(),
      email: String(body.contactInformation.email || '').trim().toLowerCase(),
    };
  }
  return {
    phone: String(body.phone || '').trim(),
    address: String(body.address || '').trim(),
    email: String(body.email || '').trim().toLowerCase(),
  };
}

export const listPatients = asyncHandler(async (req, res) => {
  const search = String(req.query.search || '').trim();
  const sort = String(req.query.sort || 'lastExam');

  const filter = { doctorId: req.user._id };
  if (search) {
    const regex = new RegExp(search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    filter.$or = [
      { patientName: regex },
      { patientCode: regex },
      { 'contactInformation.phone': regex },
    ];
  }

  let sortStage = { lastExamAt: -1, createdAt: -1 };
  if (sort === 'created') sortStage = { createdAt: -1 };
  if (sort === 'name') sortStage = { patientName: 1 };

  const patients = await Patient.find(filter).sort(sortStage).lean();

  const patientIds = patients.map((p) => p._id);
  const analysisStats = await Analysis.aggregate([
    { $match: { doctorId: req.user._id, patientId: { $in: patientIds } } },
    { $sort: { analysisDate: -1 } },
    {
      $group: {
        _id: '$patientId',
        analysisCount: { $sum: 1 },
        latestCdr: { $first: '$cdrValue' },
        latestClassification: { $first: '$classificationResult.predictedClass' },
        latestStage: { $first: '$advancedClassificationResult.predictedClass' },
        latestAnalysisDate: { $first: '$analysisDate' },
      },
    },
  ]);

  const statsMap = new Map(analysisStats.map((s) => [String(s._id), s]));

  const enriched = patients.map((p) => {
    const stat = statsMap.get(String(p._id));
    return {
      ...p,
      analysisCount: stat?.analysisCount || 0,
      latestCdr: stat?.latestCdr ?? null,
      latestClassification: stat?.latestClassification || null,
      latestStage: stat?.latestStage || null,
      latestAnalysisDate: stat?.latestAnalysisDate || p.lastExamAt || null,
    };
  });

  res.status(200).json({ patients: enriched });
});

export const createPatient = asyncHandler(async (req, res) => {
  const { patientName, age, gender, medicalHistory } = req.body;

  if (!patientName || !String(patientName).trim()) {
    throw new ApiError(400, 'Patient name is required');
  }

  const parsedAge = Number(age);
  if (age === undefined || age === null || age === '' || Number.isNaN(parsedAge) || parsedAge < 0 || parsedAge > 150) {
    throw new ApiError(400, 'Valid patient age (0-150) is required');
  }

  const validGender = ['Male', 'Female', 'Other'].includes(gender) ? gender : 'Male';
  const patientCode = await generateNextPatientCode(req.user._id);

  const patient = await Patient.create({
    doctorId: req.user._id,
    patientCode,
    patientName: String(patientName).trim(),
    age: parsedAge,
    gender: validGender,
    contactInformation: parseContactInfo(req.body),
    medicalHistory: String(medicalHistory || '').trim(),
  });

  res.status(201).json({ patient });
});

export const getPatientById = asyncHandler(async (req, res) => {
  const patient = await Patient.findOne({
    _id: req.params.id,
    doctorId: req.user._id,
  }).lean();

  if (!patient) {
    throw new ApiError(404, 'Patient not found');
  }

  res.status(200).json({ patient });
});

export const updatePatient = asyncHandler(async (req, res) => {
  const patient = await Patient.findOne({
    _id: req.params.id,
    doctorId: req.user._id,
  });

  if (!patient) {
    throw new ApiError(404, 'Patient not found');
  }

  const { patientName, age, gender, medicalHistory } = req.body;

  if (patientName !== undefined) {
    if (!String(patientName).trim()) {
      throw new ApiError(400, 'Patient name cannot be empty');
    }
    patient.patientName = String(patientName).trim();
  }

  if (age !== undefined) {
    const parsedAge = Number(age);
    if (Number.isNaN(parsedAge) || parsedAge < 0 || parsedAge > 150) {
      throw new ApiError(400, 'Valid patient age (0-150) is required');
    }
    patient.age = parsedAge;
  }

  if (gender !== undefined) {
    if (!['Male', 'Female', 'Other'].includes(gender)) {
      throw new ApiError(400, 'Gender must be Male, Female, or Other');
    }
    patient.gender = gender;
  }

  if (
    req.body.contactInformation !== undefined ||
    req.body.phone !== undefined ||
    req.body.address !== undefined ||
    req.body.email !== undefined
  ) {
    const nextContact = parseContactInfo(req.body);
    patient.contactInformation = {
      phone: nextContact.phone ?? patient.contactInformation?.phone ?? '',
      address: nextContact.address ?? patient.contactInformation?.address ?? '',
      email: nextContact.email ?? patient.contactInformation?.email ?? '',
    };
  }

  if (medicalHistory !== undefined) {
    patient.medicalHistory = String(medicalHistory).trim();
  }

  await patient.save();
  res.status(200).json({ patient });
});

export const deletePatient = asyncHandler(async (req, res) => {
  const patient = await Patient.findOne({
    _id: req.params.id,
    doctorId: req.user._id,
  });

  if (!patient) {
    throw new ApiError(404, 'Patient not found');
  }

  const analyses = await Analysis.find({
    doctorId: req.user._id,
    patientId: patient._id,
  });

  for (const analysis of analyses) {
    deleteUploadedFile(analysis.originalImageUrl);
    deleteUploadedFile(analysis.segmentationOverlayUrl);
  }

  await Analysis.deleteMany({ doctorId: req.user._id, patientId: patient._id });
  await patient.deleteOne();

  res.status(200).json({ message: 'Patient and associated analyses deleted successfully' });
});

