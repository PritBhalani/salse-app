import jwt from 'jsonwebtoken';
import { User } from '../models/User.js';
import { getJwtSecret } from '../config/jwt.js';

export const LEGACY_PLACEHOLDER_DEVICE_ID = 'DEVICE_ANDROID_SM_G998B';

/**
 * Validates or binds a salesman's hardware device ID.
 * Auto-migrates legacy shared placeholder IDs to a real per-device ID.
 */
export const verifyOrBindSalesmanDevice = async (user, clientDeviceId) => {
  if (!user || user.role !== 'SALESMAN' || !clientDeviceId) {
    return { allowed: true };
  }

  const trimmedId = String(clientDeviceId).trim();
  if (!trimmedId) {
    return { allowed: true };
  }

  if (!user.deviceId || (user.deviceId === LEGACY_PLACEHOLDER_DEVICE_ID && trimmedId !== LEGACY_PLACEHOLDER_DEVICE_ID)) {
    user.deviceId = trimmedId;
    await user.save();
    return { allowed: true };
  }

  if (user.deviceId !== trimmedId) {
    return {
      allowed: false,
      message: 'This salesman account is bound to another device. Please ask Admin to reset your device ID.',
    };
  }

  return { allowed: true };
};

export const protect = async (req, res, next) => {
  let token;

  if (
    req.headers.authorization &&
    req.headers.authorization.startsWith('Bearer')
  ) {
    try {
      token = req.headers.authorization.split(' ')[1];
      const decoded = jwt.verify(token, getJwtSecret());

      req.user = await User.findById(decoded.id).select('-password');
      if (!req.user) {
        return res.status(401).json({ success: false, message: 'User not found' });
      }

      if (!req.user.isActive) {
        return res.status(403).json({ success: false, message: 'Account is deactivated' });
      }

      // Enforce device ID binding for SALESMAN if present
      if (req.user.role === 'SALESMAN' && req.headers['x-device-id']) {
        const deviceCheck = await verifyOrBindSalesmanDevice(req.user, req.headers['x-device-id']);
        if (!deviceCheck.allowed) {
          return res.status(403).json({ success: false, message: deviceCheck.message });
        }
      }

      next();
    } catch (error) {
      console.error('Token verification error:', error.message);
      return res.status(401).json({ success: false, message: 'Not authorized, invalid token' });
    }
  }

  if (!token) {
    return res.status(401).json({ success: false, message: 'Not authorized, no token provided' });
  }
};

export const authorize = (...roles) => {
  return (req, res, next) => {
    if (!req.user || !roles.includes(req.user.role)) {
      return res.status(403).json({
        success: false,
        message: `Role (${req.user ? req.user.role : 'None'}) is not authorized to access this resource`,
      });
    }
    next();
  };
};
