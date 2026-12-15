import express from 'express';
import {
  registerPushToken,
  unregisterPushToken,
  sendCustomNotification,
  getNotifications,
  markNotificationRead,
  markAllNotificationsRead,
  dismissNotification,
  clearAllNotifications,
} from '../controllers/notificationController.js';
import { protect, authorize } from '../middleware/auth.js';

const router = express.Router();

router.get('/', protect, getNotifications);
router.post('/send', protect, authorize('ADMIN', 'WAREHOUSE'), sendCustomNotification);
router.post('/register-token', protect, registerPushToken);
router.delete('/register-token', protect, unregisterPushToken);
router.patch('/read-all', protect, markAllNotificationsRead);
router.patch('/:id/read', protect, markNotificationRead);
router.delete('/clear-all', protect, clearAllNotifications);
router.delete('/:id', protect, dismissNotification);

export default router;
