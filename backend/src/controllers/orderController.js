import { Order } from '../models/Order.js';
import { Shop } from '../models/Shop.js';
import { Product } from '../models/Product.js';
import { Payment } from '../models/Payment.js';
import { getNextSequence } from '../models/Counter.js';

// Helper to format relative upload/image URLs into absolute URLs for mobile clients
const formatImageUrl = (req, url) => {
  if (!url || typeof url !== 'string') return '';
  if (url.startsWith('http://') || url.startsWith('https://')) return url;
  const protocol = req.headers['x-forwarded-proto'] || req.protocol || 'https';
  const host = req.get('host') || 'salse-app.onrender.com';
  return `${protocol}://${host}${url.startsWith('/') ? '' : '/'}${url}`;
};

const formatOrderResponse = (req, order) => {
  if (!order) return order;
  const doc = order.toObject ? order.toObject() : { ...order };
  if (Array.isArray(doc.items)) {
    doc.items = doc.items.map((item) => {
      if (item.product && typeof item.product === 'object' && item.product.imageUrl) {
        return {
          ...item,
          product: {
            ...item.product,
            imageUrl: formatImageUrl(req, item.product.imageUrl),
          },
        };
      }
      return item;
    });
  }
  return doc;
};

// Helper to generate atomic order numbers like ORD-2026-0001
const generateOrderNumber = async () => {
  const year = new Date().getFullYear();
  const seq = await getNextSequence(`order_${year}`, () => Order.countDocuments());
  return `ORD-${year}-${seq.toString().padStart(4, '0')}`;
};

// @desc    Create new order (Salesman or Admin)
// @route   POST /api/orders
export const createOrder = async (req, res) => {
  try {
    const { shopId, items, dispatchNotes, orderChannel, isWithoutVisit } = req.body;
    const salesmanId = req.user._id;
    // Enforce GST-only billing for all newly placed orders across every app
    const resolvedBillType = 'GST';

    if (!shopId || !Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ success: false, message: 'Shop and order items are required' });
    }

    const shop = await Shop.findById(shopId);
    if (!shop) {
      return res.status(404).json({ success: false, message: 'Shop not found' });
    }

    // Calculate item pricing and check stock
    let subtotal = 0;
    let gstTotal = 0;
    const orderItems = [];
    const productsToSave = [];

    for (const item of items) {
      const product = await Product.findById(item.productId);
      if (!product || product.isActive === false) {
        return res.status(404).json({ success: false, message: `Product ${item.productId} not found or discontinued` });
      }

      const quantity = parseInt(item.quantity, 10);
      if (!Number.isInteger(quantity) || quantity <= 0) {
        return res.status(400).json({ success: false, message: `Invalid quantity for "${product.name}"` });
      }

      const enforceStockLock = req.user?.role !== 'SHOP_OWNER';
      if (enforceStockLock && product.isOutOfStock) {
        return res.status(400).json({ success: false, message: `"${product.name}" is currently marked Out of Stock` });
      }

      const variantName = item.variantName || '';
      let matchedVariant = null;
      if (product.hasVariants && variantName && product.variants?.length > 0) {
        matchedVariant = product.variants.find((vr) => vr.size === variantName);
        if (enforceStockLock && matchedVariant && matchedVariant.isOutOfStock) {
          return res.status(400).json({
            success: false,
            message: `"${product.name} (${variantName})" is currently Out of Stock`,
          });
        }
      }

      const boxCount = item.boxCount || Math.floor(quantity / (product.boxQuantity || 1));
      const authoritativePrice = matchedVariant ? matchedVariant.basePrice : product.basePrice;
      const price =
        req.user?.role === 'SHOP_OWNER' || item.customPrice === undefined
          ? authoritativePrice
          : parseFloat(item.customPrice);
      if (!Number.isFinite(price) || price < 0) {
        return res.status(400).json({ success: false, message: `Invalid price for "${product.name}"` });
      }

      const itemSubtotal = quantity * price;
      // Product prices already include GST — do not add extra 18% on top
      const itemGst = 0;

      subtotal += itemSubtotal;

      const itemSku = item.sku || product.sku || '';

      orderItems.push({
        product: product._id,
        name: product.name,
        variantName,
        sku: itemSku,
        quantity,
        boxCount,
        price,
        gstPercentage: product.gstPercentage || 0,
        gstAmount: itemGst,
        subtotal: itemSubtotal,
      });

      // Stage stock deduction (saved only after all items validate)
      product.stockQuantity = Math.max(0, product.stockQuantity - quantity);
      if (matchedVariant) {
        matchedVariant.stockQuantity = Math.max(0, (matchedVariant.stockQuantity || 0) - quantity);
        if (matchedVariant.stockQuantity === 0) matchedVariant.isOutOfStock = true;
      }
      if (product.stockQuantity === 0) {
        product.isOutOfStock = true;
      }
      productsToSave.push(product);
    }

    for (const prod of productsToSave) {
      await prod.save();
    }

    const totalAmount = subtotal + gstTotal;
    const orderNumber = await generateOrderNumber();

    const channel =
      orderChannel ||
      (req.user?.role === 'SHOP_OWNER'
        ? 'DIRECT_REORDER'
        : isWithoutVisit
        ? 'PHONE_ORDER'
        : 'IN_PERSON_BEAT');
    const remoteFlag = isWithoutVisit || channel === 'PHONE_ORDER';

    const order = await Order.create({
      orderNumber,
      shop: shop._id,
      salesman: salesmanId,
      billType: resolvedBillType,
      items: orderItems,
      subtotal,
      gstTotal,
      totalAmount,
      dispatchNotes: dispatchNotes || '',
      orderChannel: channel,
      isWithoutVisit: remoteFlag,
      status: 'PENDING',
    });

    // Update Shop unified ledger balance
    shop.gstBalance = (shop.gstBalance || 0) + totalAmount;
    shop.lastVisitedAt = new Date();
    await shop.save();

    // Populate for response and socket emission
    const populatedOrder = await Order.findById(order._id)
      .populate('shop', 'shopName ownerName phone city address')
      .populate('salesman', 'name phone')
      .populate('items.product', 'imageUrl brand uom category');

    // Emit real-time notification to Warehouse department room
    const io = req.app.get('io');
    if (io) {
      io.to('warehouse').emit('order:new', {
        orderId: populatedOrder._id,
        orderNumber: populatedOrder.orderNumber,
        shopName: populatedOrder.shop.shopName,
        city: populatedOrder.shop.city,
        salesmanName: populatedOrder.salesman.name,
        totalAmount: populatedOrder.totalAmount,
        billType: populatedOrder.billType,
        itemCount: populatedOrder.items.length,
        createdAt: populatedOrder.createdAt,
      });
    }

    res.status(201).json({ success: true, order: formatOrderResponse(req, populatedOrder) });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Get orders (filterable by shop, salesman, status, billType)
