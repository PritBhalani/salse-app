import { Shop } from '../models/Shop.js';
import { User } from '../models/User.js';
import { Order } from '../models/Order.js';
import { Payment } from '../models/Payment.js';
import { calculateDistanceMeters } from '../utils/distance.js';

// @desc    Get all shops (with filters)
// @route   GET /api/shops
export const getShops = async (req, res) => {
  try {
    const { city, routeId, search, salesmanLat, salesmanLng } = req.query;
    let filter = { isActive: true };

    if (req.user?.role === 'SHOP_OWNER') {
      if (!req.user.shopId) {
        return res.json({ success: true, count: 0, shops: [] });
      }
      filter._id = req.user.shopId;
    }

    if (city) {
      filter.city = { $regex: new RegExp(`^${city}$`, 'i') };
    }
    if (routeId) {
      filter.routeId = routeId;
    }
    if (search) {
      filter.$or = [
        { shopName: { $regex: search, $options: 'i' } },
        { ownerName: { $regex: search, $options: 'i' } },
        { phone: { $regex: search, $options: 'i' } },
        { city: { $regex: search, $options: 'i' } },
      ];
    }

    let shops = await Shop.find(filter).populate('routeId').sort({ shopName: 1 });

    // Calculate distance if salesman coordinates are provided
    if (salesmanLat && salesmanLng) {
      const lat = parseFloat(salesmanLat);
      const lng = parseFloat(salesmanLng);
      shops = shops.map((s) => {
        const shopObj = s.toObject();
        if (s.location && s.location.latitude && s.location.longitude) {
          shopObj.distanceMeters = calculateDistanceMeters(
            lat,
            lng,
            s.location.latitude,
            s.location.longitude
          );
        } else {
          shopObj.distanceMeters = null;
        }
        return shopObj;
      });
      // Sort nearest first
      shops.sort((a, b) => (a.distanceMeters ?? 9999999) - (b.distanceMeters ?? 9999999));
    }

    res.json({ success: true, count: shops.length, shops });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Get single shop with full ledger and order history
// @route   GET /api/shops/:id
export const getShopById = async (req, res) => {
  try {
    const shop = await Shop.findById(req.params.id)
      .populate('routeId')
      .populate('onboardedBy', 'name phone')
      .populate('assignedSalesmen', 'name phone');
    if (!shop) {
      return res.status(404).json({ success: false, message: 'Shop not found' });
    }

    if (req.user?.role === 'SHOP_OWNER') {
      const ownShopId = req.user.shopId?._id?.toString() || req.user.shopId?.toString();
      if (!ownShopId || shop._id.toString() !== ownShopId) {
        return res.status(403).json({ success: false, message: 'Not authorized to view this shop' });
      }
    }

    // Fetch order history with full product items for ledger
    const orders = await Order.find({ shop: shop._id })
      .populate('salesman', 'name phone')
      .populate('items.product', 'name sku')
      .sort({ createdAt: -1 });

    // Fetch payment collections
    const payments = await Payment.find({ shop: shop._id })
      .populate('salesman', 'name phone')
      .sort({ collectedAt: -1 });

    // Fetch all linked owner / partner mobile login accounts for this shop
    const ownerUsers = await User.find({
      shopId: shop._id,
      role: 'SHOP_OWNER',
      isActive: { $ne: false },
    }).sort({ createdAt: 1 });
    const ownerAccounts = ownerUsers.map((u) => ({
      _id: u._id,
      name: u.name,
      phone: u.phone,
      isActive: u.isActive !== false,
      createdAt: u.createdAt,
    }));

    // GST stats
    const gstOrders = orders.filter((o) => o.billType === 'GST');
    const nonGstOrders = orders.filter((o) => o.billType === 'NON_GST');
    const gstPayments = payments.filter((p) => p.billType === 'GST');
    const nonGstPayments = payments.filter((p) => p.billType === 'NON_GST');

    res.json({
      success: true,
      shop,
      ownerAccounts,
      stats: {
        totalGstOrders: gstOrders.length,
        totalNonGstOrders: nonGstOrders.length,
        totalGstPayments: gstPayments.length,
        totalNonGstPayments: nonGstPayments.length,
      },
      orders,
      payments,
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Create/Onboard a new shop & generate shop owner (and optional 2nd partner) login credentials
// @route   POST /api/shops
export const createShop = async (req, res) => {
  try {
    const {
      shopName,
      ownerName,
      phone,
      altPhone,
      city,
      address,
      latitude,
      longitude,
      routeId,
      gstNumber,
      creditLimit,
      ownerPassword,
      createPartnerLogin,
      partnerName,
      partnerPhone,
      partnerPassword,
    } = req.body;

    const primaryPhone = String(phone || '').trim();
    const rawPartnerPhone = String(partnerPhone || (createPartnerLogin ? altPhone : '') || '').trim();
    const finalAltPhone = String(altPhone || rawPartnerPhone || '').trim();

    const existingShop = await Shop.findOne({ phone: primaryPhone });
    if (existingShop) {
      return res.status(400).json({
        success: false,
        message: 'A shop with this primary phone number already exists',
      });
    }

    if (rawPartnerPhone && rawPartnerPhone !== primaryPhone) {
      const existingPartnerUser = await User.findOne({ phone: rawPartnerPhone });
      if (existingPartnerUser) {
        return res.status(400).json({
          success: false,
          message: `Partner phone ${rawPartnerPhone} is already registered to another account`,
        });
      }
    }

    const shop = await Shop.create({
      shopName,
      ownerName,
      phone: primaryPhone,
      altPhone: finalAltPhone || undefined,
      city,
      address,
      location: {
        latitude: parseFloat(latitude) || 22.812,
        longitude: parseFloat(longitude) || 70.8236,
      },
      routeId: routeId || null,
      gstNumber,
      creditLimit: creditLimit || 150000,
      onboardedBy: req.user._id,
      isActive: true,
    });

    // Auto-create primary Shop Owner user account so they can log in via mobile app
    const initialPassword = ownerPassword || primaryPhone.slice(-6); // default last 6 digits of phone
    const existingUser = await User.findOne({ phone: primaryPhone });

    if (!existingUser) {
      await User.create({
        name: ownerName,
        phone: primaryPhone,
        password: initialPassword,
        role: 'SHOP_OWNER',
        shopId: shop._id,
        isActive: true,
      });
    }

    // Create optional 2nd partner login linked to the exact same shopId
    let partnerCredentials = null;
    if (rawPartnerPhone && rawPartnerPhone !== primaryPhone) {
      const pName = String(partnerName || '').trim() || `${ownerName} (Partner)`;
      const pPassword = String(partnerPassword || '').trim() || initialPassword;
      await User.create({
        name: pName,
        phone: rawPartnerPhone,
        password: pPassword,
        role: 'SHOP_OWNER',
        shopId: shop._id,
        isActive: true,
      });
      partnerCredentials = {
        name: pName,
        phone: rawPartnerPhone,
        password: pPassword,
      };
    }

    res.status(201).json({
      success: true,
      shop,
      credentials: {
        phone: primaryPhone,
        password: initialPassword,
        note: 'Share these credentials with the shop owner for their mobile app login.',
      },
      partnerCredentials,
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Update shop details
// @route   PUT /api/shops/:id
export const updateShop = async (req, res) => {
  try {
    const shop = await Shop.findByIdAndUpdate(req.params.id, req.body, { new: true, runValidators: true });
    if (!shop) {
      return res.status(404).json({ success: false, message: 'Shop not found' });
    }
    res.json({ success: true, shop });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Delete shop (soft delete)
// @route   DELETE /api/shops/:id
export const deleteShop = async (req, res) => {
  try {
    const deletedAt = new Date();
    const deletedBy = req.user?._id || null;
    const shop = await Shop.findByIdAndUpdate(
      req.params.id,
      { isActive: false, deletedAt, deletedBy },
      { new: true }
    );
    if (!shop) {
      return res.status(404).json({ success: false, message: 'Shop not found' });
    }

    // Also deactivate the shop owner account so they can no longer log in
    try {
      await User.updateMany(
        { shopId: shop._id },
        { $set: { isActive: false, deletedAt, deletedBy } }
      );
    } catch (uErr) {
      console.warn('Could not deactivate shop user account:', uErr.message);
    }

    res.json({
      success: true,
      message: `Shop "${shop.shopName}" archived (soft deleted) successfully`,
      shopName: shop.shopName,
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Restore a soft-deleted shop & reactivate its shop owner account
// @route   PATCH /api/shops/:id/restore
export const restoreShop = async (req, res) => {
  try {
    const shop = await Shop.findByIdAndUpdate(
      req.params.id,
      { isActive: true, deletedAt: null, deletedBy: null },
      { new: true }
    );
    if (!shop) {
      return res.status(404).json({ success: false, message: 'Shop not found' });
    }

    try {
      await User.updateMany(
        { shopId: shop._id },
        { $set: { isActive: true, deletedAt: null, deletedBy: null } }
      );
    } catch (uErr) {
      console.warn('Could not reactivate shop user account:', uErr.message);
    }

    res.json({
      success: true,
      message: `Shop "${shop.shopName}" restored successfully`,
      shop,
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Assign or remove a salesman from a shop (multi-salesman support)
// @route   PATCH /api/shops/:id/salesman-assignment
// Body: { salesmanId, action: 'add' | 'remove' }
export const updateSalesmanAssignment = async (req, res) => {
  try {
    const { salesmanId, action } = req.body;
    if (!salesmanId || !['add', 'remove'].includes(action)) {
      return res.status(400).json({ success: false, message: 'salesmanId and action (add/remove) are required' });
    }

    const shop = await Shop.findById(req.params.id);
    if (!shop) {
      return res.status(404).json({ success: false, message: 'Shop not found' });
    }

    if (req.user?.role === 'SHOP_OWNER') {
      const ownShopId = req.user.shopId?._id?.toString() || req.user.shopId?.toString();
      if (!ownShopId || shop._id.toString() !== ownShopId) {
        return res.status(403).json({ success: false, message: 'Not authorized to view this shop' });
      }
    }

    const salesman = await User.findById(salesmanId);
    if (!salesman || salesman.role !== 'SALESMAN') {
      return res.status(404).json({ success: false, message: 'Salesman not found' });
    }

    const alreadyAssigned = shop.assignedSalesmen.some((id) => id.toString() === salesmanId);

    if (action === 'add' && !alreadyAssigned) {
      shop.assignedSalesmen.push(salesmanId);
    } else if (action === 'remove') {
      shop.assignedSalesmen = shop.assignedSalesmen.filter((id) => id.toString() !== salesmanId);
    }

    await shop.save();

    const updatedShop = await Shop.findById(shop._id)
      .populate('routeId')
      .populate('assignedSalesmen', 'name phone');

    res.json({
      success: true,
      message: action === 'add'
        ? `${salesman.name} assigned to ${shop.shopName}`
        : `${salesman.name} removed from ${shop.shopName}`,
      shop: updatedShop,
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Add an additional Shop Owner / Partner mobile login for an existing shop
// @route   POST /api/shops/:id/partners
export const addShopPartner = async (req, res) => {
  try {
    const shop = await Shop.findById(req.params.id);
    if (!shop || shop.isActive === false) {
      return res.status(404).json({ success: false, message: 'Shop not found' });
    }

    const cleanPhone = String(req.body?.phone || '').trim();
    const cleanName = String(req.body?.name || '').trim() || `${shop.ownerName} (Partner)`;
    const resolvedPassword = String(req.body?.password || '').trim() || cleanPhone.slice(-6);

    if (!cleanPhone || cleanPhone.length < 6) {
      return res.status(400).json({ success: false, message: 'Valid partner phone number is required' });
    }

    const existing = await User.findOne({ phone: cleanPhone });
    let partnerUser = null;

    if (existing) {
      const sameShop = existing.shopId && existing.shopId.toString() === shop._id.toString();
      if (existing.isActive !== false || !sameShop) {
        return res.status(400).json({
          success: false,
          message: `Phone ${cleanPhone} is already registered to another account`,
        });
      }
      // Reactivate archived partner of this exact shop
      existing.name = cleanName;
      existing.password = resolvedPassword;
      existing.role = 'SHOP_OWNER';
      existing.isActive = true;
      existing.deletedAt = null;
      existing.deletedBy = null;
      await existing.save();
      partnerUser = existing;
    } else {
      partnerUser = await User.create({
        name: cleanName,
        phone: cleanPhone,
        password: resolvedPassword,
        role: 'SHOP_OWNER',
        shopId: shop._id,
        isActive: true,
      });
    }

    if (!shop.altPhone) {
      shop.altPhone = cleanPhone;
      await shop.save();
    }

    const allOwners = await User.find({
      shopId: shop._id,
      role: 'SHOP_OWNER',
      isActive: { $ne: false },
    }).sort({ createdAt: 1 });

    res.status(201).json({
      success: true,
      message: `Partner login created for ${cleanName}`,
      partner: { _id: partnerUser._id, name: partnerUser.name, phone: partnerUser.phone },
      credentials: { name: cleanName, phone: cleanPhone, password: resolvedPassword },
      ownerAccounts: allOwners.map((u) => ({
        _id: u._id,
        name: u.name,
        phone: u.phone,
        isActive: u.isActive !== false,
        createdAt: u.createdAt,
      })),
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Remove/deactivate a secondary Partner login from a shop
// @route   DELETE /api/shops/:id/partners/:userId
export const removeShopPartner = async (req, res) => {
  try {
    const shop = await Shop.findById(req.params.id);
    if (!shop) {
      return res.status(404).json({ success: false, message: 'Shop not found' });
    }

    const activeOwners = await User.find({
      shopId: shop._id,
      role: 'SHOP_OWNER',
      isActive: { $ne: false },
    }).sort({ createdAt: 1 });

    const target = activeOwners.find((u) => u._id.toString() === req.params.userId);
    if (!target) {
      return res.status(404).json({ success: false, message: 'Partner login not found for this shop' });
    }
    if (activeOwners.length <= 1) {
      return res.status(400).json({
        success: false,
        message: 'Cannot remove the only active login account for this shop',
      });
    }

    target.isActive = false;
    target.deletedAt = new Date();
    target.deletedBy = req.user?._id || null;
    await target.save();

    const remaining = activeOwners
      .filter((u) => u._id.toString() !== req.params.userId)
      .map((u) => ({
        _id: u._id,
        name: u.name,
        phone: u.phone,
        isActive: true,
        createdAt: u.createdAt,
      }));

    res.json({
      success: true,
      message: `Removed partner login ${target.name} (${target.phone})`,
      ownerAccounts: remaining,
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};
