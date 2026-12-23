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

    // GST stats
    const gstOrders = orders.filter((o) => o.billType === 'GST');
    const nonGstOrders = orders.filter((o) => o.billType === 'NON_GST');
    const gstPayments = payments.filter((p) => p.billType === 'GST');
    const nonGstPayments = payments.filter((p) => p.billType === 'NON_GST');

    res.json({
      success: true,
      shop,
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

// @desc    Create/Onboard a new shop & generate shop owner login credentials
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
    } = req.body;

    const existingShop = await Shop.findOne({ phone });
    if (existingShop) {
      return res.status(400).json({
        success: false,
        message: 'A shop with this primary phone number already exists',
      });
    }

    const shop = await Shop.create({
      shopName,
      ownerName,
      phone,
      altPhone,
      city,
      address,
      location: {
        latitude: Number.isFinite(parseFloat(latitude)) ? parseFloat(latitude) : null,
        longitude: Number.isFinite(parseFloat(longitude)) ? parseFloat(longitude) : null,
      },
      routeId: routeId || null,
      gstNumber,
      creditLimit: Number.isFinite(Number(creditLimit)) && Number(creditLimit) > 0 ? Number(creditLimit) : 0,
      onboardedBy: req.user._id,
      isActive: true,
    });

    // Auto-create Shop Owner user account so they can log in via mobile app
    const initialPassword = ownerPassword || phone.slice(-6); // default last 6 digits of phone
    const existingUser = await User.findOne({ phone });

    if (!existingUser) {
      await User.create({
        name: ownerName,
        phone,
        password: initialPassword,
        role: 'SHOP_OWNER',
        shopId: shop._id,
        isActive: true,
      });
    }

    res.status(201).json({
      success: true,
      shop,
      credentials: {
        phone,
        password: initialPassword,
        note: 'Share these credentials with the shop owner for their mobile app login.',
      },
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
