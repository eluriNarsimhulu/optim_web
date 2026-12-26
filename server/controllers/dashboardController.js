import { Analysis } from '../models/Analysis.js';
import { Patient } from '../models/Patient.js';
import { asyncHandler } from '../middleware/errorHandler.js';
import { attachAuthorizedImageUrls } from '../services/imageStorageService.js';

export const getDashboardStats = asyncHandler(async (req, res) => {
  const doctorId = req.user._id;

  const [
    totalPatients,
    totalAnalyses,
    glaucomaCases,
    healthyCases,
    recentAnalyses,
    recentPatients,
    trendAnalyses,
  ] = await Promise.all([
    Patient.countDocuments({ doctorId }),
    Analysis.countDocuments({ doctorId }),
    Analysis.countDocuments({
      doctorId,
      $and: [
        { 'classificationResult.predictedClass': /glaucoma/i },
        { 'classificationResult.predictedClass': { $not: /non|healthy/i } },
      ],
    }),
    Analysis.countDocuments({
      doctorId,
      'classificationResult.predictedClass': /healthy|non/i,
    }),
    Analysis.find({ doctorId })
      .populate('patientId', 'patientName patientCode')
      .sort({ analysisDate: -1 })
      .limit(5)
      .lean(),
    Patient.find({ doctorId })
      .sort({ lastExamAt: -1, createdAt: -1 })
      .limit(5)
      .lean(),
    Analysis.find({ doctorId, cdrValue: { $ne: null } })
      .populate('patientId', 'patientName patientCode')
      .sort({ analysisDate: -1 })
      .limit(12)
      .lean(),
  ]);

  const cdrTrend = trendAnalyses
    .reverse()
    .map((item) => ({
      id: item._id,
      date: item.analysisDate,
      cdr: item.cdrValue,
      patientName: item.patientId?.patientName || 'Unknown',
      patientCode: item.patientId?.patientCode || '',
      classification: item.classificationResult?.predictedClass || '',
    }));

  res.status(200).json({
    stats: {
      totalPatients,
      totalAnalyses,
      glaucomaCases,
      healthyCases,
    },
    recentAnalyses: recentAnalyses.map((a) => attachAuthorizedImageUrls(a, doctorId)),
    recentPatients,
    cdrTrend,
  });
});