// @route   GET /api/orders
export const getOrders = async (req, res) => {
  try {
    const { shopId, salesmanId, status, billType, city } = req.query;
    const filter = {};

    if (shopId) filter.shop = shopId;
    if (salesmanId) filter.salesman = salesmanId;
    if (status) filter.status = status;
    if (billType) filter.billType = billType;

    // For shop owner role, only return their own shop's orders
    if (req.user.role === 'SHOP_OWNER') {
      filter.shop = req.user.shopId;
    }

    let query = Order.find(filter)
      .populate('shop', 'shopName ownerName phone city address')
      .populate('salesman', 'name phone')
      .populate('items.product', 'imageUrl brand uom category')
      .sort({ createdAt: -1 });

    const orders = await query.exec();

    // In-memory filter for city if requested
    const filteredOrders = city
      ? orders.filter((o) => o.shop && o.shop.city.toLowerCase() === city.toLowerCase())
      : orders;

    const formattedOrders = filteredOrders.map((o) => formatOrderResponse(req, o));
    res.json({ success: true, count: formattedOrders.length, orders: formattedOrders });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Get single order details
// @route   GET /api/orders/:id
export const getOrderById = async (req, res) => {
  try {
    const order = await Order.findById(req.params.id)
      .populate('shop')
      .populate('salesman', 'name phone')
      .populate('items.product');

    if (!order) {
      return res.status(404).json({ success: false, message: 'Order not found' });
    }

    if (req.user?.role === 'SHOP_OWNER') {
      const ownShopId = req.user.shopId?._id?.toString() || req.user.shopId?.toString();
      const orderShopId = order.shop?._id?.toString() || order.shop?.toString();
      if (!ownShopId || orderShopId !== ownShopId) {
        return res.status(403).json({ success: false, message: 'Not authorized to view this order' });
      }
    }

    res.json({ success: true, order: formatOrderResponse(req, order) });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Update order status (Warehouse Department dispatch workflow)
// @route   PATCH /api/orders/:id/status
export const updateOrderStatus = async (req, res) => {
  try {
    const { status, dispatchNotes } = req.body;
    const validStatuses = ['PENDING', 'PACKED', 'DISPATCHED', 'DELIVERED', 'CANCELLED'];

    if (!validStatuses.includes(status)) {
      return res.status(400).json({ success: false, message: 'Invalid status' });
    }

    const order = await Order.findById(req.params.id)
      .populate('shop', 'shopName phone')
      .populate('salesman', 'name');

    if (!order) {
      return res.status(404).json({ success: false, message: 'Order not found' });
    }

    if (order.status === 'CANCELLED') {
      return res.status(400).json({
        success: false,
        message: 'Cancelled orders cannot change status',
      });
    }

    const isCancelling = status === 'CANCELLED' && order.status !== 'CANCELLED';

    order.status = status;
    if (dispatchNotes) order.dispatchNotes = dispatchNotes;
    if (status === 'DISPATCHED') order.dispatchedAt = new Date();
    if (status === 'DELIVERED') order.deliveredAt = new Date();

    await order.save();

    // Restore product stock and reverse shop ledger balance when an order is cancelled
    if (isCancelling) {
      for (const item of order.items) {
        const product = await Product.findById(item.product);
        if (product) {
          product.stockQuantity = (product.stockQuantity || 0) + item.quantity;
          if (product.stockQuantity > 0) {
            product.isOutOfStock = false;
          }
          if (product.hasVariants && item.variantName && product.variants?.length > 0) {
            const v = product.variants.find((vr) => vr.size === item.variantName);
            if (v) {
              v.stockQuantity = (v.stockQuantity || 0) + item.quantity;
              if (v.stockQuantity > 0) v.isOutOfStock = false;
            }
          }
          await product.save();
        }
      }

      const shopDoc = await Shop.findById(order.shop?._id || order.shop);
      if (shopDoc) {
        let remainingToReverse = order.totalAmount || 0;
        if (order.billType === 'NON_GST' && (shopDoc.nonGstBalance || 0) > 0) {
          const deductNonGst = Math.min(shopDoc.nonGstBalance || 0, remainingToReverse);
          shopDoc.nonGstBalance = Math.max(0, (shopDoc.nonGstBalance || 0) - deductNonGst);
          remainingToReverse -= deductNonGst;
        }
        if (remainingToReverse > 0 && (shopDoc.gstBalance || 0) > 0) {
          const deductGst = Math.min(shopDoc.gstBalance || 0, remainingToReverse);
          shopDoc.gstBalance = Math.max(0, (shopDoc.gstBalance || 0) - deductGst);
          remainingToReverse -= deductGst;
        }
        if (remainingToReverse > 0 && (shopDoc.nonGstBalance || 0) > 0) {
          shopDoc.nonGstBalance = Math.max(0, (shopDoc.nonGstBalance || 0) - remainingToReverse);
        }
        await shopDoc.save();
      }
    }

    // Real-time socket emit
    const io = req.app.get('io');
    if (io) {
      io.to('warehouse').emit('order:status_updated', {
        orderId: order._id,
        orderNumber: order.orderNumber,
        status: order.status,
        shopName: order.shop?.shopName,
      });
    }

    res.json({ success: true, order: formatOrderResponse(req, order) });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Get full salesman portfolio: assigned shops + per-shop orders & payments + totals
// @route   GET /api/orders/salesman-portfolio/:salesmanId
export const getSalesmanPortfolio = async (req, res) => {
  try {
    const { salesmanId } = req.params;

    // Get all shops permanently assigned to this salesman
    const assignedShops = await Shop.find({
      assignedSalesmen: salesmanId,
      isActive: true,
    })
      .populate('routeId', 'name')
      .sort({ shopName: 1 });

    // Get all orders placed by this salesman (with full product items for ledger)
    const allOrders = await Order.find({ salesman: salesmanId })
      .populate('shop', 'shopName ownerName city phone')
      .populate('items.product', 'name sku')
      .sort({ createdAt: -1 });

    // Get all payments collected by this salesman
    const allPayments = await Payment.find({ salesman: salesmanId })
      .populate('shop', 'shopName ownerName city phone')
      .sort({ collectedAt: -1 });

    // Build per-shop summary map
    const shopSummaryMap = {};

    for (const shop of assignedShops) {
      const sid = shop._id.toString();
      const shopOrders = allOrders.filter((o) => o.shop?._id?.toString() === sid);
      const shopPayments = allPayments.filter((p) => p.shop?._id?.toString() === sid);

      const totalBilled = shopOrders.reduce((sum, o) => sum + o.totalAmount, 0);
      const totalCollected = shopPayments.reduce((sum, p) => sum + p.amount, 0);
      const balanceDue = (shop.gstBalance || 0) + (shop.nonGstBalance || 0);
      const lastOrderDate = shopOrders.length > 0 ? shopOrders[0].createdAt : null;

      shopSummaryMap[sid] = {
        shop,
        orders: shopOrders,
        payments: shopPayments,
        totalBilled,
        totalCollected,
        balanceDue,
        lastOrderDate,
        orderCount: shopOrders.length,
        paymentCount: shopPayments.length,
      };
    }

    // Portfolio-level totals
    const totalBilledAll = allOrders.reduce((sum, o) => sum + o.totalAmount, 0);
    const totalCollectedAll = allPayments.reduce((sum, p) => sum + p.amount, 0);
    const totalDueAll = assignedShops.reduce((sum, s) => sum + (s.gstBalance || 0) + (s.nonGstBalance || 0), 0);
    const pendingOrdersCount = allOrders.filter((o) => o.status === 'PENDING').length;
    const unsettledPayments = allPayments.filter((p) => !p.isSettledWithWarehouse).reduce((sum, p) => sum + p.amount, 0);

    res.json({
      success: true,
      salesmanId,
      summary: {
        totalShops: assignedShops.length,
        totalOrders: allOrders.length,
        totalPayments: allPayments.length,
        totalBilledAll,
        totalCollectedAll,
        totalDueAll,
        pendingOrdersCount,
        unsettledPayments,
      },
      shopPortfolio: Object.values(shopSummaryMap),
      allOrders,
      allPayments,
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};
