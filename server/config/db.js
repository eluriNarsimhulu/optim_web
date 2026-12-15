import mongoose from 'mongoose';

/**
 * Connects Mongoose to MongoDB using the provided URI.
 */
export async function connectDB(uri) {
  mongoose.set('strictQuery', true);
  await mongoose.connect(uri);
  return mongoose.connection;
}

