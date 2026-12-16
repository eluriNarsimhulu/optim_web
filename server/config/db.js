import mongoose from 'mongoose';

const globalForMongoose = globalThis;

if (!globalForMongoose.__optimMongooseCache) {
  globalForMongoose.__optimMongooseCache = {
    conn: null,
    promise: null,
  };
}

const cache = globalForMongoose.__optimMongooseCache;

/**
 * Connects Mongoose to MongoDB using a cached connection promise so warm
 * serverless instances reuse the existing connection instead of reconnecting
 * on every invocation.
 */
export async function connectDB(uri) {
  if (mongoose.connection.readyState === 1) {
    cache.conn = mongoose.connection;
    return cache.conn;
  }

  if (mongoose.connection.readyState === 0 && cache.conn) {
    cache.conn = null;
    cache.promise = null;
  }

  if (!uri) {
    throw new Error('MONGODB_URI is not configured');
  }

  if (!cache.promise) {
    mongoose.set('strictQuery', true);
    cache.promise = mongoose
      .connect(uri, {
        bufferCommands: false,
      })
      .then((mongooseInstance) => mongooseInstance.connection)
      .catch((err) => {
        cache.promise = null;
        throw err;
      });
  }

  cache.conn = await cache.promise;
  return cache.conn;
}
