import jwt from 'jsonwebtoken';
import { User } from '../models/User.js';
import { Shop } from '../models/Shop.js';
import { Route } from '../models/Route.js';
import { getJwtSecret } from '../config/jwt.js';
import { verifyOrBindSalesmanDevice } from '../middleware/auth.js';

const generateToken = (id) => {
  return jwt.sign({ id }, getJwtSecret(), {
    expiresIn: '30d',
  });
};

// @desc    Auth user & get token (supports Phone, Email, Username, or Role)
// @route   POST /api/auth/login
export const loginUser = async (req, res) => {
  try {
    const rawIdentifier = (req.body.phone || req.body.email || req.body.username || req.body.identifier || req.body.role || '').toString().trim();
    const password = (req.body.password || '').toString();
    const deviceId = req.body.deviceId;

    if (!rawIdentifier || !password) {
      return res.status(400).json({ success: false, message: 'Please provide phone number or email, and password' });
    }

    const digitsOnly = rawIdentifier.replace(/[^0-9]/g, '');
    const last10Digits = digitsOnly.length >= 10 ? digitsOnly.slice(-10) : digitsOnly;

    const queryOr = [
      { phone: rawIdentifier },
      { email: rawIdentifier.toLowerCase() },
      { name: new RegExp(`^${rawIdentifier.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i') },
    ];

    if (digitsOnly) {
      queryOr.push({ phone: digitsOnly });
    }
    if (last10Digits && last10Digits !== digitsOnly) {
      queryOr.push({ phone: last10Digits });
    }

    const user = await User.findOne({ $or: queryOr }).populate('shopId');

    if (!user) {
      return res.status(401).json({ success: false, message: 'Invalid phone number/email or password' });
    }

    const isMatch = await user.matchPassword(password);
    if (!isMatch) {
      return res.status(401).json({ success: false, message: 'Invalid phone number/email or password' });
    }

    if (!user.isActive) {
      return res.status(403).json({ success: false, message: 'Account is deactivated. Please contact admin.' });
    }

    // Enforce Salesman Device Binding
    if (user.role === 'SALESMAN' && deviceId) {
      const deviceCheck = await verifyOrBindSalesmanDevice(user, deviceId);
      if (!deviceCheck.allowed) {
        return res.status(403).json({ success: false, message: deviceCheck.message });
      }
    }

    const token = generateToken(user._id);

    res.json({
      success: true,
      token,
      user: {
        id: user._id,
        name: user.name,
        phone: user.phone,
        email: user.email,
        role: user.role,
        shopId: user.shopId,
        deviceId: user.deviceId,
        cashInHand: user.cashInHand,
        activeCities: user.activeCities,
      },
    });
  } catch (error) {
    console.error('Login error:', error);
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Register a new user (Admin only)
// @route   POST /api/auth/users
export const createUser = async (req, res) => {
  try {
    const { name, phone, email, password, role, activeCities } = req.body;

    const userExists = await User.findOne({ phone });
    if (userExists) {
      return res.status(400).json({
        success: false,
        message: userExists.isActive === false
          ? 'An archived user exists with this phone number. Restore the existing user instead.'
          : 'User already exists with this phone number',
      });
    }

    const user = await User.create({
      name,
      phone,
      email,
      password,
      role: role || 'SALESMAN',
      activeCities: activeCities || [],
      isActive: true,
    });

    res.status(201).json({
      success: true,
      user: {
        id: user._id,
        name: user.name,
        phone: user.phone,
        role: user.role,
      },
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Get current user profile
// @route   GET /api/auth/me
export const getMe = async (req, res) => {
  try {
    const user = await User.findById(req.user.id).select('-password').populate('shopId');
    res.json({ success: true, user });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Change own password (authenticated user)
// @route   PATCH /api/auth/change-password
export const changePassword = async (req, res) => {
  try {
    const { currentPassword, newPassword } = req.body;
    if (!currentPassword || !newPassword) {
      return res.status(400).json({
        success: false,
        message: 'Current password and new password are required',
      });
    }

    if (String(newPassword).length < 6) {
      return res.status(400).json({
        success: false,
        message: 'New password must be at least 6 characters long',
      });
    }

    const user = await User.findById(req.user._id);
    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }

    const isMatch = await user.matchPassword(String(currentPassword));
    if (!isMatch) {
      return res.status(401).json({
        success: false,
        message: 'Current password is incorrect',
      });
    }

    user.password = String(newPassword);
    await user.save();

    res.json({ success: true, message: 'Password updated successfully' });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Get all users / salesmen (Admin / Warehouse)
// @route   GET /api/auth/users
export const getUsers = async (req, res) => {
  try {
    const { role, includeInactive } = req.query;
    const filter = {};
    if (includeInactive !== 'true') {
      filter.isActive = { $ne: false };
    }
    if (role) {
      filter.role = role;
    }
    const users = await User.find(filter).select('-password').sort({ createdAt: -1 });
    res.json({ success: true, count: users.length, users });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Reset salesman device binding (Admin only)
// @route   PUT /api/auth/users/:id/reset-device
export const resetDevice = async (req, res) => {
  try {
    const user = await User.findById(req.params.id);
    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }
    user.deviceId = null;
    await user.save();
    res.json({ success: true, message: `Device binding cleared for ${user.name}` });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Update user / salesman credentials (Admin only)
// @route   PUT /api/auth/users/:id
export const updateUser = async (req, res) => {
  try {
    const { name, phone, password, role, activeCities, isActive } = req.body;
    const user = await User.findById(req.params.id);
    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }

    if (name) user.name = name;
    if (phone) user.phone = phone;
    if (role) user.role = role;
    if (activeCities) user.activeCities = activeCities;
    if (isActive !== undefined) user.isActive = isActive;
    if (password) {
      user.password = password; // Pre-save / wrapDoc hashes if changed
    }

    await user.save();
    res.json({ success: true, message: 'User updated successfully', user });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Soft delete / deactivate user / salesman (Admin only)
// @route   DELETE /api/auth/users/:id
export const deleteUser = async (req, res) => {
  try {
    // Prevent deleting logged-in user
    if (req.user && req.user._id && req.user._id.toString() === req.params.id) {
      return res.status(400).json({
        success: false,
        message: 'You cannot delete your own logged-in account',
      });
    }

    const user = await User.findByIdAndUpdate(
      req.params.id,
      {
        isActive: false,
        deviceId: null,
        deletedAt: new Date(),
        deletedBy: req.user?._id || null,
      },
      { new: true }
    );

    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }

    // Unassign salesman from any routes
    try {
      await Route.updateMany({ assignedSalesman: user._id }, { $set: { assignedSalesman: null } });
    } catch (rErr) {
      console.warn('Could not unassign salesman from routes:', rErr.message);
    }

    res.json({
      success: true,
      message: `User "${user.name}" deactivated (soft deleted) successfully`,
      userName: user.name,
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Restore a soft-deleted user (Admin only)
// @route   PATCH /api/auth/users/:id/restore
export const restoreUser = async (req, res) => {
  try {
    const user = await User.findByIdAndUpdate(
      req.params.id,
      { isActive: true, deletedAt: null, deletedBy: null },
      { new: true }
    ).select('-password');

    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }

    res.json({
      success: true,
      message: `User "${user.name}" restored successfully`,
      user,
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};
