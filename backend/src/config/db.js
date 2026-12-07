import mongoose from 'mongoose';
import dotenv from 'dotenv';
import { dbStore } from '../data/dbStore.js';
import { getSeedDataset } from '../seeds/seedData.js';

dotenv.config();

export const connectDB = async () => {
  const isProduction = process.env.NODE_ENV === 'production';

  if (process.env.MONGODB_URI) {
    try {
      const conn = await mongoose.connect(process.env.MONGODB_URI, {
        maxPoolSize: 50,
        minPoolSize: 10,
        serverSelectionTimeoutMS: 10000,
        socketTimeoutMS: 45000,
      });
      console.log(`🌿 Connected to live MongoDB: ${conn.connection.host}`);
      return { mode: 'MONGO', connection: conn };
    } catch (err) {
      if (isProduction) {
        console.error('❌ FATAL: Could not connect to MongoDB in production:', err.message);
        throw err;
      }
      throw new Error(`MONGODB_URI is configured but connection failed: ${err.message}`);
    }
  }

  if (isProduction) {
    throw new Error('MONGODB_URI environment variable is required in production');
  }

  // Initialize embedded persistent JSON/memory store (local dev without MONGODB_URI only)
  console.log('⚡ Initializing embedded zero-dependency wholesale datastore...');
  const seedDataset = await getSeedDataset();
  dbStore.init(seedDataset);
  console.log('✅ Embedded Wholesale Database Ready & Operational!');
  return { mode: 'EMBEDDED_STORE', store: dbStore };
};
