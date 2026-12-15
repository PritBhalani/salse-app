import React, { useState, useEffect } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  Linking,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { mobileAPI } from '../config/api';
import { LANGUAGES } from '../utils/shopTranslations';

const formatPhoneForWa = (raw) => {
  const digits = String(raw || '').replace(/[^0-9]/g, '');
  if (!digits) return '';
  return digits.length === 10 ? `91${digits}` : digits;
};

export const openWhatsAppMessage = (phone, message) => {
  const recipient = formatPhoneForWa(phone);
  const url = recipient
    ? `https://wa.me/${recipient}?text=${encodeURIComponent(message)}`
    : `https://wa.me/?text=${encodeURIComponent(message)}`;
  Linking.openURL(url).catch(() =>
    Alert.alert('WhatsApp Unavailable', 'Could not open WhatsApp on this device.')
  );
};

export const getOrderItemDisplay = (item, catalogById = {}) => {
  const pid = item?.product?._id || item?.product;
  const prodInfo =
    (item?.product && typeof item.product === 'object' ? item.product : null) ||
    (pid ? catalogById[pid] : null);
  const qty = Number(item?.quantity || 0);
  const price = Number(item?.price || 0);
  const lineTotal = item?.subtotal ?? qty * price;
  return {
    name: item?.name || prodInfo?.name || 'Product',
    variantName: item?.variantName || '',
    imageUrl: prodInfo?.imageUrl || '',
    brand: prodInfo?.brand || '',
    category: prodInfo?.category || '',
    uom: prodInfo?.uom || 'pcs',
    quantity: qty,
    boxCount: Number(item?.boxCount || 0),
    price,
    gstAmount: Number(item?.gstAmount || 0),
    lineTotal,
  };
};

