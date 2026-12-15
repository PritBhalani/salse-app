import mongoose from 'mongoose';
import { createModelAdapter } from '../data/dbStore.js';

const notificationSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true },
    body: { type: String, required: true, trim: true },
    type: {
      type: String,
      enum: ['NEW_PRODUCT', 'CUSTOM', 'SYSTEM'],
      default: 'CUSTOM',
    },
    targetRole: {
      type: String,
      enum: ['SHOP_OWNER', 'ALL'],
      default: 'SHOP_OWNER',
    },
    productId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Product',
      default: null,
    },
    imageUrl: { type: String, default: '' },
    data: { type: mongoose.Schema.Types.Mixed, default: {} },
    sentBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    recipientCount: { type: Number, default: 0 },
    pushAttemptedCount: { type: Number, default: 0 },
    pushDeliveredCount: { type: Number, default: 0 },
    readBy: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
    dismissedBy: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
  },
  { timestamps: true }
);

notificationSchema.index({ targetRole: 1, createdAt: -1 });
notificationSchema.index({ createdAt: -1 });

export const Notification = process.env.MONGODB_URI
  ? (mongoose.models.Notification || mongoose.model('Notification', notificationSchema))
  : createModelAdapter('notifications');
