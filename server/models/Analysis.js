import mongoose from 'mongoose';

const analysisSchema = new mongoose.Schema(
  {
    doctorId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    doctorName: {
      type: String,
      required: true,
      trim: true,
    },
    patientId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Patient',
      required: true,
      index: true,
    },
    originalImageUrl: {
      type: String,
      required: true,
    },
    segmentationOverlayUrl: {
      type: String,
      default: '',
    },
    segmentationResult: {
      cdr: { type: Number, default: null },
      diagnosis: { type: String, default: '' },
      available: { type: Boolean, default: false },
    },
    classificationResult: {
      predictedClass: { type: String, default: '' },
      probabilities: {
        type: Map,
        of: Number,
        default: {},
      },
      available: { type: Boolean, default: false },
    },
    advancedClassificationResult: {
      predictedClass: { type: String, default: '' },
      confidence: { type: Number, default: null },
      probabilities: {
        type: Map,
        of: Number,
        default: {},
      },
      available: { type: Boolean, default: false },
    },
    cdrValue: {
      type: Number,
      default: null,
    },
    modelInfo: {
      type: String,
      default: 'OphthalAI Glaucoma Suite',
    },
    notes: {
      type: String,
      trim: true,
      default: '',
    },
    analysisDate: {
      type: Date,
      default: Date.now,
      index: true,
    },
  },
  { timestamps: true }
);

analysisSchema.index({ doctorId: 1, analysisDate: -1 });
analysisSchema.index({ doctorId: 1, patientId: 1, analysisDate: -1 });

export const Analysis = mongoose.model('Analysis', analysisSchema);