// =========================================================================
// 1. CART REVIEW & CHECKOUT MODAL
// =========================================================================
export const CartCheckoutModal = ({
  visible,
  cartItems,
  dispatchNotes,
  onChangeNotes,
  onUpdateQty,
  onClearCart,
  onSubmitOrder,
  submitting,
  totalDue,
  creditLimit,
  t,
  onClose,
}) => {
  const subtotal = cartItems.reduce((s, it) => s + (it.price || 0) * (it.quantity || 0), 0);
  const gstEstimate = cartItems.reduce(
    (s, it) => s + Math.round(((it.price || 0) * (it.quantity || 0) * (it.gstPercentage ?? 18)) / 100),
    0
  );
  const grandTotal = subtotal + gstEstimate;
  const exceedsCredit = creditLimit > 0 && totalDue + grandTotal > creditLimit;

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <View style={styles.overlay}>
        <View style={styles.sheet}>
          <View style={styles.sheetHeader}>
            <View>
              <Text style={styles.sheetTitle}>🛒 {t.cartSummary}</Text>
              <Text style={styles.sheetSub}>
                {cartItems.length} SKU(s) • {cartItems.reduce((s, i) => s + i.quantity, 0)} pcs
              </Text>
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              {cartItems.length > 0 && (
                <TouchableOpacity onPress={onClearCart} style={styles.clearBtn}>
                  <Text style={styles.clearBtnText}>Clear</Text>
                </TouchableOpacity>
              )}
              <TouchableOpacity onPress={onClose} style={styles.closeBtn}>
                <Text style={styles.closeText}>✕</Text>
              </TouchableOpacity>
            </View>
          </View>

          <ScrollView style={{ maxHeight: 310 }} showsVerticalScrollIndicator={false}>
            {cartItems.map((it) => {
              const key = it.variantName ? `${it.productId}___${it.variantName}` : it.productId;
              return (
                <View key={key} style={styles.cartRow}>
                  <View style={{ flex: 1, paddingRight: 8 }}>
                    <Text style={styles.cartItemName} numberOfLines={2}>
                      {it.productName}
                    </Text>
                    <Text style={styles.cartItemMeta}>
                      {it.variantName ? `${it.variantName} • ` : ''}₹{it.price}/{it.uom || 'pc'} • Box:{' '}
                      {it.boxQuantity || 1}
                    </Text>
                  </View>
                  <View style={styles.cartQtyControls}>
                    <TouchableOpacity
                      style={styles.qtyBtn}
                      onPress={() => onUpdateQty(key, it.quantity - 1)}
                    >
                      <Text style={styles.qtyBtnText}>−</Text>
                    </TouchableOpacity>
                    <Text style={styles.qtyValue}>{it.quantity}</Text>
                    <TouchableOpacity
                      style={styles.qtyBtn}
                      onPress={() => onUpdateQty(key, it.quantity + 1)}
                    >
                      <Text style={styles.qtyBtnText}>+</Text>
                    </TouchableOpacity>
                  </View>
                  <Text style={styles.cartLineTotal}>
                    ₹{((it.price || 0) * (it.quantity || 0)).toLocaleString()}
                  </Text>
                </View>
              );
            })}
          </ScrollView>

          {/* GST Billing Badge */}
          <View style={[styles.segmentBtn, styles.segmentBtnGst, { marginTop: 10 }]}>
            <Text style={[styles.segmentText, styles.segmentTextActive]}>
              📄 {t.gstBill}
            </Text>
          </View>

          {/* Delivery Note */}
          <Text style={styles.fieldLabel}>{t.deliveryNote}</Text>
          <TextInput
            style={styles.input}
            placeholder="e.g. Send by evening tempo / Urgent delivery"
            placeholderTextColor="#64748b"
            value={dispatchNotes}
            onChangeText={onChangeNotes}
          />

          {exceedsCredit && (
            <View style={styles.warningBox}>
              <Text style={styles.warningText}>⚠️ {t.creditWarning}</Text>
            </View>
          )}

          {/* Totals */}
          <View style={styles.totalsBox}>
            <View style={styles.totalLine}>
              <Text style={styles.totalMuted}>Subtotal</Text>
              <Text style={styles.totalMutedVal}>₹{subtotal.toLocaleString()}</Text>
            </View>
            <View style={styles.totalLine}>
              <Text style={styles.totalMuted}>Est. GST</Text>
              <Text style={styles.totalMutedVal}>₹{gstEstimate.toLocaleString()}</Text>
            </View>
            <View style={[styles.totalLine, { marginTop: 4 }]}>
              <Text style={styles.totalStrong}>Grand Total</Text>
              <Text style={styles.totalStrongVal}>₹{grandTotal.toLocaleString()}</Text>
            </View>
          </View>

          <TouchableOpacity
            style={[styles.primaryBtn, submitting && { opacity: 0.6 }]}
            onPress={onSubmitOrder}
            disabled={submitting || cartItems.length === 0}
          >
            {submitting ? (
              <ActivityIndicator color="#ffffff" size="small" />
            ) : (
              <Text style={styles.primaryBtnText}>
                {t.placeOrder} (₹{grandTotal.toLocaleString()}) →
              </Text>
            )}
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
};

