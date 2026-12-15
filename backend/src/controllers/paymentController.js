import { Payment } from '../models/Payment.js';
import { Shop } from '../models/Shop.js';
import { User } from '../models/User.js';
import { getNextSequence } from '../models/Counter.js';

const generateReceiptNumber = async () => {
  const year = new Date().getFullYear();
  const seq = await getNextSequence(`receipt_${year}`, () => Payment.countDocuments());
  return `RCP-${year}-${seq.toString().padStart(4, '0')}`;
};

// @desc    Record new payment collection (Salesman / Admin)
// @route   POST /api/payments
export const recordPayment = async (req, res) => {
  try {
    const {
      shopId,
      billType,
      amount,
      mode,
      chequeNumber,
      chequeBank,
      chequeDate,
      chequePhotoUrl,
      upiTransactionId,
      notes,
      collectionChannel,
      isWithoutVisit,
    } = req.body;

    const salesmanId = req.user._id;
    const resolvedBillType = billType || 'GST';

    if (!shopId || amount === undefined) {
      return res.status(400).json({ success: false, message: 'Shop and payment amount are required' });
    }

    if (!['GST', 'NON_GST'].includes(resolvedBillType)) {
      return res.status(400).json({ success: false, message: 'Invalid billType (must be GST or NON_GST)' });
    }

    const paymentMode = mode || 'CASH';
    if (!['CASH', 'CHEQUE', 'UPI', 'BANK_TRANSFER'].includes(paymentMode)) {
      return res.status(400).json({ success: false, message: 'Invalid payment mode' });
    }

    const parsedAmount = parseFloat(amount);
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      return res.status(400).json({ success: false, message: 'Payment amount must be greater than zero' });
    }

    const shop = await Shop.findById(shopId);
    if (!shop) {
      return res.status(404).json({ success: false, message: 'Shop not found' });
    }

    const receiptNumber = await generateReceiptNumber();

    const channel = collectionChannel || (isWithoutVisit ? 'PHONE_COLLECTION' : 'IN_PERSON_BEAT');
    const remoteFlag = isWithoutVisit || channel === 'PHONE_COLLECTION' || channel === 'BANK_TRANSFER';

    const payment = await Payment.create({
      receiptNumber,
      shop: shop._id,
      salesman: salesmanId,
      billType: resolvedBillType,
      amount: parsedAmount,
      mode: paymentMode,
      chequeNumber,
      chequeBank,
      chequeDate: chequeDate || null,
      chequePhotoUrl: chequePhotoUrl || '',
      upiTransactionId,
      notes,
      collectionChannel: channel,
      isWithoutVisit: remoteFlag,
      collectedAt: new Date(),
    });

    // Update Shop unified outstanding balance cleanly across single/legacy balance fields
    let remainingPayment = parsedAmount;
    if (resolvedBillType === 'NON_GST' && (shop.nonGstBalance || 0) > 0) {
      const deduct = Math.min(shop.nonGstBalance || 0, remainingPayment);
      shop.nonGstBalance = Math.max(0, (shop.nonGstBalance || 0) - deduct);
      remainingPayment -= deduct;
    }
    if (remainingPayment > 0 && (shop.gstBalance || 0) > 0) {
      const deduct = Math.min(shop.gstBalance || 0, remainingPayment);
      shop.gstBalance = Math.max(0, (shop.gstBalance || 0) - deduct);
      remainingPayment -= deduct;
    }
    if (remainingPayment > 0 && (shop.nonGstBalance || 0) > 0) {
      shop.nonGstBalance = Math.max(0, (shop.nonGstBalance || 0) - remainingPayment);
    }
    await shop.save();

    // If collected in cash, update salesman's cash-in-hand wallet
    if (paymentMode === 'CASH') {
      await User.findByIdAndUpdate(salesmanId, {
        $inc: { cashInHand: parsedAmount },
      });
    }

    const populatedPayment = await Payment.findById(payment._id)
      .populate('shop', 'shopName ownerName phone city')
      .populate('salesman', 'name phone');

    res.status(201).json({
      success: true,
      payment: populatedPayment,
      updatedBalances: {
        gstBalance: shop.gstBalance,
        nonGstBalance: shop.nonGstBalance,
        totalDue: (shop.gstBalance || 0) + (shop.nonGstBalance || 0),
      },
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Get payments (filter by shop, salesman, billType, settled status)
// @route   GET /api/payments
export const getPayments = async (req, res) => {
  try {
    const { shopId, salesmanId, billType, mode, isSettled } = req.query;
    const filter = {};

    if (shopId) filter.shop = shopId;
    if (salesmanId) filter.salesman = salesmanId;
    if (billType) filter.billType = billType;
    if (mode) filter.mode = mode;
    if (isSettled !== undefined) filter.isSettledWithWarehouse = isSettled === 'true';

    if (req.user.role === 'SHOP_OWNER') {
      filter.shop = req.user.shopId;
    }

    const payments = await Payment.find(filter)
      .populate('shop', 'shopName ownerName phone city')
      .populate('salesman', 'name phone')
      .sort({ collectedAt: -1 });

    res.json({ success: true, count: payments.length, payments });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Day-End Cash Settlement: Boss/Warehouse confirms physical cash handover from salesman
// @route   POST /api/payments/settle-cash
export const settleSalesmanCash = async (req, res) => {
  try {
    const { salesmanId, amount } = req.body;
    const settledBy = req.user._id;

    const salesman = await User.findById(salesmanId);
    if (!salesman) {
      return res.status(404).json({ success: false, message: 'Salesman not found' });
    }

    const settleAmount = amount !== undefined && amount !== '' ? parseFloat(amount) : salesman.cashInHand;
    if (!Number.isFinite(settleAmount) || settleAmount <= 0) {
      return res.status(400).json({ success: false, message: 'Settlement amount must be greater than zero' });
    }

    // Mark pending cash payments as settled
    await Payment.updateMany(
      {
        salesman: salesmanId,
        mode: 'CASH',
        isSettledWithWarehouse: false,
      },
      {
        $set: {
          isSettledWithWarehouse: true,
          settledAt: new Date(),
          settledBy,
        },
      }
    );

    // Deduct from salesman cashInHand
    salesman.cashInHand = Math.max(0, salesman.cashInHand - settleAmount);
    await salesman.save();

    res.json({
      success: true,
      message: `Cash settlement of ₹${settleAmount} confirmed. Remaining cash-in-hand: ₹${salesman.cashInHand}`,
      salesman: {
        id: salesman._id,
        name: salesman.name,
        cashInHand: salesman.cashInHand,
      },
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};
