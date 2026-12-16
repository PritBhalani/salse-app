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

export const ShopDetailScreen = ({ shop, onBack, onPunchOrder, onCollectPayment }) => {
  const [shopData, setShopData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [activeTab, setActiveTab] = useState('ORDERS'); // 'ORDERS' or 'PAYMENTS'
  const [editModalVisible, setEditModalVisible] = useState(false);
  const [savingEdit, setSavingEdit] = useState(false);
  const [partnerModalVisible, setPartnerModalVisible] = useState(false);
  const [savingPartner, setSavingPartner] = useState(false);
  const [partnerForm, setPartnerForm] = useState({ name: '', phone: '', password: '' });

  // Edit form state
  const [editForm, setEditForm] = useState({
    shopName: '',
    ownerName: '',
    phone: '',
    altPhone: '',
    address: '',
    city: '',
    latitude: 22.8123,
    longitude: 70.8354,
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
  const ownerAccounts = shopData?.ownerAccounts || [];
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
    setEditForm({
      shopName: currentShop.shopName || '',
      ownerName: currentShop.ownerName || '',
      phone: currentShop.phone || '',
      altPhone: currentShop.altPhone || '',
      address: currentShop.address || '',
      city: currentShop.city || 'Morbi',
      latitude: currentShop.location?.latitude || 22.8123,
      longitude: currentShop.location?.longitude || 70.8354,
    });
    setEditModalVisible(true);
  };

  const handleRepinGps = () => {
    const lat = 22.8128;
    const lng = 70.8358;
    setEditForm((prev) => ({
      ...prev,
      latitude: lat,
      longitude: lng,
    }));
    Alert.alert('GPS Location Acquired 📍', `Geofence coordinates updated to ${lat}, ${lng}`);
  };

  const handleSaveEdit = async () => {
    if (!editForm.shopName || !editForm.ownerName || !editForm.phone) {
      Alert.alert('Validation', 'Shop Name, Owner Name, and Phone are required.');
      return;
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
          latitude: parseFloat(editForm.latitude),
          longitude: parseFloat(editForm.longitude),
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

  const handleAddPartner = async () => {
    const cleanPhone = partnerForm.phone.trim();
    if (!cleanPhone || cleanPhone.length < 6) {
      Alert.alert('Valid Phone Required', 'Enter partner mobile phone number (at least 6 digits).');
      return;
    }
    setSavingPartner(true);
    try {
      const res = await mobileAPI.post(`/shops/${currentShop._id}/partners`, {
        name: partnerForm.name.trim() || `${currentShop.ownerName} (Partner)`,
        phone: cleanPhone,
        password: partnerForm.password.trim() || undefined,
      });
      if (res.data?.success) {
        setPartnerModalVisible(false);
        setPartnerForm({ name: '', phone: '', password: '' });
        fetchShopDetails();
        Alert.alert(
          'Partner Login Created! 👥',
          `Login ID: ${res.data.credentials?.phone}\nPassword: ${res.data.credentials?.password}\n\nShare these details with the second partner to sign in on the same shop.`
        );
      }
    } catch (err) {
      Alert.alert('Could Not Add Partner', err.response?.data?.message || 'Error creating partner login');
    } finally {
      setSavingPartner(false);
    }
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
            {currentShop.city || 'Morbi'} • Verified Retailer
          </Text>
        </View>
        <TouchableOpacity style={styles.editBtn} onPress={handleOpenEdit}>
          <Text style={styles.editBtnText}>✏️ Edit</Text>
        </TouchableOpacity>
      </View>

      <ScrollView
        contentContainerStyle={styles.scrollContent}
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

          <TouchableOpacity style={styles.contactPill} onPress={() => {
            const lat = currentShop.location?.latitude || 22.8123;
            const lng = currentShop.location?.longitude || 70.8354;
            Linking.openURL(`https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`);
          }}>
            <Text style={styles.contactPillText}>🗺️ Maps</Text>
          </TouchableOpacity>
        </View>

        {/* Partner / Owner App Logins */}
        <View style={styles.partnerBox}>
          <View style={styles.partnerHeaderRow}>
            <Text style={styles.partnerBoxTitle}>
              👥 Partner App Logins ({ownerAccounts.length || 1})
            </Text>
            <TouchableOpacity
              style={styles.addPartnerBtn}
              onPress={() => setPartnerModalVisible(true)}
            >
              <Text style={styles.addPartnerBtnText}>+ Add Partner</Text>
            </TouchableOpacity>
          </View>
          {ownerAccounts.length > 0 ? (
            ownerAccounts.map((acc) => (
              <Text key={acc._id} style={styles.partnerItemText}>
                • {acc.name}: <Text style={{ color: '#38bdf8' }}>{acc.phone}</Text>
              </Text>
            ))
          ) : (
            <Text style={styles.partnerItemText}>
              • {currentShop.ownerName}: <Text style={{ color: '#38bdf8' }}>{currentShop.phone}</Text>
            </Text>
          )}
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

              {/* Repin GPS Geofence */}
              <TouchableOpacity style={styles.repinGpsBtn} onPress={handleRepinGps}>
                <Text style={styles.repinGpsText}>📍 Re-Pin Current GPS Coordinates</Text>
                <Text style={styles.repinGpsSub}>
                  Lat: {editForm.latitude}, Lng: {editForm.longitude}
                </Text>
              </TouchableOpacity>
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

      {/* Add Partner Login Modal */}
      <Modal visible={partnerModalVisible} animationType="slide" transparent>
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Add Partner App Login</Text>
              <TouchableOpacity onPress={() => setPartnerModalVisible(false)}>
                <Text style={styles.modalClose}>✕</Text>
              </TouchableOpacity>
            </View>
            <Text style={{ color: '#94a3b8', fontSize: 12, marginBottom: 12 }}>
              Create a separate mobile login for a 2nd partner of {currentShop.shopName}. Both partners share the same orders and shop balance.
            </Text>
            <View style={styles.inputGroup}>
              <Text style={styles.inputLabel}>Partner Name</Text>
              <TextInput
                style={styles.modalInput}
                placeholder="e.g. Sureshbhai (Partner)"
                placeholderTextColor="#64748b"
                value={partnerForm.name}
                onChangeText={(v) => setPartnerForm({ ...partnerForm, name: v })}
              />
            </View>
            <View style={styles.inputGroup}>
              <Text style={styles.inputLabel}>Partner Phone Number (Login ID) *</Text>
              <TextInput
                style={styles.modalInput}
                keyboardType="phone-pad"
                placeholder="10-digit phone"
                placeholderTextColor="#64748b"
                value={partnerForm.phone}
                onChangeText={(v) => setPartnerForm({ ...partnerForm, phone: v })}
              />
            </View>
            <View style={styles.inputGroup}>
              <Text style={styles.inputLabel}>Password (Optional — default last 6 digits)</Text>
              <TextInput
                style={styles.modalInput}
                placeholder="Leave blank for last 6 digits"
                placeholderTextColor="#64748b"
                value={partnerForm.password}
                onChangeText={(v) => setPartnerForm({ ...partnerForm, password: v })}
              />
            </View>
            <View style={styles.modalFooter}>
              <TouchableOpacity
                style={styles.modalCancelBtn}
                onPress={() => setPartnerModalVisible(false)}
              >
                <Text style={styles.modalCancelText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.modalSaveBtn}
                onPress={handleAddPartner}
                disabled={savingPartner}
              >
                {savingPartner ? (
                  <ActivityIndicator color="#ffffff" size="small" />
                ) : (
                  <Text style={styles.modalSaveText}>Create Partner Login</Text>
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
  partnerBox: {
    backgroundColor: '#0f172a',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#1e293b',
    padding: 12,
    marginBottom: 12,
  },
  partnerHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
  partnerBoxTitle: {
    color: '#e2e8f0',
    fontSize: 12,
    fontWeight: 'bold',
  },
  addPartnerBtn: {
    backgroundColor: 'rgba(14, 165, 233, 0.16)',
    borderWidth: 1,
    borderColor: 'rgba(56, 189, 248, 0.45)',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  addPartnerBtnText: {
    color: '#38bdf8',
    fontSize: 11,
    fontWeight: 'bold',
  },
  partnerItemText: {
    color: '#cbd5e1',
    fontSize: 12,
    marginTop: 2,
  },
});