// =========================================================================
// 2. PRODUCT DETAIL MODAL
// =========================================================================
export const ProductDetailModal = ({
  visible,
  product,
  selectedVarIdx,
  onSelectVariant,
  qtyInCart,
  onUpdateCart,
  onZoomPhoto,
  onClose,
}) => {
  if (!product) return null;

  const hasVars = Boolean(product.hasVariants && product.variants?.length > 0);
  const currentIdx = selectedVarIdx ?? 0;
  const activeVar = hasVars ? product.variants[currentIdx] || product.variants[0] : null;
  const price = activeVar ? activeVar.basePrice : product.basePrice || 0;
  const boxQty = activeVar ? activeVar.boxQuantity : product.boxQuantity || 1;
  const sku = activeVar?.sku || product.sku || '';

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <View style={styles.overlay}>
        <View style={styles.sheet}>
          <View style={styles.sheetHeader}>
            <View style={{ flex: 1, paddingRight: 8 }}>
              <Text style={styles.sheetTitle} numberOfLines={2}>
                {product.name}
              </Text>
              <Text style={styles.sheetSub}>
                {product.brand || 'Wholesale'} • {product.category || 'Catalog'}
                {sku ? ` • #${sku}` : ''}
              </Text>
            </View>
            <TouchableOpacity onPress={onClose} style={styles.closeBtn}>
              <Text style={styles.closeText}>✕</Text>
            </TouchableOpacity>
          </View>

          <ScrollView showsVerticalScrollIndicator={false} style={{ maxHeight: 460 }}>
            <TouchableOpacity
              style={styles.detailImgBox}
              activeOpacity={product.imageUrl ? 0.8 : 1}
              onPress={() => {
                if (product.imageUrl) {
                  onClose();
                  onZoomPhoto({
                    url: product.imageUrl,
                    name: product.name,
                    brand: product.brand,
                    price,
                  });
                }
              }}
            >
              {product.imageUrl ? (
                <>
                  <Image source={{ uri: product.imageUrl }} style={styles.detailImg} resizeMode="contain" />
                  <View style={styles.zoomHintPill}>
                    <Text style={styles.zoomHintPillText}>🔍 Tap to Zoom</Text>
                  </View>
                </>
              ) : (
                <Text style={{ fontSize: 42 }}>📦</Text>
              )}
            </TouchableOpacity>

            {hasVars && (
              <View style={{ marginBottom: 12 }}>
                <Text style={styles.fieldLabel}>Select Size / Variant</Text>
                <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                  {product.variants.map((v, idx) => {
                    const active = idx === currentIdx;
                    return (
                      <TouchableOpacity
                        key={v.size || idx}
                        style={[styles.chip, active && styles.chipActive]}
                        onPress={() => onSelectVariant(product._id, idx)}
                      >
                        <Text style={[styles.chipText, active && styles.chipTextActive]}>{v.size}</Text>
                      </TouchableOpacity>
                    );
                  })}
                </ScrollView>
              </View>
            )}

            <View style={styles.infoGrid}>
              <View style={styles.infoCell}>
                <Text style={styles.infoLabel}>Unit Rate</Text>
                <Text style={styles.infoVal}>
                  ₹{price.toLocaleString()} / {product.uom || 'pc'}
                </Text>
              </View>
              <View style={styles.infoCell}>
                <Text style={styles.infoLabel}>Master Box</Text>
                <Text style={styles.infoVal}>
                  {boxQty} pcs (₹{(price * boxQty).toLocaleString()})
                </Text>
              </View>
              <View style={styles.infoCell}>
                <Text style={styles.infoLabel}>GST Rate</Text>
                <Text style={styles.infoVal}>{product.gstPercentage ?? 18}%</Text>
              </View>
              <View style={styles.infoCell}>
                <Text style={styles.infoLabel}>In Your Cart</Text>
                <Text style={[styles.infoVal, { color: '#34d399' }]}>{qtyInCart} pcs</Text>
              </View>
            </View>

            {product.description ? (
              <View style={styles.descBox}>
                <Text style={styles.fieldLabel}>Specifications</Text>
                <Text style={styles.descText}>{product.description}</Text>
              </View>
            ) : null}
          </ScrollView>

          <View style={{ flexDirection: 'row', gap: 10, marginTop: 12 }}>
            <TouchableOpacity
              style={[styles.secondaryBtn, { flex: 1 }]}
              onPress={() => onUpdateCart(product, activeVar, 1, 1)}
            >
              <Text style={styles.secondaryBtnText}>+1 Pc</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.primaryBtn, { flex: 2, marginTop: 0 }]}
              onPress={() => onUpdateCart(product, activeVar, 1, boxQty)}
            >
              <Text style={styles.primaryBtnText}>+1 Box ({boxQty} pcs)</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
};

