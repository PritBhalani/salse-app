import { Notification } from '../models/Notification.js';
import { User } from '../models/User.js';
import { sendShopOwnerNotification } from '../services/notificationService.js';

// @desc    Register mobile device Expo Push Token for authenticated user
// @route   POST /api/notifications/register-token
export const registerPushToken = async (req, res) => {
  try {
    const rawToken = req.body?.pushToken;
    const token = typeof rawToken === 'string' ? rawToken.trim() : '';

    if (!token) {
      return res.status(400).json({ success: false, message: 'pushToken is required' });
    }

    const user = await User.findById(req.user._id);
    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }

    const existingTokens = Array.isArray(user.pushTokens) ? user.pushTokens : [];
    if (!existingTokens.includes(token)) {
      user.pushTokens = [...existingTokens, token].slice(-5); // Keep up to 5 recent devices
    }
    user.lastPushTokenAt = new Date();
    await user.save();

    res.json({ success: true, message: 'Push token registered successfully' });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Unregister mobile device Expo Push Token (on logout)
// @route   DELETE /api/notifications/register-token
export const unregisterPushToken = async (req, res) => {
  try {
    const rawToken = req.body?.pushToken || req.query?.pushToken;
    const token = typeof rawToken === 'string' ? rawToken.trim() : '';

    if (!token) {
      return res.json({ success: true, message: 'No token provided' });
    }

    const user = await User.findById(req.user._id);
    if (user && Array.isArray(user.pushTokens)) {
      user.pushTokens = user.pushTokens.filter((t) => t !== token);
      await user.save();
    }

    res.json({ success: true, message: 'Push token removed' });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Send a custom broadcast notification to all Shop Owners (Admin / Warehouse)
// @route   POST /api/notifications/send
export const sendCustomNotification = async (req, res) => {
  try {
    const title = typeof req.body?.title === 'string' ? req.body.title.trim() : '';
    const body = typeof req.body?.body === 'string' ? req.body.body.trim() : '';
    const imageUrl = typeof req.body?.imageUrl === 'string' ? req.body.imageUrl.trim() : '';

    if (!title || !body) {
      return res.status(400).json({
        success: false,
        message: 'Notification title and message body are required',
      });
    }

    const io = req.app.get('io');
    const notification = await sendShopOwnerNotification({
      title,
      body,
      type: 'CUSTOM',
      imageUrl,
      sentBy: req.user?._id || null,
      io,
    });

    res.status(201).json({
      success: true,
      message: `Notification sent to ${notification.recipientCount} shop owner(s)`,
      notification,
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Get notifications (Shop Owners see their inbox; Admin/Warehouse see broadcast history)
// @route   GET /api/notifications
export const getNotifications = async (req, res) => {
  try {
    const limit = Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || 40));
    const userId = req.user._id.toString();

    let query = Notification.find({
      targetRole: { $in: ['SHOP_OWNER', 'ALL'] },
    }).sort({ createdAt: -1 });

    if (typeof query.populate === 'function') {
      query = query.populate('sentBy', 'name role').populate('productId', 'name brand basePrice imageUrl');
    }

    const items = await query;
    const visible = (Array.isArray(items) ? items : []).filter((n) => {
      const dismissed = Array.isArray(n.dismissedBy) ? n.dismissedBy.map((id) => id.toString()) : [];
      return !dismissed.includes(userId);
    });
    const limited = visible.slice(0, limit);

    const notifications = limited.map((n) => {
      const obj = n.toObject ? n.toObject() : { ...n };
      const readList = Array.isArray(obj.readBy) ? obj.readBy.map((id) => id.toString()) : [];
      return {
        ...obj,
        isRead: readList.includes(userId),
      };
    });

    const unreadCount = notifications.filter((n) => !n.isRead).length;

    res.json({
      success: true,
      count: notifications.length,
      unreadCount,
      notifications,
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

const addUserToNotificationFields = async (item, userId, fields) => {
  const uid = userId.toString();
  let changed = false;
  for (const field of fields) {
    const list = Array.isArray(item[field]) ? item[field] : [];
    if (!list.some((id) => id.toString() === uid)) {
      item[field] = [...list, userId];
      changed = true;
    }
  }
  if (changed) await item.save();
};

// @desc    Mark a single notification as read for current user
// @route   PATCH /api/notifications/:id/read
export const markNotificationRead = async (req, res) => {
  try {
    const notification = await Notification.findById(req.params.id);
    if (!notification) {
      return res.status(404).json({ success: false, message: 'Notification not found' });
    }

    await addUserToNotificationFields(notification, req.user._id, ['readBy']);

    res.json({ success: true, message: 'Notification marked as read' });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Mark all notifications as read (and optionally clear/dismiss from user's inbox)
// @route   PATCH /api/notifications/read-all
export const markAllNotificationsRead = async (req, res) => {
  try {
    const userId = req.user._id;
    const shouldClear = req.query.clear === 'true' || req.body?.clear === true;
    const fields = shouldClear ? ['readBy', 'dismissedBy'] : ['readBy'];
    const all = await Notification.find({ targetRole: { $in: ['SHOP_OWNER', 'ALL'] } });

    for (const item of all) {
      await addUserToNotificationFields(item, userId, fields);
    }

    res.json({
      success: true,
      message: shouldClear ? 'All notifications cleared' : 'All notifications marked as read',
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Dismiss/remove a single notification for current user
// @route   DELETE /api/notifications/:id
export const dismissNotification = async (req, res) => {
  try {
    const notification = await Notification.findById(req.params.id);
    if (!notification) {
      return res.status(404).json({ success: false, message: 'Notification not found' });
    }

    await addUserToNotificationFields(notification, req.user._id, ['readBy', 'dismissedBy']);
    res.json({ success: true, message: 'Notification removed' });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Clear/dismiss all notifications for current user
// @route   DELETE /api/notifications/clear-all
export const clearAllNotifications = async (req, res) => {
  try {
    const userId = req.user._id;
    const all = await Notification.find({ targetRole: { $in: ['SHOP_OWNER', 'ALL'] } });

    for (const item of all) {
      await addUserToNotificationFields(item, userId, ['readBy', 'dismissedBy']);
    }

    res.json({ success: true, message: 'All notifications cleared' });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};
