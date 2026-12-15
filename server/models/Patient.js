import mongoose from 'mongoose';

const patientSchema = new mongoose.Schema(
  {
    doctorId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    patientCode: {
      type: String,
      required: true,
      trim: true,
    },
    patientName: {
      type: String,
      required: [true, 'Patient name is required'],
      trim: true,
      maxlength: 140,
    },
    age: {
      type: Number,
      required: [true, 'Patient age is required'],
      min: 0,
      max: 150,
    },
    gender: {
      type: String,
      enum: ['Male', 'Female', 'Other'],
      default: 'Male',
    },
    contactInformation: {
      phone: { type: String, trim: true, default: '' },
      address: { type: String, trim: true, default: '' },
      email: { type: String, trim: true, lowercase: true, default: '' },
    },
    medicalHistory: {
      type: String,
      trim: true,
      default: '',
    },
    lastExamAt: {
      type: Date,
      default: null,
    },
  },
  { timestamps: true }
);

patientSchema.index({ doctorId: 1, patientCode: 1 }, { unique: true });
patientSchema.index({ doctorId: 1, lastExamAt: -1, createdAt: -1 });

export const Patient = mongoose.model('Patient', patientSchema);

