import { User } from '../models/User.js';
import { Notification } from '../models/Notification.js';

const EXPO_PUSH_URL = 'https://exp.host/--/api/v2/push/send';
const EXPO_TOKEN_RE = /^(ExponentPushToken|ExpoPushToken)\[[^\]]+\]$/;

/**
 * Sends push messages in chunks of 100 via Expo Push API and cleans invalid tokens.
 */
async function dispatchExpoPushMessages(messages) {
  if (!messages.length) {
    return { deliveredCount: 0, invalidTokens: [] };
  }

  let deliveredCount = 0;
  const invalidTokens = [];

  for (let i = 0; i < messages.length; i += 100) {
    const chunk = messages.slice(i, i + 100);
    try {
      const response = await fetch(EXPO_PUSH_URL, {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'Accept-encoding': 'gzip, deflate',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(chunk),
      });

      if (!response.ok) {
        console.warn(`Expo Push API returned HTTP ${response.status}`);
        continue;
      }

      const result = await response.json();
      const tickets = Array.isArray(result?.data) ? result.data : [];

      tickets.forEach((ticket, idx) => {
        if (ticket?.status === 'ok') {
          deliveredCount += 1;
        } else if (ticket?.details?.error === 'DeviceNotRegistered') {
          const token = chunk[idx]?.to;
          if (token) invalidTokens.push(token);
        }
      });
    } catch (err) {
      console.warn('Expo Push dispatch error:', err.message);
    }
  }

  return { deliveredCount, invalidTokens };
}

/**
 * Broadcasts a persistent notification + real-time Socket.io event + Expo Push
 * to all active SHOP_OWNER accounts.
 */
export async function sendShopOwnerNotification({
  title,
  body,
  type = 'CUSTOM',
  productId = null,
  imageUrl = '',
  data = {},
  sentBy = null,
  io = null,
}) {
  const shopOwners = await User.find({
    role: 'SHOP_OWNER',
    isActive: { $ne: false },
  }).select('_id pushTokens');

  const tokenSet = new Set();
  for (const owner of shopOwners) {
    const tokens = Array.isArray(owner.pushTokens) ? owner.pushTokens : [];
    for (const token of tokens) {
      if (typeof token === 'string' && EXPO_TOKEN_RE.test(token.trim())) {
        tokenSet.add(token.trim());
      }
    }
  }

  const pushTokens = Array.from(tokenSet);
  const payloadData = {
    type,
    ...(productId ? { productId: productId.toString() } : {}),
    ...(imageUrl ? { imageUrl } : {}),
    ...data,
  };

  const messages = pushTokens.map((to) => ({
    to,
    sound: 'default',
    priority: 'high',
    channelId: 'default',
    title,
    body,
    data: payloadData,
  }));

  const { deliveredCount, invalidTokens } = await dispatchExpoPushMessages(messages);

  // Prune unregistered device tokens
  if (invalidTokens.length > 0) {
    try {
      await User.updateMany(
        { pushTokens: { $in: invalidTokens } },
        { $pull: { pushTokens: { $in: invalidTokens } } }
      );
    } catch (cleanupErr) {
      console.warn('Could not clean invalid push tokens:', cleanupErr.message);
    }
  }

  const notification = await Notification.create({
    title,
    body,
    type,
    targetRole: 'SHOP_OWNER',
    productId: productId || null,
    imageUrl: imageUrl || '',
    data: payloadData,
    sentBy: sentBy || null,
    recipientCount: shopOwners.length,
    pushAttemptedCount: pushTokens.length,
    pushDeliveredCount: deliveredCount,
    readBy: [],
  });

  if (io) {
    io.to('shop_owners').emit('notification:new', {
      _id: notification._id,
      title: notification.title,
      body: notification.body,
      type: notification.type,
      productId: notification.productId,
      imageUrl: notification.imageUrl,
      data: notification.data,
      createdAt: notification.createdAt,
      isRead: false,
    });
  }

  return notification;
}
