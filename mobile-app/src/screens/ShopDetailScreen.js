import React, { useState, useEffect, useMemo } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  TextInput,
  Modal,
  StyleSheet,
  ActivityIndicator,
  RefreshControl,
  Linking,
  Alert,
} from 'react-native';
import { mobileAPI } from '../config/api';
import { AutoHideScrollbar, useAutoHideScrollbar } from '../components/AutoHideScrollbar';
import {
  getCurrentGpsCoords,
  isDemoCoordinates,
  isValidCoords,
  openShopInGoogleMaps,
  parseGoogleMapsCoords,
} from '../utils/locationHelper';

export const ShopDetailScreen = ({ shop, onBack, onPunchOrder, onCollectPayment }) => {
  const scrollbar = useAutoHideScrollbar();
  const [shopData, setShopData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [activeTab, setActiveTab] = useState('ORDERS'); // 'ORDERS' or 'PAYMENTS'
  const [editModalVisible, setEditModalVisible] = useState(false);
  const [savingEdit, setSavingEdit] = useState(false);
  const [pinningGps, setPinningGps] = useState(false);
  const [mapsLinkInput, setMapsLinkInput] = useState('');

  // Edit form state
  const [editForm, setEditForm] = useState({
    shopName: '',
    ownerName: '',
    phone: '',
    altPhone: '',
    address: '',
    city: '',
    latitude: null,
    longitude: null,
  });

  const fetchShopDetails = async () => {
    try {
      const res = await mobileAPI.get(`/shops/${shop._id}`);
      if (res.data.success) {
        setShopData(res.data);
      }
    } catch (err) {
      console.warn('Error fetching shop details:', err.message);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  const onRefresh = () => {
    setRefreshing(true);
    fetchShopDetails();
  };

  useEffect(() => {
    setLoading(true);
    fetchShopDetails();
  }, [shop._id]);

  const currentShop = shopData?.shop || shop;
  const orders = shopData?.orders || [];
  const payments = shopData?.payments || [];
  const totalDue = (currentShop.gstBalance || 0) + (currentShop.nonGstBalance || 0);
  const [expandedOrders, setExpandedOrders] = useState({});

  // Compute FIFO payment coverage across unified ledger to determine which bills are PAID vs DUE
  const ordersWithSettlement = useMemo(() => {
    if (!orders || orders.length === 0) return [];

    let payRemaining = payments.reduce((sum, p) => sum + (p.amount || 0), 0);

    // Oldest orders first to apply payments FIFO
    const sorted = [...orders].sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt));

    const settledMap = {};
    for (const ord of sorted) {
      let paidAmount = 0;
      let dueAmount = ord.totalAmount || 0;
      let paymentStatus = 'DUE';

      if (payRemaining >= (ord.totalAmount || 0)) {
        paidAmount = ord.totalAmount || 0;
        dueAmount = 0;
        paymentStatus = 'PAID';
        payRemaining -= paidAmount;
      } else if (payRemaining > 0) {
        paidAmount = payRemaining;
        dueAmount = (ord.totalAmount || 0) - payRemaining;
        paymentStatus = 'PARTIAL';
        payRemaining = 0;
      }

      settledMap[ord._id] = {
        paidAmount,
        dueAmount,
        paymentStatus,
      };
    }

    return orders.map((o) => ({
      ...o,
      ...(settledMap[o._id] || { paidAmount: 0, dueAmount: o.totalAmount, paymentStatus: 'DUE' }),
    }));
  }, [orders, payments]);

  const handleOpenEdit = () => {
    const rawLat = currentShop.location?.latitude;
    const rawLng = currentShop.location?.longitude;
    const hasRealPin = isValidCoords(rawLat, rawLng) && !isDemoCoordinates(rawLat, rawLng);
    setEditForm({
      shopName: currentShop.shopName || '',
      ownerName: currentShop.ownerName || '',
      phone: currentShop.phone || '',
      altPhone: currentShop.altPhone || '',
      address: currentShop.address || '',
      city: currentShop.city || '',
      latitude: hasRealPin ? rawLat : null,
      longitude: hasRealPin ? rawLng : null,
    });
    setMapsLinkInput('');
    setEditModalVisible(true);
  };

  const handleRepinGps = async () => {
    setPinningGps(true);
    try {
      const live = await getCurrentGpsCoords();
      setEditForm((prev) => ({
        ...prev,
        latitude: live.latitude,
        longitude: live.longitude,
      }));
      Alert.alert('Live GPS Captured', `Updated real coordinates:\nLat: ${live.latitude}, Lng: ${live.longitude}`);
    } catch (err) {
      Alert.alert('GPS Error', err.message || 'Could not acquire live GPS location.');
    } finally {
      setPinningGps(false);
    }
  };

  const handleApplyMapsLink = () => {
    const parsed = parseGoogleMapsCoords(mapsLinkInput);
    if (!parsed) {
      Alert.alert('Invalid Location', 'Paste a Google Maps link or coordinates like "22.3039, 70.8022".');
      return;
    }
    setEditForm((prev) => ({
      ...prev,
      latitude: parsed.latitude,
      longitude: parsed.longitude,
    }));
    Alert.alert('Location Applied', `Lat: ${parsed.latitude}, Lng: ${parsed.longitude}`);
  };

  const handleSaveEdit = async () => {
    if (!editForm.shopName || !editForm.ownerName || !editForm.phone) {
      Alert.alert('Validation', 'Shop Name, Owner Name, and Phone are required.');
      return;
    }

    let finalLat = editForm.latitude;
    let finalLng = editForm.longitude;
    if (mapsLinkInput.trim()) {
      const parsed = parseGoogleMapsCoords(mapsLinkInput);
      if (parsed) {
        finalLat = parsed.latitude;
        finalLng = parsed.longitude;
      }
    }

    setSavingEdit(true);
    try {
      const payload = {
        shopName: editForm.shopName,
        ownerName: editForm.ownerName,
        phone: editForm.phone,
        altPhone: editForm.altPhone,
        address: editForm.address,
        city: editForm.city,
        location: {
          latitude: isValidCoords(finalLat, finalLng) ? parseFloat(finalLat) : null,
          longitude: isValidCoords(finalLat, finalLng) ? parseFloat(finalLng) : null,
        },
      };

      const res = await mobileAPI.put(`/shops/${currentShop._id}`, payload);
      if (res.data.success) {
        Alert.alert('Saved ✅', 'Shop profile and geofence coordinates updated successfully.');
        setEditModalVisible(false);
        fetchShopDetails();
      }
    } catch (err) {
      Alert.alert('Update Failed', err.response?.data?.message || 'Server error');
    } finally {
      setSavingEdit(false);
    }
  };

  const handleShareLedgerWhatsApp = () => {
    const cleanPhone = currentShop.phone?.replace(/[^0-9]/g, '');
    const recipient = cleanPhone?.length === 10 ? '91' + cleanPhone : cleanPhone;
    const msg = `*SHIVAM MARKETING - WHOLESALE ACCOUNT STATEMENT*\n------------------------------\n🏪 *Shop:* ${currentShop.shopName}\n👤 *Owner:* ${currentShop.ownerName}\n💰 *Total Outstanding Due:* ₹${totalDue.toLocaleString()}\n------------------------------\nPlease clear outstanding balance for uninterrupted dispatch deliveries. Thank you!`;
    Linking.openURL(`https://wa.me/${recipient}?text=${encodeURIComponent(msg)}`);
  };

  return (
    <View style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity style={styles.backBtn} onPress={onBack}>
          <Text style={styles.backBtnText}>&larr; Back</Text>
        </TouchableOpacity>
        <View style={{ flex: 1, marginHorizontal: 10 }}>
          <Text style={styles.headerTitle} numberOfLines={1}>
            {currentShop.shopName}
          </Text>
          <Text style={styles.headerSubtitle}>
            {currentShop.city ? `${currentShop.city} • ` : ''}Verified Retailer
          </Text>
        </View>
        <TouchableOpacity style={styles.editBtn} onPress={handleOpenEdit}>
          <Text style={styles.editBtnText}>✏️ Edit</Text>
        </TouchableOpacity>
      </View>

      <View style={{ flex: 1 }}>
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        {...scrollbar.scrollHandlers}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            colors={['#0284c7']}
            tintColor="#38bdf8"
          />
        }
      >
        {/* Shop Info Card with Embedded 3-Column Balance Matrix (Simulator Style) */}
        <View style={styles.profileCard}>
          <View style={styles.profileTopRow}>
            <View style={{ flex: 1, paddingRight: 8 }}>
              <Text style={styles.profileShopName} numberOfLines={1}>
                {currentShop.shopName}
              </Text>
              <Text style={styles.profileMeta}>
                Prop: {currentShop.ownerName} • {currentShop.phone}
              </Text>
              <Text style={styles.profileAddress} numberOfLines={1}>
                📍 {currentShop.address || 'Market Area'}, {currentShop.city || 'Morbi'}
              </Text>
            </View>
            <TouchableOpacity style={styles.editPillBtn} onPress={handleOpenEdit}>
              <Text style={styles.editPillText}>✏️ Edit / GPS</Text>
            </TouchableOpacity>
          </View>

          {/* Unified Outstanding Balance */}
          <View style={styles.balanceMatrix}>
            <View style={styles.balanceCol}>
              <Text style={styles.balanceLabel}>Total Outstanding Balance</Text>
              <Text style={styles.balanceValTotal}>₹{totalDue.toLocaleString()}</Text>
            </View>
          </View>
        </View>

        {/* Primary Field Sales 2x2 Action Matrix (Simulator Style) */}
        <View style={styles.actionMatrixGrid}>
          {/* Row 1: Beat Visit Actions */}
          <View style={styles.actionRow}>
            <TouchableOpacity
              style={styles.takeOrderBtn}
              onPress={() => onPunchOrder(currentShop)}
            >
              <Text style={styles.takeOrderBtnText}>🛍️ Take Order</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.collectPaymentBtn}
              onPress={() => onCollectPayment(currentShop)}
            >
              <Text style={styles.collectPaymentBtnText}>💳 Collect Payment</Text>
            </TouchableOpacity>
          </View>

          {/* Row 2: Phone / Remote Desk Actions */}
          <View style={styles.actionRow}>
            <TouchableOpacity
              style={styles.phoneOrderBtn}
              onPress={() => onPunchOrder(currentShop)}
            >
              <Text style={styles.phoneOrderBtnText}>📞 Phone Order (No Visit)</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.remotePaymentBtn}
              onPress={() => onCollectPayment(currentShop)}
            >
              <Text style={styles.remotePaymentBtnText}>💳 Remote Payment</Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* Quick Contact & WhatsApp Bar */}
        <View style={styles.contactBarRow}>
          <TouchableOpacity style={styles.contactPill} onPress={() => {
            const cleanPhone = currentShop.phone?.replace(/[^0-9]/g, '');
            if (cleanPhone) Linking.openURL(`tel:${cleanPhone}`);
          }}>
            <Text style={styles.contactPillText}>📞 Call</Text>
          </TouchableOpacity>

          <TouchableOpacity style={styles.contactPill} onPress={handleShareLedgerWhatsApp}>
            <Text style={styles.contactPillText}>📲 WhatsApp</Text>
          </TouchableOpacity>

          <TouchableOpacity style={styles.contactPill} onPress={() => openShopInGoogleMaps(currentShop)}>
            <Text style={styles.contactPillText}>🗺️ Maps</Text>
          </TouchableOpacity>
        </View>

        {/* Tabs: Orders vs Receipts */}
        <View style={styles.tabRow}>
          <TouchableOpacity
            style={[styles.tabBtn, activeTab === 'ORDERS' && styles.tabBtnActive]}
            onPress={() => setActiveTab('ORDERS')}
          >
            <Text style={[styles.tabBtnText, activeTab === 'ORDERS' && styles.tabBtnTextActive]}>
              📦 Orders History ({orders.length})
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.tabBtn, activeTab === 'PAYMENTS' && styles.tabBtnActive]}
            onPress={() => setActiveTab('PAYMENTS')}
          >
            <Text style={[styles.tabBtnText, activeTab === 'PAYMENTS' && styles.tabBtnTextActive]}>
              📑 Payment Receipts ({payments.length})
            </Text>
          </TouchableOpacity>
        </View>

        {/* Tab Content */}
        {loading ? (
          <ActivityIndicator color="#0284c7" size="large" style={{ marginTop: 20 }} />
        ) : activeTab === 'ORDERS' ? (
          ordersWithSettlement.length === 0 ? (
            <Text style={styles.emptyText}>No orders punched for this shop yet.</Text>
          ) : (
            ordersWithSettlement.map((o) => {
              const isExpanded = Boolean(expandedOrders[o._id]);
              return (
                <View key={o._id} style={styles.itemCard}>
                  {/* Order Header Row */}
                  <View style={styles.itemHeader}>
                    <Text style={styles.itemTitle}>{o.orderNumber}</Text>
                    <View style={styles.statusBadge}>
                      <Text style={styles.statusBadgeText}>{o.status}</Text>
                    </View>
                  </View>

                  {/* Payment Dues Badge & Date Row */}
                  <View style={styles.payStatusRow}>
                    <Text style={styles.itemMeta}>
                      Placed: {new Date(o.createdAt).toLocaleDateString('en-IN')}
                    </Text>
                    <View style={[
                      styles.payStatusBadge,
                      o.paymentStatus === 'PAID' ? styles.payBadgePaid :
                      o.paymentStatus === 'PARTIAL' ? styles.payBadgePartial : styles.payBadgeDue
                    ]}>
                      <Text style={[
                        styles.payStatusBadgeText,
                        o.paymentStatus === 'PAID' ? styles.payTextPaid :
                        o.paymentStatus === 'PARTIAL' ? styles.payTextPartial : styles.payTextDue
                      ]}>
                        {o.paymentStatus === 'PAID' ? '✓ PAID' :
                         o.paymentStatus === 'PARTIAL' ? `⚠️ ₹${o.dueAmount.toLocaleString()} Due` :
                         `⏳ ₹${o.dueAmount.toLocaleString()} Unpaid`}
                      </Text>
                    </View>
                  </View>

                  {/* Footer with Expandable Products Trigger */}
                  <TouchableOpacity
                    style={styles.itemFooter}
                    onPress={() => setExpandedOrders(prev => ({ ...prev, [o._id]: !prev[o._id] }))}
                    activeOpacity={0.7}
                  >
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, flex: 1 }}>
                      <Text style={styles.itemCount}>
                        📦 {o.items?.length || 0} Products ({o.items?.reduce((s, i) => s + (i.boxCount || 1), 0)} Boxes)
                      </Text>
                      <Text style={styles.expandToggleText}>
                        {isExpanded ? ' ▲ Hide' : ' ▼ View'}
                      </Text>
                    </View>
                    <Text style={styles.itemAmount}>₹{o.totalAmount?.toLocaleString()}</Text>
                  </TouchableOpacity>

                  {/* Collapsible Product Items List */}
                  {isExpanded && (
                    <View style={styles.expandedProductsContainer}>
                      <View style={styles.expandedHeaderRow}>
                        <Text style={styles.expandedHeaderTitle}>PRODUCTS IN THIS BILL:</Text>
                      </View>
                      <View style={styles.expandedItemsList}>
                        {(o.items || []).map((item, idx) => (
                          <View key={idx} style={styles.expandedItemRow}>
                            <View style={{ flex: 1, paddingRight: 8 }}>
                              <Text style={styles.expandedItemName} numberOfLines={1}>
                                {item.name}
                              </Text>
                              <Text style={styles.expandedItemSub}>
                                {item.variantName ? `Size: ${item.variantName} • ` : ''}
                                {item.sku ? `SKU: ${item.sku}` : ''}
                              </Text>
                            </View>
                            <View style={{ alignItems: 'flex-end' }}>
                              <Text style={styles.expandedItemQty}>
                                {item.quantity} pcs × ₹{item.price}
                              </Text>
                              <Text style={styles.expandedItemSubtotal}>
                                ₹{(item.subtotal || item.quantity * item.price).toLocaleString()}
                              </Text>
                            </View>
                          </View>
                        ))}
                      </View>

                      {/* Bill Dues Summary Box */}
                      <View style={styles.billSummaryBreakdown}>
                        <View style={styles.billSummaryRow}>
                          <Text style={styles.billSummaryLabel}>Bill Total:</Text>
                          <Text style={styles.billSummaryValue}>₹{o.totalAmount?.toLocaleString()}</Text>
                        </View>
                        <View style={styles.billSummaryRow}>
                          <Text style={styles.billSummaryLabel}>Payment Cleared:</Text>
                          <Text style={[styles.billSummaryValue, { color: '#34d399' }]}>
                            ₹{(o.paidAmount || 0).toLocaleString()}
                          </Text>
                        </View>
                        <View style={styles.billSummaryRow}>
                          <Text style={styles.billSummaryLabel}>Balance Due on Bill:</Text>
                          <Text style={[styles.billSummaryValue, { color: o.dueAmount > 0 ? '#f43f5e' : '#34d399', fontWeight: 'bold' }]}>
                            ₹{(o.dueAmount || 0).toLocaleString()}
                          </Text>
                        </View>
                      </View>
                    </View>
                  )}
                </View>
              );
            })
          )
        ) : (
          payments.length === 0 ? (
            <Text style={styles.emptyText}>No payment receipts recorded yet.</Text>
          ) : (
            payments.map((p) => (
              <View key={p._id} style={styles.itemCard}>
                <View style={styles.itemHeader}>
                  <Text style={styles.itemTitle}>{p.receiptNumber}</Text>
                  <Text style={styles.paymentMode}>{p.mode} {p.chequeNumber ? `(#${p.chequeNumber})` : ''}</Text>
                </View>
                <Text style={styles.itemMeta}>
                  Collected: {new Date(p.collectedAt).toLocaleDateString('en-IN')}
                </Text>
                <View style={styles.itemFooter}>
                  <Text style={styles.paymentCredited}>Credited to Ledger</Text>
                  <Text style={styles.paidAmount}>₹{p.amount?.toLocaleString()}</Text>
                </View>
              </View>
            ))
          )
        )}
      </ScrollView>
      <AutoHideScrollbar {...scrollbar.scrollbarProps} />
      </View>

      {/* Edit Shop Modal */}
      <Modal visible={editModalVisible} animationType="slide" transparent>
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Edit Shop Details & GPS Location</Text>
              <TouchableOpacity onPress={() => setEditModalVisible(false)}>
                <Text style={styles.modalClose}>✕</Text>
              </TouchableOpacity>
            </View>

            <ScrollView contentContainerStyle={styles.modalScroll}>
              <View style={styles.inputGroup}>
                <Text style={styles.inputLabel}>Shop / Firm Name *</Text>
                <TextInput
                  style={styles.modalInput}
                  value={editForm.shopName}
                  onChangeText={(v) => setEditForm({ ...editForm, shopName: v })}
                />
              </View>

              <View style={styles.inputGroup}>
                <Text style={styles.inputLabel}>Owner Name *</Text>
                <TextInput
                  style={styles.modalInput}
                  value={editForm.ownerName}
                  onChangeText={(v) => setEditForm({ ...editForm, ownerName: v })}
                />
              </View>

              <View style={styles.inputGroup}>
                <Text style={styles.inputLabel}>Mobile Phone *</Text>
                <TextInput
                  style={styles.modalInput}
                  keyboardType="phone-pad"
                  value={editForm.phone}
                  onChangeText={(v) => setEditForm({ ...editForm, phone: v })}
                />
              </View>

              <View style={styles.inputGroup}>
                <Text style={styles.inputLabel}>Alternate Phone / WhatsApp</Text>
                <TextInput
                  style={styles.modalInput}
                  keyboardType="phone-pad"
                  value={editForm.altPhone}
                  onChangeText={(v) => setEditForm({ ...editForm, altPhone: v })}
                />
              </View>

              <View style={styles.inputGroup}>
                <Text style={styles.inputLabel}>City / Area</Text>
                <TextInput
                  style={styles.modalInput}
                  value={editForm.city}
                  onChangeText={(v) => setEditForm({ ...editForm, city: v })}
                />
              </View>

              <View style={styles.inputGroup}>
                <Text style={styles.inputLabel}>Detailed Address</Text>
                <TextInput
                  style={styles.modalInput}
                  value={editForm.address}
                  onChangeText={(v) => setEditForm({ ...editForm, address: v })}
                />
              </View>

              {/* Repin Live GPS Geofence or Paste Maps Link */}
              <TouchableOpacity
                style={styles.repinGpsBtn}
                onPress={handleRepinGps}
                disabled={pinningGps}
              >
                {pinningGps ? (
                  <ActivityIndicator color="#38bdf8" size="small" />
                ) : (
                  <>
                    <Text style={styles.repinGpsText}>📡 Capture Real Live GPS Location</Text>
                    <Text style={styles.repinGpsSub}>
                      {isValidCoords(editForm.latitude, editForm.longitude)
                        ? `Pinned: ${editForm.latitude}, ${editForm.longitude}`
                        : 'No real GPS pin saved yet'}
                    </Text>
                  </>
                )}
              </TouchableOpacity>

              <View style={{ flexDirection: 'row', gap: 6, alignItems: 'center', marginTop: 8 }}>
                <TextInput
                  style={[styles.modalInput, { flex: 1, fontSize: 11 }]}
                  placeholder="Or paste Google Maps link / lat, lng"
                  placeholderTextColor="#64748b"
                  value={mapsLinkInput}
                  onChangeText={setMapsLinkInput}
                  autoCapitalize="none"
                  autoCorrect={false}
                />
                <TouchableOpacity
                  style={{ backgroundColor: '#0284c7', paddingHorizontal: 12, paddingVertical: 10, borderRadius: 10 }}
                  onPress={handleApplyMapsLink}
                >
                  <Text style={{ color: '#ffffff', fontSize: 11, fontWeight: 'bold' }}>Apply</Text>
                </TouchableOpacity>
              </View>
            </ScrollView>

            <View style={styles.modalFooter}>
              <TouchableOpacity
                style={styles.modalCancelBtn}
                onPress={() => setEditModalVisible(false)}
              >
                <Text style={styles.modalCancelText}>Cancel</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.modalSaveBtn}
                onPress={handleSaveEdit}
                disabled={savingEdit}
              >
                {savingEdit ? (
                  <ActivityIndicator color="#ffffff" size="small" />
                ) : (
                  <Text style={styles.modalSaveText}>Save Changes</Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#090d16',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingTop: 6,
    paddingBottom: 10,
    minHeight: 56,
    backgroundColor: '#090d16',
    borderBottomWidth: 1,
    borderBottomColor: '#1e293b',
  },
  backBtn: {
    paddingVertical: 6,
    paddingHorizontal: 10,
    backgroundColor: '#1e293b',
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#334155',
  },
  backBtnText: {
    color: '#38bdf8',
    fontSize: 12,
    fontWeight: 'bold',
  },
  headerTitle: {
    fontSize: 15,
    fontWeight: 'bold',
    color: '#ffffff',
  },
  headerSubtitle: {
    fontSize: 11,
    color: '#38bdf8',
  },
  editBtn: {
    paddingVertical: 6,
    paddingHorizontal: 10,
    backgroundColor: '#0c4a6e',
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#0284c7',
  },
  editBtnText: {
    color: '#38bdf8',
    fontSize: 11,
    fontWeight: 'bold',
  },
  scrollContent: {
    padding: 14,
    paddingBottom: 40,
  },
  profileCard: {
    backgroundColor: '#0f172a',
    borderRadius: 16,
    padding: 12,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#1e293b',
  },
  profileTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 10,
  },
  profileShopName: {
    fontSize: 15,
    fontWeight: 'bold',
    color: '#ffffff',
  },
  profileMeta: {
    fontSize: 11,
    color: '#94a3b8',
    marginTop: 2,
  },
  profileAddress: {
    fontSize: 11,
    color: '#64748b',
    marginTop: 2,
  },
  editPillBtn: {
    backgroundColor: 'rgba(2, 132, 199, 0.15)',
    borderWidth: 1,
    borderColor: 'rgba(56, 189, 248, 0.3)',
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  editPillText: {
    color: '#38bdf8',
    fontSize: 10,
    fontWeight: 'bold',
  },
  balanceMatrix: {
    flexDirection: 'row',
    backgroundColor: '#020617',
    borderRadius: 12,
    paddingVertical: 8,
    paddingHorizontal: 8,
    borderWidth: 1,
    borderColor: '#1e293b',
  },
  balanceCol: {
    flex: 1,
    alignItems: 'center',
  },
  balanceColDivider: {
    width: 1,
    backgroundColor: '#1e293b',
  },
  balanceLabel: {
    fontSize: 9,
    color: '#64748b',
    marginBottom: 2,
  },
  balanceValGst: {
    fontSize: 12,
    fontWeight: 'bold',
    color: '#34d399',
  },
  balanceValRough: {
    fontSize: 12,
    fontWeight: 'bold',
    color: '#fbbf24',
  },
  balanceValTotal: {
    fontSize: 12,
    fontWeight: 'bold',
    color: '#ffffff',
  },
  actionMatrixGrid: {
    gap: 8,
    marginBottom: 10,
  },
  actionRow: {
    flexDirection: 'row',
    gap: 8,
  },
  takeOrderBtn: {
    flex: 1,
    backgroundColor: '#0284c7',
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  takeOrderBtnText: {
    color: '#ffffff',
    fontSize: 12,
    fontWeight: 'bold',
  },
  collectPaymentBtn: {
    flex: 1,
    backgroundColor: '#059669',
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  collectPaymentBtnText: {
    color: '#ffffff',
    fontSize: 12,
    fontWeight: 'bold',
  },
  phoneOrderBtn: {
    flex: 1,
    backgroundColor: 'rgba(147, 51, 234, 0.15)',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: 'rgba(192, 132, 252, 0.35)',
    paddingVertical: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  phoneOrderBtnText: {
    color: '#c084fc',
    fontSize: 10,
    fontWeight: 'bold',
  },
  remotePaymentBtn: {
    flex: 1,
    backgroundColor: 'rgba(5, 150, 105, 0.15)',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: 'rgba(52, 211, 153, 0.35)',
    paddingVertical: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  remotePaymentBtnText: {
    color: '#34d399',
    fontSize: 10,
    fontWeight: 'bold',
  },
  contactBarRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 12,
  },
  contactPill: {
    flex: 1,
    backgroundColor: '#0f172a',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#1e293b',
    paddingVertical: 8,
    alignItems: 'center',
  },
  contactPillText: {
    color: '#38bdf8',
    fontSize: 11,
    fontWeight: 'bold',
  },
  tabRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 10,
  },
  tabBtn: {
    flex: 1,
    paddingVertical: 8,
    alignItems: 'center',
    backgroundColor: '#0f172a',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#1e293b',
  },
  tabBtnActive: {
    backgroundColor: '#0c4a6e',
    borderColor: '#0284c7',
  },
  tabBtnText: {
    color: '#94a3b8',
    fontSize: 11,
    fontWeight: '600',
  },
  tabBtnTextActive: {
    color: '#38bdf8',
    fontWeight: 'bold',
  },
  itemCard: {
    backgroundColor: '#0f172a',
    borderRadius: 14,
    padding: 12,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: '#1e293b',
  },
  itemHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 4,
  },
  itemTitle: {
    fontSize: 14,
    fontWeight: 'bold',
    color: '#f8fafc',
  },
  statusBadge: {
    backgroundColor: '#065f46',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 6,
  },
  statusBadgeText: {
    color: '#34d399',
    fontSize: 10,
    fontWeight: 'bold',
  },
  billTypeBadge: {
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: 4,
  },
  billTypeGst: {
    backgroundColor: 'rgba(16, 185, 129, 0.2)',
    borderWidth: 1,
    borderColor: 'rgba(52, 211, 153, 0.4)',
  },
  billTypeRough: {
    backgroundColor: 'rgba(245, 158, 11, 0.2)',
    borderWidth: 1,
    borderColor: 'rgba(251, 191, 36, 0.4)',
  },
  billTypeText: {
    fontSize: 9,
    fontWeight: 'bold',
  },
  billTypeTextGst: {
    color: '#34d399',
  },
  billTypeTextRough: {
    color: '#fbbf24',
  },
  payStatusRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  payStatusBadge: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 6,
  },
  payBadgePaid: {
    backgroundColor: 'rgba(16, 185, 129, 0.15)',
    borderWidth: 1,
    borderColor: 'rgba(52, 211, 153, 0.4)',
  },
  payBadgePartial: {
    backgroundColor: 'rgba(245, 158, 11, 0.15)',
    borderWidth: 1,
    borderColor: 'rgba(251, 191, 36, 0.4)',
  },
  payBadgeDue: {
    backgroundColor: 'rgba(244, 63, 94, 0.15)',
    borderWidth: 1,
    borderColor: 'rgba(251, 113, 133, 0.4)',
  },
  payStatusBadgeText: {
    fontSize: 10,
    fontWeight: 'bold',
  },
  payTextPaid: {
    color: '#34d399',
  },
  payTextPartial: {
    color: '#fbbf24',
  },
  payTextDue: {
    color: '#fb7185',
  },
  expandToggleText: {
    fontSize: 10,
    fontWeight: 'bold',
    color: '#38bdf8',
  },
  expandedProductsContainer: {
    backgroundColor: '#020617',
    borderRadius: 10,
    marginTop: 8,
    padding: 10,
    borderWidth: 1,
    borderColor: '#1e293b',
  },
  expandedHeaderRow: {
    marginBottom: 6,
    borderBottomWidth: 1,
    borderBottomColor: '#1e293b',
    paddingBottom: 4,
  },
  expandedHeaderTitle: {
    fontSize: 9,
    fontWeight: 'bold',
    color: '#64748b',
    letterSpacing: 0.5,
  },
  expandedItemsList: {
    gap: 6,
    marginBottom: 8,
  },
  expandedItemRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 2,
  },
  expandedItemName: {
    fontSize: 11,
    fontWeight: 'bold',
    color: '#f1f5f9',
  },
  expandedItemSub: {
    fontSize: 9,
    color: '#64748b',
    marginTop: 1,
  },
  expandedItemQty: {
    fontSize: 10,
    color: '#94a3b8',
  },
  expandedItemSubtotal: {
    fontSize: 11,
    fontWeight: 'bold',
    color: '#ffffff',
  },
  billSummaryBreakdown: {
    borderTopWidth: 1,
    borderTopColor: '#1e293b',
    paddingTop: 6,
    gap: 3,
  },
  billSummaryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  billSummaryLabel: {
    fontSize: 10,
    color: '#94a3b8',
  },
  billSummaryValue: {
    fontSize: 10,
    fontWeight: '600',
    color: '#f8fafc',
  },
  itemMeta: {
    fontSize: 11,
    color: '#94a3b8',
  },
  itemFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderTopWidth: 1,
    borderTopColor: '#334155',
    paddingTop: 8,
  },
  itemCount: {
    fontSize: 11,
    color: '#cbd5e1',
  },
  itemAmount: {
    fontSize: 14,
    fontWeight: 'bold',
    color: '#34d399',
  },
  paymentMode: {
    fontSize: 12,
    fontWeight: 'bold',
    color: '#38bdf8',
  },
  paymentCredited: {
    fontSize: 11,
    color: '#34d399',
  },
  paidAmount: {
    fontSize: 14,
    fontWeight: 'bold',
    color: '#34d399',
  },
  emptyText: {
    color: '#64748b',
    textAlign: 'center',
    paddingVertical: 20,
    fontSize: 13,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.7)',
    justifyContent: 'center',
    padding: 16,
  },
  modalContent: {
    backgroundColor: '#111827',
    borderRadius: 20,
    padding: 20,
    maxHeight: '90%',
    borderWidth: 1,
    borderColor: '#1f2937',
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
  },
  modalTitle: {
    fontSize: 14,
    fontWeight: 'bold',
    color: '#ffffff',
  },
  modalClose: {
    fontSize: 18,
    color: '#94a3b8',
    fontWeight: 'bold',
  },
  modalScroll: {
    paddingBottom: 10,
  },
  inputGroup: {
    marginBottom: 12,
  },
  inputLabel: {
    fontSize: 11,
    color: '#94a3b8',
    fontWeight: 'bold',
    marginBottom: 4,
  },
  modalInput: {
    backgroundColor: '#1e293b',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
    color: '#ffffff',
    fontSize: 13,
    borderWidth: 1,
    borderColor: '#334155',
  },
  repinGpsBtn: {
    backgroundColor: '#0c4a6e',
    borderRadius: 10,
    padding: 12,
    alignItems: 'center',
    marginTop: 8,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#0284c7',
  },
  repinGpsText: {
    color: '#38bdf8',
    fontSize: 12,
    fontWeight: 'bold',
  },
  repinGpsSub: {
    color: '#94a3b8',
    fontSize: 10,
    marginTop: 2,
  },
  modalFooter: {
    flexDirection: 'row',
    gap: 10,
    borderTopWidth: 1,
    borderTopColor: '#1f2937',
    paddingTop: 12,
  },
  modalCancelBtn: {
    flex: 1,
    paddingVertical: 10,
    backgroundColor: '#1f2937',
    borderRadius: 10,
    alignItems: 'center',
  },
  modalCancelText: {
    color: '#94a3b8',
    fontSize: 12,
    fontWeight: 'bold',
  },
  modalSaveBtn: {
    flex: 1,
    paddingVertical: 10,
    backgroundColor: '#0284c7',
    borderRadius: 10,
    alignItems: 'center',
  },
  modalSaveText: {
    color: '#ffffff',
    fontSize: 12,
    fontWeight: 'bold',
  },
});
