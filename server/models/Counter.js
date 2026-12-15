import mongoose from 'mongoose';

const counterSchema = new mongoose.Schema({
  doctorId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
    unique: true,
  },
  patientCount: {
    type: Number,
    default: 0,
  },
});

export const Counter = mongoose.model('Counter', counterSchema);

/**
 * Atomically generates sequential per-doctor patient codes (P-00001, P-00002, ...),
 * matching the Flutter save_analysis_page.dart convention.
 */
export async function generateNextPatientCode(doctorId) {
  const counter = await Counter.findOneAndUpdate(
    { doctorId },
    { $inc: { patientCount: 1 } },
    { new: true, upsert: true }
  );
  return `P-${String(counter.patientCount).padStart(5, '0')}`;
}