// =========================================================================
// 3. ORDER DETAIL & RE-ORDER MODAL
// =========================================================================
export const OrderDetailModal = ({
  visible,
  order,
  shopName,
  catalogById = {},
  t,
  onReorder,
  onZoomPhoto,
  onClose,
}) => {
  if (!order) return null;

  const handleShareOrder = () => {
    const lines = (order.items || []).map(
      (i) => `• ${i.name}${i.variantName ? ` (${i.variantName})` : ''}: ${i.quantity} pcs × ₹${i.price} = ₹${i.subtotal}`
    );
    const msg =
      `*${shopName || 'Shop'} — Order ${order.orderNumber}*\n` +
      `Status: ${order.status} | Bill: ${order.billType}\n` +
      `Date: ${new Date(order.createdAt).toLocaleDateString('en-IN')}\n\n` +
      `${lines.join('\n')}\n\n` +
      `*Total: ₹${(order.totalAmount || 0).toLocaleString()}*`;
    openWhatsAppMessage('', msg);
  };

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <View style={styles.overlay}>
        <View style={styles.sheet}>
          <View style={styles.sheetHeader}>
            <View>
              <Text style={styles.sheetTitle}>{order.orderNumber}</Text>
              <Text style={styles.sheetSub}>
                {new Date(order.createdAt).toLocaleString('en-IN', {
                  day: 'numeric',
                  month: 'short',
                  year: '2-digit',
                  hour: '2-digit',
                  minute: '2-digit',
                })}{' '}
                • {order.billType} • {t.statusLabels[order.status] || order.status}
              </Text>
            </View>
            <TouchableOpacity onPress={onClose} style={styles.closeBtn}>
              <Text style={styles.closeText}>✕</Text>
            </TouchableOpacity>
          </View>

          {order.dispatchNotes ? (
            <View style={styles.noteBanner}>
              <Text style={styles.noteBannerText}>🚚 {order.dispatchNotes}</Text>
            </View>
          ) : null}

          <ScrollView style={{ maxHeight: 330 }} showsVerticalScrollIndicator={false}>
            {(order.items || []).map((item, idx) => {
              const info = getOrderItemDisplay(item, catalogById);
              return (
                <View key={idx} style={styles.orderItemRow}>
                  <TouchableOpacity
                    activeOpacity={info.imageUrl && onZoomPhoto ? 0.75 : 1}
                    onPress={() => {
                      if (info.imageUrl && onZoomPhoto) {
                        onZoomPhoto({
                          imageUrl: info.imageUrl,
                          name: info.name,
                          brand: info.brand,
                          category: info.category,
                        });
                      }
                    }}
                    style={styles.orderThumbBox}
                  >
                    {info.imageUrl ? (
                      <Image source={{ uri: info.imageUrl }} style={styles.orderThumbImg} resizeMode="cover" />
                    ) : (
                      <Text style={styles.orderThumbFallback}>📦</Text>
                    )}
                  </TouchableOpacity>
                  <View style={{ flex: 1, paddingHorizontal: 10 }}>
                    <Text style={styles.cartItemName} numberOfLines={2}>
                      {info.name}
                    </Text>
                    <Text style={styles.cartItemMeta}>
                      {info.variantName ? `${info.variantName} • ` : ''}
                      {info.quantity} {info.uom}
                      {info.boxCount > 0 ? ` (${info.boxCount} box)` : ''} × ₹{info.price}
                      {info.gstAmount > 0 ? ` (+₹${info.gstAmount} GST)` : ''}
                    </Text>
                  </View>
                  <Text style={styles.cartLineTotal}>₹{info.lineTotal.toLocaleString()}</Text>
                </View>
              );
            })}
          </ScrollView>

          <View style={styles.totalsBox}>
            <View style={styles.totalLine}>
              <Text style={styles.totalMuted}>Subtotal</Text>
              <Text style={styles.totalMutedVal}>₹{(order.subtotal || 0).toLocaleString()}</Text>
            </View>
            {(order.gstTotal || 0) > 0 && (
              <View style={styles.totalLine}>
                <Text style={styles.totalMuted}>GST</Text>
                <Text style={styles.totalMutedVal}>₹{(order.gstTotal || 0).toLocaleString()}</Text>
              </View>
            )}
            <View style={[styles.totalLine, { marginTop: 4 }]}>
              <Text style={styles.totalStrong}>Order Total</Text>
              <Text style={styles.totalStrongVal}>₹{(order.totalAmount || 0).toLocaleString()}</Text>
            </View>
          </View>

          <View style={{ flexDirection: 'row', gap: 10, marginTop: 10 }}>
            <TouchableOpacity style={[styles.secondaryBtn, { flex: 1 }]} onPress={handleShareOrder}>
              <Text style={styles.secondaryBtnText}>📤 WhatsApp</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.primaryBtn, { flex: 1.4, marginTop: 0 }]}
              onPress={() => onReorder(order)}
            >
              <Text style={styles.primaryBtnText}>🔄 {t.repeatOrder}</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
};

