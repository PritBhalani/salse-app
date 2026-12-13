import express from 'express';
import {
  loginUser,
  createUser,
  getMe,
  changePassword,
  getUsers,
  resetDevice,
  updateUser,
  deleteUser,
  restoreUser,
} from '../controllers/authController.js';
import { protect, authorize } from '../middleware/auth.js';

const router = express.Router();

router.post('/login', loginUser);
router.get('/me', protect, getMe);
router.patch('/change-password', protect, changePassword);
router.get('/users', protect, authorize('ADMIN', 'WAREHOUSE'), getUsers);
router.post('/users', protect, authorize('ADMIN'), createUser);
router.put('/users/:id', protect, authorize('ADMIN'), updateUser);
router.delete('/users/:id', protect, authorize('ADMIN'), deleteUser);
router.patch('/users/:id/restore', protect, authorize('ADMIN'), restoreUser);
router.put('/users/:id/reset-device', protect, authorize('ADMIN'), resetDevice);

export default router;