// =========================================================================
// 4. PROFILE, SUPPORT & CHANGE PASSWORD MODAL
// =========================================================================
export const ProfileSettingsModal = ({
  visible,
  user,
  shop,
  lang,
  onChangeLang,
  t,
  onClose,
}) => {
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!visible) {
      setCurrentPassword('');
      setNewPassword('');
    }
  }, [visible]);

  const handleChangePassword = async () => {
    if (!currentPassword || !newPassword) {
      Alert.alert('Required', 'Please enter your current and new password.');
      return;
    }
    if (newPassword.length < 6) {
      Alert.alert('Weak Password', 'New password must be at least 6 characters.');
      return;
    }
    setSaving(true);
    try {
      const res = await mobileAPI.patch('/auth/change-password', {
        currentPassword,
        newPassword,
      });
      if (res.data?.success) {
        Alert.alert('Password Updated', 'Your login password has been changed successfully.');
        setCurrentPassword('');
        setNewPassword('');
      }
    } catch (err) {
      Alert.alert('Failed', err.response?.data?.message || 'Could not update password');
    } finally {
      setSaving(false);
    }
  };

  const assignedSalesmen = Array.isArray(shop?.assignedSalesmen) ? shop.assignedSalesmen : [];

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <View style={styles.overlay}>
        <View style={styles.sheet}>
          <View style={styles.sheetHeader}>
            <Text style={styles.sheetTitle}>⚙️ {t.profileTitle}</Text>
            <TouchableOpacity onPress={onClose} style={styles.closeBtn}>
              <Text style={styles.closeText}>✕</Text>
            </TouchableOpacity>
          </View>

          <ScrollView showsVerticalScrollIndicator={false} style={{ maxHeight: 500 }}>
            {/* Language Switcher */}
            <Text style={styles.fieldLabel}>{t.languageLabel}</Text>
            <View style={[styles.segmentRow, { marginBottom: 14 }]}>
              {LANGUAGES.map((l) => (
                <TouchableOpacity
                  key={l.code}
                  style={[styles.segmentBtn, lang === l.code && styles.segmentBtnGst]}
                  onPress={() => onChangeLang(l.code)}
                >
                  <Text style={[styles.segmentText, lang === l.code && styles.segmentTextActive]}>
                    {l.label}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            {/* Shop Details */}
            <View style={styles.descBox}>
              <Text style={styles.cartItemName}>{shop?.shopName || 'My Shop'}</Text>
              <Text style={styles.cartItemMeta}>
                Owner: {shop?.ownerName || user?.name} • 📱 {shop?.phone || user?.phone}
              </Text>
              {shop?.address ? (
                <Text style={styles.cartItemMeta}>
                  📍 {shop.address}, {shop.city}
                </Text>
              ) : null}
              {shop?.gstNumber ? (
                <Text style={[styles.cartItemMeta, { color: '#38bdf8' }]}>
                  GSTIN: {shop.gstNumber}
                </Text>
              ) : null}
            </View>

            {/* Assigned Salesman Support */}
            {assignedSalesmen.length > 0 && (
              <View style={{ marginBottom: 14 }}>
                <Text style={styles.fieldLabel}>{t.supportDesk}</Text>
                {assignedSalesmen.map((sm) => (
                  <View key={sm._id || sm.phone} style={styles.supportRow}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.cartItemName}>{sm.name || 'Assigned Salesman'}</Text>
                      <Text style={styles.cartItemMeta}>📱 {sm.phone}</Text>
                    </View>
                    {sm.phone && (
                      <View style={{ flexDirection: 'row', gap: 8 }}>
                        <TouchableOpacity
                          style={styles.miniCallBtn}
                          onPress={() => Linking.openURL(`tel:${sm.phone}`)}
                        >
                          <Text style={styles.miniBtnText}>📞 {t.call}</Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                          style={styles.miniWaBtn}
                          onPress={() =>
                            openWhatsAppMessage(
                              sm.phone,
                              `Namaste ${sm.name}, message from *${shop?.shopName || 'Shop'}* (${shop?.phone || ''}).`
                            )
                          }
                        >
                          <Text style={styles.miniBtnText}>💬 {t.whatsapp}</Text>
                        </TouchableOpacity>
                      </View>
                    )}
                  </View>
                ))}
              </View>
            )}

            {/* Change Password */}
            <Text style={styles.fieldLabel}>🔐 {t.changePassword}</Text>
            <TextInput
              style={styles.input}
              secureTextEntry
              placeholder="Current Password"
              placeholderTextColor="#64748b"
              value={currentPassword}
              onChangeText={setCurrentPassword}
            />
            <TextInput
              style={[styles.input, { marginTop: 8 }]}
              secureTextEntry
              placeholder="New Password (min 6 characters)"
              placeholderTextColor="#64748b"
              value={newPassword}
              onChangeText={setNewPassword}
            />
            <TouchableOpacity
              style={[styles.primaryBtn, saving && { opacity: 0.6 }]}
              onPress={handleChangePassword}
              disabled={saving}
            >
              {saving ? (
                <ActivityIndicator color="#ffffff" size="small" />
              ) : (
                <Text style={styles.primaryBtnText}>{t.changePassword}</Text>
              )}
            </TouchableOpacity>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
};

// =========================================================================
// 5. PAYMENT / UPI CONFIRMATION SHARE MODAL
// =========================================================================
export const PaymentNotifyModal = ({ visible, shop, totalDue, onClose }) => {
  const [amount, setAmount] = useState('');
  const [billBook, setBillBook] = useState('GST');
  const [mode, setMode] = useState('UPI');
  const [refNo, setRefNo] = useState('');

  useEffect(() => {
    if (visible) {
      setAmount(totalDue > 0 ? String(totalDue) : '');
      setRefNo('');
    }
  }, [visible, totalDue]);

  const handleSendPaymentWhatsApp = () => {
    const amt = parseFloat(amount);
    if (!amt || amt <= 0) {
      Alert.alert('Invalid Amount', 'Please enter the payment amount.');
      return;
    }
    const salesmanPhone = shop?.assignedSalesmen?.[0]?.phone || '';
    const msg =
      `*Payment Sent Confirmation — ${shop?.shopName || 'Retail Shop'}*\n\n` +
      `City: ${shop?.city || ''}\n` +
      `Amount Paid: *₹${amt.toLocaleString()}*\n` +
      `Ledger Book: ${billBook === 'GST' ? 'GST Bill' : 'Non-GST / Rough'}\n` +
      `Mode: ${mode}\n` +
      `${refNo ? `Ref / UTR / Cheque No: ${refNo}\n` : ''}` +
      `\nPlease update our shop ledger and send receipt. Thank you!`;

    openWhatsAppMessage(salesmanPhone, msg);
    onClose();
  };

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <View style={styles.overlay}>
        <View style={styles.sheet}>
          <View style={styles.sheetHeader}>
            <View>
              <Text style={styles.sheetTitle}>💳 Notify Payment / UPI</Text>
              <Text style={styles.sheetSub}>Send payment reference to warehouse / salesman</Text>
            </View>
            <TouchableOpacity onPress={onClose} style={styles.closeBtn}>
              <Text style={styles.closeText}>✕</Text>
            </TouchableOpacity>
          </View>

          <Text style={styles.fieldLabel}>Amount Paid (₹)</Text>
          <TextInput
            style={styles.input}
            keyboardType="numeric"
            placeholder="e.g. 25000"
            placeholderTextColor="#64748b"
            value={amount}
            onChangeText={setAmount}
          />

          <Text style={[styles.fieldLabel, { marginTop: 10 }]}>Ledger Book</Text>
          <View style={styles.segmentRow}>
            {['GST', 'NON_GST'].map((b) => (
              <TouchableOpacity
                key={b}
                style={[styles.segmentBtn, billBook === b && styles.segmentBtnGst]}
                onPress={() => setBillBook(b)}
              >
                <Text style={[styles.segmentText, billBook === b && styles.segmentTextActive]}>
                  {b === 'GST' ? 'GST Bill' : 'Rough / Non-GST'}
                </Text>
              </TouchableOpacity>
            ))}
          </View>

          <Text style={[styles.fieldLabel, { marginTop: 10 }]}>Payment Mode</Text>
          <View style={styles.segmentRow}>
            {['UPI', 'BANK_TRANSFER', 'CHEQUE'].map((m) => (
              <TouchableOpacity
                key={m}
                style={[styles.segmentBtn, mode === m && styles.segmentBtnGst]}
                onPress={() => setMode(m)}
              >
                <Text style={[styles.segmentText, mode === m && styles.segmentTextActive]}>
                  {m === 'BANK_TRANSFER' ? 'NEFT/RTGS' : m}
                </Text>
              </TouchableOpacity>
            ))}
          </View>

          <Text style={[styles.fieldLabel, { marginTop: 10 }]}>UPI UTR / Transaction / Cheque No.</Text>
          <TextInput
            style={styles.input}
            placeholder="Enter reference number"
            placeholderTextColor="#64748b"
            value={refNo}
            onChangeText={setRefNo}
          />

          <TouchableOpacity style={styles.primaryBtn} onPress={handleSendPaymentWhatsApp}>
            <Text style={styles.primaryBtnText}>Send Payment Confirmation on WhatsApp →</Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(2, 6, 23, 0.82)',
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: '#0f172a',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderTopWidth: 1,
    borderColor: '#1e293b',
    padding: 16,
    maxHeight: '90%',
  },
  sheetHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#1e293b',
    marginBottom: 12,
  },
  sheetTitle: { color: '#ffffff', fontSize: 16, fontWeight: 'bold' },
  sheetSub: { color: '#94a3b8', fontSize: 11, marginTop: 2 },
  closeBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: '#1e293b',
    alignItems: 'center',
    justifyContent: 'center',
  },
  closeText: { color: '#cbd5e1', fontSize: 13, fontWeight: 'bold' },
  clearBtn: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: 'rgba(244, 63, 94, 0.15)',
    borderWidth: 1,
    borderColor: 'rgba(244, 63, 94, 0.35)',
  },
  clearBtnText: { color: '#fb7185', fontSize: 11, fontWeight: 'bold' },
  cartRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#1e293b',
  },
  orderItemRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#1e293b',
  },
  orderThumbBox: {
    width: 44,
    height: 44,
    borderRadius: 10,
    backgroundColor: '#090d16',
    borderWidth: 1,
    borderColor: '#1e293b',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  orderThumbImg: { width: '100%', height: '100%' },
  orderThumbFallback: { fontSize: 18 },
  cartItemName: { color: '#ffffff', fontSize: 13, fontWeight: 'bold' },
  cartItemMeta: { color: '#94a3b8', fontSize: 11, marginTop: 2 },
  cartQtyControls: { flexDirection: 'row', alignItems: 'center', marginRight: 10 },
  qtyBtn: {
    width: 26,
    height: 26,
    borderRadius: 8,
    backgroundColor: '#1e293b',
    alignItems: 'center',
    justifyContent: 'center',
  },
  qtyBtnText: { color: '#ffffff', fontSize: 15, fontWeight: 'bold' },
  qtyValue: { color: '#ffffff', fontSize: 13, fontWeight: 'bold', minWidth: 28, textAlign: 'center' },
  cartLineTotal: { color: '#34d399', fontSize: 13, fontWeight: 'bold', minWidth: 62, textAlign: 'right' },
  fieldLabel: { color: '#cbd5e1', fontSize: 11, fontWeight: '700', marginBottom: 6, marginTop: 6 },
  segmentRow: { flexDirection: 'row', gap: 8, marginBottom: 8 },
  segmentBtn: {
    flex: 1,
    paddingVertical: 9,
    paddingHorizontal: 8,
    borderRadius: 10,
    backgroundColor: '#090d16',
    borderWidth: 1,
    borderColor: '#1e293b',
    alignItems: 'center',
  },
  segmentBtnGst: { backgroundColor: '#0284c7', borderColor: '#38bdf8' },
  segmentBtnRough: { backgroundColor: '#b45309', borderColor: '#f59e0b' },
  segmentText: { color: '#94a3b8', fontSize: 11, fontWeight: 'bold' },
  segmentTextActive: { color: '#ffffff' },
  input: {
    backgroundColor: '#090d16',
    borderWidth: 1,
    borderColor: '#1e293b',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 9,
    color: '#ffffff',
    fontSize: 12,
  },
  warningBox: {
    marginTop: 8,
    padding: 9,
    borderRadius: 10,
    backgroundColor: 'rgba(245, 158, 11, 0.14)',
    borderWidth: 1,
    borderColor: 'rgba(245, 158, 11, 0.4)',
  },
  warningText: { color: '#fbbf24', fontSize: 11, fontWeight: '600' },
  totalsBox: {
    marginTop: 10,
    padding: 12,
    borderRadius: 12,
    backgroundColor: '#090d16',
    borderWidth: 1,
    borderColor: '#1e293b',
  },
  totalLine: { flexDirection: 'row', justifyContent: 'space-between' },
  totalMuted: { color: '#94a3b8', fontSize: 12 },
  totalMutedVal: { color: '#cbd5e1', fontSize: 12, fontWeight: '600' },
  totalStrong: { color: '#ffffff', fontSize: 14, fontWeight: 'bold' },
  totalStrongVal: { color: '#34d399', fontSize: 15, fontWeight: 'bold' },
  primaryBtn: {
    marginTop: 12,
    backgroundColor: '#0284c7',
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryBtnText: { color: '#ffffff', fontSize: 13, fontWeight: 'bold' },
  secondaryBtn: {
    backgroundColor: '#1e293b',
    borderWidth: 1,
    borderColor: '#334155',
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryBtnText: { color: '#e2e8f0', fontSize: 12, fontWeight: 'bold' },
  detailImgBox: {
    height: 190,
    backgroundColor: '#030712',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#1e293b',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
    overflow: 'hidden',
    position: 'relative',
  },
  detailImg: { width: '100%', height: '100%' },
  zoomHintPill: {
    position: 'absolute',
    bottom: 8,
    right: 8,
    backgroundColor: 'rgba(15, 23, 42, 0.88)',
    borderRadius: 10,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderWidth: 1,
    borderColor: '#334155',
  },
  zoomHintPillText: { color: '#38bdf8', fontSize: 10, fontWeight: 'bold' },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 14,
    backgroundColor: '#090d16',
    borderWidth: 1,
    borderColor: '#1e293b',
    marginRight: 6,
  },
  chipActive: { backgroundColor: '#0284c7', borderColor: '#38bdf8' },
  chipText: { color: '#94a3b8', fontSize: 11, fontWeight: '600' },
  chipTextActive: { color: '#ffffff', fontWeight: 'bold' },
  infoGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 10 },
  infoCell: {
    width: '48.5%',
    backgroundColor: '#090d16',
    borderRadius: 10,
    padding: 10,
    borderWidth: 1,
    borderColor: '#1e293b',
  },
  infoLabel: { color: '#64748b', fontSize: 10, fontWeight: '700' },
  infoVal: { color: '#ffffff', fontSize: 12, fontWeight: 'bold', marginTop: 2 },
  descBox: {
    backgroundColor: '#090d16',
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: '#1e293b',
    marginBottom: 12,
  },
  descText: { color: '#cbd5e1', fontSize: 12, lineHeight: 17 },
  noteBanner: {
    backgroundColor: 'rgba(56, 189, 248, 0.12)',
    borderRadius: 10,
    padding: 10,
    borderWidth: 1,
    borderColor: 'rgba(56, 189, 248, 0.3)',
    marginBottom: 8,
  },
  noteBannerText: { color: '#e0f2fe', fontSize: 11, fontWeight: '600' },
  supportRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#090d16',
    borderRadius: 12,
    padding: 10,
    borderWidth: 1,
    borderColor: '#1e293b',
    marginBottom: 8,
  },
  miniCallBtn: {
    backgroundColor: '#0284c7',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  miniWaBtn: {
    backgroundColor: '#059669',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  miniBtnText: { color: '#ffffff', fontSize: 11, fontWeight: 'bold' },
});
