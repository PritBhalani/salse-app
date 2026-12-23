import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import {
  View,
  Text,
  ScrollView,
  FlatList,
  TouchableOpacity,
  TextInput,
  Image,
  StyleSheet,
  ActivityIndicator,
  Alert,
  RefreshControl,
  Platform,
  Modal,
  Linking,
} from 'react-native';
import { io } from 'socket.io-client';
import * as Notifications from 'expo-notifications';
import { BASE_URL, mobileAPI } from '../config/api';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AutoHideScrollbar, useAutoHideScrollbar } from '../components/AutoHideScrollbar';
import { useCatalogImagePrefetch } from '../utils/imagePrefetcher';
import {
  getLocalCatalog,
  getLocalShopProfile,
  getUserSession,
  saveLocalCatalog,
  saveLocalShopProfile,
} from '../utils/offlineSync';
import {
  getSavedLanguage,
  getLocalizedProductName,
  LANGUAGES,
  saveLanguage,
  SHOP_STRINGS,
} from '../utils/shopTranslations';
import { getMergedFilterOptions, matchesNormalizedField } from '../utils/catalogFilter';
import { ImageZoomModal } from '../components/ImageZoomModal';
import {
  OrderDetailModal,
  PaymentNotifyModal,
  ProductDetailModal,
  getOrderItemDisplay,
  openWhatsAppMessage,
} from '../components/ShopOwnerModals';

// =========================================================================
// MEMOIZED HIGH-PERFORMANCE 2-COLUMN PRODUCT CATALOG CARD
// =========================================================================
const RetailerProductCard = React.memo(
  ({
    product,
    lang,
    selectedVarIdx,
    onSelectVariant,
    qtyInCart,
    onUpdateCart,
    onSetDirectQuantity,
    onZoomPhoto,
    onOpenDetail,
  }) => {
    const displayName = getLocalizedProductName(product, lang);
    const hasVars = Boolean(product.hasVariants && product.variants?.length > 0);
    const currentVarIdx = selectedVarIdx ?? 0;
    const activeVar = hasVars ? product.variants[currentVarIdx] || product.variants[0] : null;

    const activePrice = activeVar ? activeVar.basePrice : product.basePrice || 0;
    const activeBoxQty = activeVar ? activeVar.boxQuantity : product.boxQuantity || 1;

    const inputRef = useRef(null);

    return (
      <View style={styles.gridCard}>
        <View>
          {/* Square Photo Container with Tap to Zoom & Brand Tag */}
          <TouchableOpacity
            style={styles.gridImageContainer}
            activeOpacity={product.imageUrl ? 0.75 : 1}
            onPress={() => {
              if (product.imageUrl) {
                onZoomPhoto({
                  url: product.imageUrl,
                  name: displayName,
                  brand: product.brand,
                  price: activePrice || product.basePrice,
                });
              }
            }}
          >
            {product.imageUrl ? (
              <Image
                source={{ uri: product.imageUrl, cache: 'force-cache' }}
                style={styles.gridImage}
                resizeMode="cover"
                fadeDuration={0}
                progressiveRenderingEnabled
              />
            ) : (
              <View style={styles.imagePlaceholder}>
                <Text style={styles.placeholderEmoji}>📦</Text>
              </View>
            )}
            {product.brand ? (
              <View style={styles.gridBrandBadge}>
                <Text style={styles.gridBrandBadgeText} numberOfLines={1}>
                  {product.brand}
                </Text>
              </View>
            ) : null}
          </TouchableOpacity>

          {/* Title & Category (tap to open details) */}
          <TouchableOpacity activeOpacity={0.7} onPress={() => onOpenDetail(product)}>
            <Text style={styles.gridProdName} numberOfLines={2}>
              {displayName}
            </Text>
            <Text style={styles.gridProdCategory} numberOfLines={1}>
              {product.category || 'Hardware'} • Details →
            </Text>
          </TouchableOpacity>

          {/* Size Variant Chips */}
          {hasVars && (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              style={styles.gridVariantScroll}
              contentContainerStyle={{ paddingRight: 4 }}
            >
              {product.variants.map((v, vIdx) => {
                const isSelected = currentVarIdx === vIdx;
                return (
                  <TouchableOpacity
                    key={v.size || vIdx}
                    style={[styles.gridVarChip, isSelected && styles.gridVarChipActive]}
                    onPress={() => onSelectVariant(product._id, vIdx)}
                    activeOpacity={0.7}
                  >
                    <Text style={[styles.gridVarChipText, isSelected && styles.gridVarChipTextActive]}>
                      {v.size}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          )}

          {/* Master Box Info & Price */}
          <View style={styles.gridBoxTag}>
            <Text style={styles.gridBoxTagText} numberOfLines={1}>
              📦 Box: {activeBoxQty} pcs • ₹{((activePrice || 0) * activeBoxQty).toLocaleString()}
            </Text>
          </View>
          <View style={styles.gridPriceRow}>
            <Text style={styles.gridPrice}>₹{activePrice?.toLocaleString()}</Text>
            <Text style={styles.gridPriceUnit}> / {product.uom || 'pc'}</Text>
          </View>
        </View>

        {/* Stepper / Controls */}
        <View style={styles.gridActionContainer}>
          <TouchableOpacity
            style={styles.gridBoxBtn}
            onPress={() => onUpdateCart(product, activeVar, 1, activeBoxQty)}
            activeOpacity={0.75}
          >
            <Text style={styles.gridBoxBtnText}>+1 Box ({activeBoxQty} pcs)</Text>
          </TouchableOpacity>

          <View style={styles.gridStepper}>
            <TouchableOpacity
              style={styles.gridStepperBtn}
              onPress={() => onUpdateCart(product, activeVar, -1, 1)}
              activeOpacity={0.7}
              hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
            >
              <Text style={styles.gridStepperBtnText}>-</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.gridStepperInputContainer}
              onPress={() => inputRef.current && inputRef.current.focus()}
              activeOpacity={0.7}
            >
              <TextInput
                ref={inputRef}
                style={styles.gridStepperInput}
                keyboardType="number-pad"
                value={qtyInCart > 0 ? String(qtyInCart) : ''}
                placeholder="0"
                placeholderTextColor="#64748b"
                onChangeText={(text) => {
                  const clean = text.replace(/[^0-9]/g, '');
                  const val = clean === '' ? 0 : parseInt(clean, 10);
                  onSetDirectQuantity(product, activeVar, Math.min(99999, val));
                }}
                selectTextOnFocus
                maxLength={5}
              />
              <Text style={styles.gridStepperUnitText}>pcs</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.gridStepperBtn}
              onPress={() => onUpdateCart(product, activeVar, 1, 1)}
              activeOpacity={0.7}
              hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
            >
              <Text style={styles.gridStepperBtnText}>+</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    );
  }
);

// Set to true whenever you want to show credit limit & warnings to shop owners again
const SHOW_CREDIT_LIMIT = false;

export const ShopOwnerHomeScreen = ({ user, onLogout }) => {
  const insets = useSafeAreaInsets();
  const scrollbar = useAutoHideScrollbar();
  const [shop, setShop] = useState(() =>
    user?.shopId && typeof user.shopId === 'object' ? user.shopId : null
  );
  const [orders, setOrders] = useState([]);
  const [payments, setPayments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('CATALOG'); // 'CATALOG', 'ORDERS', 'LEDGER'

  useEffect(() => {
    scrollbar.reset();
  }, [activeTab]);
  const [catalog, setCatalog] = useState([]);
  const [catalogSearch, setCatalogSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('ALL');
  const [newArrivalsOnly, setNewArrivalsOnly] = useState(false);
  const [cart, setCart] = useState({});
  const [selectedVariants, setSelectedVariants] = useState({});
  const [submittingOrder, setSubmittingOrder] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [fetchError, setFetchError] = useState(null);
  const [zoomPhoto, setZoomPhoto] = useState(null);
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [isNotifModalOpen, setIsNotifModalOpen] = useState(false);
  const [liveBanner, setLiveBanner] = useState(null);

  // New Shop Owner feature states
  const [lang, setLang] = useState('en');
  const [checkoutNotes, setCheckoutNotes] = useState('');
  const [detailProduct, setDetailProduct] = useState(null);
  const [selectedOrder, setSelectedOrder] = useState(null);
  const [isPaymentModalOpen, setIsPaymentModalOpen] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [savingPassword, setSavingPassword] = useState(false);
  const [showPasswordForm, setShowPasswordForm] = useState(false);

  const t = SHOP_STRINGS[lang] || SHOP_STRINGS.en;

  const handleChangeLang = useCallback((code) => {
    setLang(code);
    saveLanguage(code);
    // If cached catalog doesn't have translated names yet, silently refresh from server
    if (code === 'gu' || code === 'hi') {
      const hasAny = catalog.some((p) =>
        code === 'gu' ? Boolean(p?.nameGu?.trim()) : Boolean(p?.nameHi?.trim())
      );
      if (!hasAny) {
        mobileAPI
          .get('/products')
          .then((r) => {
            if (r.data?.success) {
              const list = r.data.products || [];
              setCatalog(list);
              saveLocalCatalog(list);
            }
          })
          .catch(() => {});
      }
    }
  }, [catalog]);

  const handleChangePassword = async () => {
    if (!currentPassword || !newPassword) {
      Alert.alert('Required', 'Please enter your current and new password.');
      return;
    }
    if (newPassword.length < 6) {
      Alert.alert('Weak Password', 'New password must be at least 6 characters.');
      return;
    }
    setSavingPassword(true);
    try {
      const res = await mobileAPI.patch('/auth/change-password', {
        currentPassword,
        newPassword,
      });
      if (res.data?.success) {
        Alert.alert('Password Updated', 'Your login password has been changed successfully.');
        setCurrentPassword('');
        setNewPassword('');
        setShowPasswordForm(false);
      }
    } catch (err) {
      Alert.alert('Failed', err.response?.data?.message || 'Could not update password');
    } finally {
      setSavingPassword(false);
    }
  };

  const fetchNotifications = useCallback(async () => {
    try {
      const res = await mobileAPI.get('/notifications?limit=40');
      if (res.data?.success) {
        setNotifications(res.data.notifications || []);
        setUnreadCount(res.data.unreadCount || 0);
      }
    } catch (err) {
      console.warn('Could not fetch notifications:', err.message);
    }
  }, []);

  const fetchData = async () => {
    setLoading(true);
    setFetchError(null);

    // 1. Fetch Products Catalog & update offline cache
    try {
      const productsRes = await mobileAPI.get('/products');
      if (productsRes.data?.success) {
        const list = productsRes.data.products || [];
        setCatalog(list);
        saveLocalCatalog(list);
      }
    } catch (err) {
      console.warn('Could not fetch catalog products:', err.message);
      setFetchError(err.message || 'Connecting to backend...');
    }

    // 2. Fetch Orders
    try {
      const ordersRes = await mobileAPI.get('/orders');
      if (ordersRes.data?.success) {
        setOrders(ordersRes.data.orders || []);
      }
    } catch (err) {
      console.warn('Could not fetch orders:', err.message);
    }

    // 3. Fetch Payments
    try {
      const paymentsRes = await mobileAPI.get('/payments');
      if (paymentsRes.data?.success) {
        setPayments(paymentsRes.data.payments || []);
      }
    } catch (err) {
      console.warn('Could not fetch payments:', err.message);
    }

    // 4. Fetch Shop Details if shopId exists
    if (user?.shopId) {
      try {
        const shopId = typeof user.shopId === 'object' ? user.shopId._id : user.shopId;
        const sRes = await mobileAPI.get(`/shops/${shopId}`);
        if (sRes.data?.success) {
          setShop(sRes.data.shop);
          saveLocalShopProfile(sRes.data.shop);
        }
      } catch (err) {
        console.warn('Could not fetch shop profile:', err.message);
      }
    }

    setLoading(false);
  };

  const onRefresh = async () => {
    setRefreshing(true);
    await Promise.all([fetchData(), fetchNotifications()]);
    setRefreshing(false);
  };

  useEffect(() => {
    getSavedLanguage().then(setLang);
    if (user?.shopId) {
      const expectedId = typeof user.shopId === 'object' ? user.shopId._id : user.shopId;
      getLocalShopProfile(expectedId).then((cachedShop) => {
        if (cachedShop) {
          setShop((prev) => prev || cachedShop);
        }
      });
    }
    getLocalCatalog().then((cached) => {
      if (Array.isArray(cached) && cached.length > 0) {
        setCatalog((prev) => (prev.length === 0 ? cached : prev));
      }
    });
    fetchData();
    fetchNotifications();
  }, []);

  // Real-time Socket.io + Expo push notification listeners
  useEffect(() => {
    let activeSocket = null;
    let isMounted = true;
    let bannerTimer = null;

    const showBanner = (notif) => {
      if (!isMounted) return;
      setLiveBanner(notif);
      if (bannerTimer) clearTimeout(bannerTimer);
      bannerTimer = setTimeout(() => {
        if (isMounted) setLiveBanner(null);
      }, 6000);
    };

    (async () => {
      try {
        const session = await getUserSession();
        if (!session?.token || !isMounted) return;

        const socketUrl = BASE_URL.replace(/\/api\/?$/, '');
        activeSocket = io(socketUrl, {
          transports: ['websocket', 'polling'],
          auth: { token: session.token },
        });

        activeSocket.on('connect', () => {
          activeSocket.emit('join:shop_owners');
        });

        activeSocket.on('catalog:reordered', () => {
          if (!isMounted) return;
          mobileAPI.get('/products').then((r) => {
            if (isMounted && r.data?.success) {
              const list = r.data.products || [];
              setCatalog(list);
              saveLocalCatalog(list);
            }
          }).catch(() => {});
        });

        activeSocket.on('notification:new', (notif) => {
          if (!isMounted || !notif) return;
          setNotifications((prev) => {
            if (prev.some((n) => n._id === notif._id)) return prev;
            return [{ ...notif, isRead: false }, ...prev];
          });
          setUnreadCount((c) => c + 1);
          showBanner(notif);
          if (notif.type === 'NEW_PRODUCT') {
            mobileAPI.get('/products').then((r) => {
              if (isMounted && r.data?.success) setCatalog(r.data.products || []);
            }).catch(() => {});
          }
        });
      } catch (err) {
        console.warn('Shop owner socket setup skipped:', err.message);
      }
    })();

    let recvSub = null;
    let respSub = null;
    if (Platform.OS !== 'web') {
      recvSub = Notifications.addNotificationReceivedListener((event) => {
        const data = event?.request?.content?.data || {};
        fetchNotifications();
        if (data.type === 'NEW_PRODUCT') {
          mobileAPI.get('/products').then((r) => {
            if (isMounted && r.data?.success) setCatalog(r.data.products || []);
          }).catch(() => {});
        }
      });

      respSub = Notifications.addNotificationResponseReceivedListener((response) => {
        const data = response?.notification?.request?.content?.data || {};
        fetchNotifications();
        if (data.type === 'NEW_PRODUCT' && data.productName) {
          setActiveTab('CATALOG');
          setCatalogSearch(String(data.productName));
        } else {
          setIsNotifModalOpen(true);
        }
      });
    }

    return () => {
      isMounted = false;
      if (bannerTimer) clearTimeout(bannerTimer);
      if (activeSocket) activeSocket.close();
      if (recvSub) recvSub.remove();
      if (respSub) respSub.remove();
    };
  }, [fetchNotifications]);

  const handleMarkNotificationRead = async (notif) => {
    try {
      if (!notif.isRead) {
        setNotifications((prev) =>
          prev.map((n) => (n._id === notif._id ? { ...n, isRead: true } : n))
        );
        setUnreadCount((c) => Math.max(0, c - 1));
        await mobileAPI.patch(`/notifications/${notif._id}/read`);
      }

      if (notif.type === 'NEW_PRODUCT') {
        const prodName = notif.data?.productName || notif.productId?.name || '';
        setIsNotifModalOpen(false);
        setActiveTab('CATALOG');
        if (prodName) setCatalogSearch(prodName);
      }
    } catch (err) {
      console.warn('Mark notification read error:', err.message);
    }
  };

  const handleMarkAllRead = async () => {
    try {
      setNotifications([]);
      setUnreadCount(0);
      await mobileAPI.patch('/notifications/read-all?clear=true');
    } catch (err) {
      console.warn('Mark all read error:', err.message);
      fetchNotifications();
    }
  };

  const handleDismissNotification = async (notif) => {
    try {
      setNotifications((prev) => prev.filter((n) => n._id !== notif._id));
      if (!notif.isRead) {
        setUnreadCount((c) => Math.max(0, c - 1));
      }
      await mobileAPI.delete(`/notifications/${notif._id}`);
    } catch (err) {
      console.warn('Dismiss notification error:', err.message);
      fetchNotifications();
    }
  };

  const totalDue = (shop?.gstBalance || 0) + (shop?.nonGstBalance || 0);
  const creditLimit = Number(shop?.creditLimit || 0);
  const availableCredit = Math.max(0, creditLimit - totalDue);
  const creditUsagePercent = Math.min(100, Math.round((totalDue / creditLimit) * 100));

  const categories = useMemo(
    () => getMergedFilterOptions(catalog, 'category'),
    [catalog]
  );

  const catalogById = useMemo(() => {
    const map = {};
    catalog.forEach((p) => {
      if (p?._id) map[p._id] = p;
    });
    return map;
  }, [catalog]);

  // Frequently ordered items derived from shop's order history
  const frequentProducts = useMemo(() => {
    if (!orders.length || !catalog.length) return [];
    const freqMap = {};
    orders.forEach((o) => {
      (o.items || []).forEach((it) => {
        const pid = it.product?._id || it.product;
        if (pid) freqMap[pid] = (freqMap[pid] || 0) + (it.quantity || 1);
      });
    });
    return Object.entries(freqMap)
      .sort((a, b) => b[1] - a[1])
      .map(([pid]) => catalogById[pid])
      .filter(Boolean)
      .slice(0, 8);
  }, [orders, catalog, catalogById]);

  const handleSelectVariant = useCallback((prodId, vIdx) => {
    setSelectedVariants((prev) => ({ ...prev, [prodId]: vIdx }));
  }, []);

  const handleUpdateCart = useCallback((p, variant, delta, boxMultiplier = 1) => {
    const varName = variant ? variant.size : '';
    const itemKey = varName ? `${p._id}___${varName}` : p._id;
    const itemPrice = variant ? variant.basePrice : p.basePrice || 0;
    const itemBoxQty = variant ? variant.boxQuantity : p.boxQuantity || 1;
    const itemSku = variant ? variant.sku : p.sku || '';

    setCart((prev) => {
      const current = prev[itemKey]?.quantity || 0;
      const next = Math.max(0, current + delta * boxMultiplier);
      if (next === 0) {
        if (!prev[itemKey]) return prev;
        const copy = { ...prev };
        delete copy[itemKey];
        return copy;
      }
      return {
        ...prev,
        [itemKey]: {
          productId: p._id,
          productName: p.name,
          variantName: varName,
          sku: itemSku,
          price: itemPrice,
          boxQuantity: itemBoxQty,
          gstPercentage: p.gstPercentage ?? 18,
          uom: p.uom || 'pc',
          quantity: next,
        },
      };
    });
  }, []);

  const handleSetDirectQuantity = useCallback((p, variant, exactQty) => {
    const varName = variant ? variant.size : '';
    const itemKey = varName ? `${p._id}___${varName}` : p._id;
    const itemPrice = variant ? variant.basePrice : p.basePrice || 0;
    const itemBoxQty = variant ? variant.boxQuantity : p.boxQuantity || 1;
    const itemSku = variant ? variant.sku : p.sku || '';

    setCart((prev) => {
      const next = Math.max(0, exactQty);
      if (next === 0) {
        if (!prev[itemKey]) return prev;
        const copy = { ...prev };
        delete copy[itemKey];
        return copy;
      }
      return {
        ...prev,
        [itemKey]: {
          productId: p._id,
          productName: p.name,
          variantName: varName,
          sku: itemSku,
          price: itemPrice,
          boxQuantity: itemBoxQty,
          gstPercentage: p.gstPercentage ?? 18,
          uom: p.uom || 'pc',
          quantity: next,
        },
      };
    });
  }, []);

  const handleCartItemQty = useCallback((itemKey, nextQty) => {
    setCart((prev) => {
      if (!prev[itemKey]) return prev;
      if (nextQty <= 0) {
        const copy = { ...prev };
        delete copy[itemKey];
        return copy;
      }
      return {
        ...prev,
        [itemKey]: { ...prev[itemKey], quantity: Math.min(99999, nextQty) },
      };
    });
  }, []);

  const handleReorder = useCallback(
    (order) => {
      const catalogMap = {};
      catalog.forEach((p) => { catalogMap[p._id] = p; });
      const nextCart = {};
      (order.items || []).forEach((it) => {
        const pid = it.product?._id || it.product;
        const prod = catalogMap[pid];
        if (!pid) return;
        const varName = it.variantName || '';
        const matchedVar =
          varName && prod?.variants?.length
            ? prod.variants.find((v) => v.size === varName)
            : null;
        const key = varName ? `${pid}___${varName}` : pid;
        nextCart[key] = {
          productId: pid,
          productName: prod?.name || it.name,
          variantName: varName,
          sku: matchedVar?.sku || it.sku || prod?.sku || '',
          price: matchedVar ? matchedVar.basePrice : prod ? prod.basePrice : it.price,
          boxQuantity: matchedVar?.boxQuantity || prod?.boxQuantity || 1,
          gstPercentage: prod?.gstPercentage ?? 18,
          uom: prod?.uom || 'pc',
          quantity: it.quantity || 1,
        };
      });

      if (Object.keys(nextCart).length === 0) {
        Alert.alert('Unavailable', 'Products from this order are no longer in the active catalog.');
        return;
      }
      setCart(nextCart);
      setSelectedOrder(null);
      setActiveTab('CART');
    },
    [catalog]
  );

  let cartSubtotal = 0;
  let cartTotalPcs = 0;
  Object.values(cart).forEach((item) => {
    cartSubtotal += (item.price || 0) * (item.quantity || 0);
    cartTotalPcs += item.quantity || 0;
  });
  const cartSkuCount = Object.keys(cart).length;
  // All catalog product prices already include GST — no extra 18% added
  const cartGrandTotal = cartSubtotal;
  const exceedsCredit = creditLimit > 0 && totalDue + cartGrandTotal > creditLimit;

  const handleDirectOrder = async () => {
    if (cartSkuCount === 0) {
      Alert.alert('Cart Empty', 'Please add items to your cart.');
      return;
    }

    const items = Object.values(cart).map((item) => ({
      productId: item.productId,
      variantName: item.variantName || '',
      sku: item.sku || '',
      quantity: item.quantity,
      boxCount: Math.ceil(item.quantity / (item.boxQuantity || 1)),
    }));

    setSubmittingOrder(true);
    try {
      const res = await mobileAPI.post('/orders', {
        shopId: shop?._id || user?.shopId,
        billType: 'GST',
        orderChannel: 'DIRECT_REORDER',
        items,
        dispatchNotes: checkoutNotes.trim() || 'Direct Order from Shop Owner Mobile App',
      });

      if (res.data.success) {
        Alert.alert(
          'Order Placed! 🚀',
          `Order ${res.data.order?.orderNumber} placed for ₹${(res.data.order?.totalAmount || cartGrandTotal).toLocaleString()}. Morbi warehouse notified!`,
          [
            {
              text: 'OK',
              onPress: () => {
                setCart({});
                setCheckoutNotes('');
                fetchData();
                setActiveTab('ORDERS');
              },
            },
          ]
        );
      }
    } catch (err) {
      Alert.alert('Order Failed', err.response?.data?.message || 'Server error');
    } finally {
      setSubmittingOrder(false);
    }
  };

  const filteredCatalog = useMemo(() => {
    const q = catalogSearch.toLowerCase().trim();
    const twoWeeksAgo = Date.now() - 14 * 24 * 60 * 60 * 1000;
    const list = catalog.filter((p) => {
      const matchesSearch =
        !q ||
        p.name?.toLowerCase().includes(q) ||
        p.nameGu?.toLowerCase().includes(q) ||
        p.nameHi?.toLowerCase().includes(q) ||
        p.brand?.toLowerCase().includes(q) ||
        p.category?.toLowerCase().includes(q) ||
        p.sku?.toLowerCase().includes(q);
      const matchesCat = matchesNormalizedField(p.category, selectedCategory);
      const matchesNew =
        !newArrivalsOnly ||
        (p.createdAt && new Date(p.createdAt).getTime() >= twoWeeksAgo);
      return matchesSearch && matchesCat && matchesNew;
    });
    if (newArrivalsOnly && list.length === 0 && !q && selectedCategory === 'ALL') {
      // Fallback: show latest 20 products if none created within 14 days
      return [...catalog]
        .sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0))
        .slice(0, 20);
    }
    return list;
  }, [catalog, catalogSearch, selectedCategory, newArrivalsOnly]);

  const { viewabilityConfig, onViewableItemsChanged } = useCatalogImagePrefetch(filteredCatalog);

  const renderCatalogItem = useCallback(
    ({ item }) => {
      const hasVars = Boolean(item.hasVariants && item.variants?.length > 0);
      const currentVarIdx = selectedVariants[item._id] ?? 0;
      const activeVar = hasVars ? item.variants[currentVarIdx] || item.variants[0] : null;
      const itemKey = activeVar ? `${item._id}___${activeVar.size}` : item._id;
      const qtyInCart = cart[itemKey]?.quantity || 0;

      return (
        <RetailerProductCard
          product={item}
          lang={lang}
          selectedVarIdx={currentVarIdx}
          onSelectVariant={handleSelectVariant}
          qtyInCart={qtyInCart}
          onUpdateCart={handleUpdateCart}
          onSetDirectQuantity={handleSetDirectQuantity}
          onZoomPhoto={setZoomPhoto}
          onOpenDetail={setDetailProduct}
        />
      );
    },
    [lang, selectedVariants, cart, handleSelectVariant, handleUpdateCart, handleSetDirectQuantity]
  );

  return (
    <View style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <View style={styles.logoBadgeContainer}>
          <Image
            source={require('../../assets/logo.png')}
            style={styles.headerLogo}
            resizeMode="contain"
          />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.shopName} numberOfLines={1}>
            🏪 {shop?.shopName || user?.shopId?.shopName || user?.shopName || user?.name || 'Shivam Marketing'}
          </Text>
          <Text style={styles.ownerSubtitle}>
            Owner: {user?.name || 'Retailer'} • Verified B2B Account
          </Text>
        </View>
        <TouchableOpacity
          style={styles.bellBtn}
          onPress={() => setActiveTab('ACCOUNT')}
          activeOpacity={0.7}
        >
          <Text style={styles.bellIcon}>⚙️</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={styles.bellBtn}
          onPress={() => {
            setIsNotifModalOpen(true);
            fetchNotifications();
          }}
          activeOpacity={0.7}
        >
          <Text style={styles.bellIcon}>🔔</Text>
          {unreadCount > 0 && (
            <View style={styles.bellBadge}>
              <Text style={styles.bellBadgeText}>
                {unreadCount > 9 ? '9+' : unreadCount}
              </Text>
            </View>
          )}
        </TouchableOpacity>
        <TouchableOpacity style={styles.logoutBtn} onPress={onLogout} activeOpacity={0.7}>
          <Text style={styles.logoutText}>Log Out</Text>
        </TouchableOpacity>
      </View>

      {liveBanner && (
        <TouchableOpacity
          style={styles.liveNotifBanner}
          activeOpacity={0.85}
          onPress={() => {
            handleMarkNotificationRead(liveBanner);
            setLiveBanner(null);
            if (liveBanner.type !== 'NEW_PRODUCT') {
              setIsNotifModalOpen(true);
            }
          }}
        >
          <Text style={styles.liveNotifTitle} numberOfLines={1}>
            🔔 {liveBanner.title}
          </Text>
          <Text style={styles.liveNotifBody} numberOfLines={2}>
            {liveBanner.body}
          </Text>
        </TouchableOpacity>
      )}

      {/* Scrollable Content Region with Auto-Hiding Scrollbar */}
      <View style={{ flex: 1 }}>
      {/* ========================================================================= */}
      {/* TAB 1: WHOLESALE CATALOG (VIRTUALIZED FLATLIST 60FPS) */}
      {/* ========================================================================= */}
      {activeTab === 'CATALOG' && (
        <FlatList
          data={filteredCatalog}
          extraData={{ lang, cart, selectedVariants }}
          renderItem={renderCatalogItem}
          keyExtractor={(item) => item._id}
          numColumns={2}
          columnWrapperStyle={styles.catalogColumnWrapper}
          contentContainerStyle={styles.catalogListContent}
          initialNumToRender={10}
          maxToRenderPerBatch={10}
          updateCellsBatchingPeriod={40}
          windowSize={9}
          removeClippedSubviews={Platform.OS === 'android'}
          viewabilityConfig={viewabilityConfig}
          onViewableItemsChanged={onViewableItemsChanged}
          {...scrollbar.scrollHandlers}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={onRefresh}
              colors={['#0284c7']}
              tintColor="#38bdf8"
            />
          }
          ListHeaderComponent={
            <View style={{ marginBottom: 10 }}>
              <View style={styles.tabBanner}>
                <Text style={styles.tabBannerTitle}>🛍️ {t.catalogTitle}</Text>
                {t.catalogSub ? (
                  <Text style={styles.tabBannerSubtitle}>{t.catalogSub}</Text>
                ) : null}
              </View>

              {/* Search Catalog */}
              <View style={styles.searchBarWrapper}>
                <View style={styles.searchIconBadge}>
                  <Text style={styles.searchIconGlyph}>🔍</Text>
                </View>
                <TextInput
                  style={styles.searchInputField}
                  placeholder={t.searchPlaceholder}
                  placeholderTextColor="#64748b"
                  value={catalogSearch}
                  onChangeText={setCatalogSearch}
                  returnKeyType="search"
                  autoCapitalize="none"
                  autoCorrect={false}
                />
                {catalogSearch?.length > 0 && (
                  <TouchableOpacity
                    style={styles.searchClearBtn}
                    onPress={() => setCatalogSearch('')}
                    hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                  >
                    <Text style={styles.searchClearGlyph}>✕</Text>
                  </TouchableOpacity>
                )}
              </View>

              {/* Category Pills Bar + New Arrivals */}
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.categoryScroll}>
                <TouchableOpacity
                  style={[styles.categoryChip, newArrivalsOnly && styles.categoryChipNewActive]}
                  onPress={() => setNewArrivalsOnly((v) => !v)}
                >
                  <Text style={[styles.categoryChipText, newArrivalsOnly && styles.categoryChipTextActive]}>
                    🆕 {t.newArrivals}
                  </Text>
                </TouchableOpacity>
                {categories.map((cat) => (
                  <TouchableOpacity
                    key={cat}
                    style={[
                      styles.categoryChip,
                      selectedCategory === cat && styles.categoryChipActive,
                    ]}
                    onPress={() => setSelectedCategory(cat)}
                  >
                    <Text
                      style={[
                        styles.categoryChipText,
                        selectedCategory === cat && styles.categoryChipTextActive,
                      ]}
                    >
                      {cat === 'ALL' ? `🌟 ${t.allItems}` : cat}
                    </Text>
                  </TouchableOpacity>
                ))}
              </ScrollView>

              {/* Frequently Ordered Strip */}
              {frequentProducts.length > 0 && !catalogSearch && selectedCategory === 'ALL' && !newArrivalsOnly && (
                <View style={{ marginTop: 10 }}>
                  <Text style={styles.frequentStripTitle}>⭐ {t.regularItems}</Text>
                  <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                    {frequentProducts.map((fp) => {
                      const fpVar = fp.hasVariants && fp.variants?.length ? fp.variants[0] : null;
                      const fpPrice = fpVar ? fpVar.basePrice : fp.basePrice || 0;
                      const fpBox = fpVar ? fpVar.boxQuantity : fp.boxQuantity || 1;
                      return (
                        <View key={fp._id} style={styles.frequentCard}>
                          <TouchableOpacity onPress={() => setDetailProduct(fp)} activeOpacity={0.75}>
                            <Text style={styles.frequentName} numberOfLines={1}>
                              {getLocalizedProductName(fp, lang)}
                            </Text>
                            <Text style={styles.frequentMeta}>₹{fpPrice} • Box {fpBox}</Text>
                          </TouchableOpacity>
                          <TouchableOpacity
                            style={styles.frequentAddBtn}
                            onPress={() => handleUpdateCart(fp, fpVar, 1, fpBox)}
                          >
                            <Text style={styles.frequentAddText}>+1 Box</Text>
                          </TouchableOpacity>
                        </View>
                      );
                    })}
                  </ScrollView>
                </View>
              )}
            </View>
          }
          ListEmptyComponent={
            <View style={styles.emptyContainer}>
              <Text style={styles.emptyEmoji}>📦</Text>
              <Text style={styles.emptyText}>
                {fetchError ? `${fetchError}\nSwipe down to retry.` : 'No matching products found.'}
              </Text>
            </View>
          }
        />
      )}

      {/* ========================================================================= */}
      {/* TAB 2: WHOLESALE CART & CHECKOUT */}
      {/* ========================================================================= */}
      {activeTab === 'CART' && (
        <ScrollView contentContainerStyle={styles.scrollContent} {...scrollbar.scrollHandlers}>
          <View style={styles.cartHeaderRow}>
            <View>
              <Text style={styles.sectionHeader}>{t.cartSummary || 'Order Cart & Checkout'}</Text>
              <Text style={styles.cartSubMeta}>
                {cartSkuCount} Products • {cartTotalPcs} Total Pcs
              </Text>
            </View>
            {cartSkuCount > 0 && (
              <TouchableOpacity
                style={styles.cartClearBtn}
                onPress={() =>
                  Alert.alert('Clear Cart?', 'Remove all items from your wholesale cart?', [
                    { text: 'Cancel', style: 'cancel' },
                    { text: 'Clear', style: 'destructive', onPress: () => setCart({}) },
                  ])
                }
              >
                <Text style={styles.cartClearText}>Clear All</Text>
              </TouchableOpacity>
            )}
          </View>

          {cartSkuCount === 0 ? (
            <View style={styles.emptyCard}>
              <Text style={styles.emptyCardIcon}>🛒</Text>
              <Text style={styles.emptyCardTitle}>{t.emptyCartTitle || 'Your Cart is Empty'}</Text>
              <Text style={styles.emptyCardSub}>
                {t.emptyCartSub || 'Browse the Catalog tab and add products to build your wholesale order.'}
              </Text>
              <TouchableOpacity
                style={styles.emptyCardBtn}
                onPress={() => setActiveTab('CATALOG')}
              >
                <Text style={styles.emptyCardBtnText}>{t.browseCatalog || 'Browse Catalog'}</Text>
              </TouchableOpacity>
            </View>
          ) : (
            <>
              {Object.entries(cart).map(([itemKey, item]) => {
                const qty = Number(item.quantity || 0);
                const price = Number(item.price || 0);
                const lineTotal = qty * price;
                return (
                  <View key={itemKey} style={styles.cartItemCard}>
                    <View style={{ flex: 1, paddingRight: 10 }}>
                      <Text style={styles.cartItemName} numberOfLines={2}>
                        {catalogById[item.productId]
                          ? getLocalizedProductName(catalogById[item.productId], lang)
                          : item.productName}
                      </Text>
                      {item.variantName ? (
                        <Text style={styles.cartItemVariant}>{item.variantName}</Text>
                      ) : null}
                      <Text style={styles.cartItemRate}>
                        ₹{price.toLocaleString()}/{item.uom || 'pc'} • {item.boxQuantity || 1} pcs/box
                      </Text>
                    </View>

                    <View style={styles.cartItemRight}>
                      <View style={styles.cartQtyBox}>
                        <TouchableOpacity
                          style={styles.cartQtyBtn}
                          onPress={() => handleCartItemQty(itemKey, qty - 1)}
                        >
                          <Text style={styles.cartQtyBtnText}>−</Text>
                        </TouchableOpacity>
                        <Text style={styles.cartQtyValue}>{qty}</Text>
                        <TouchableOpacity
                          style={styles.cartQtyBtn}
                          onPress={() => handleCartItemQty(itemKey, qty + 1)}
                        >
                          <Text style={styles.cartQtyBtnText}>+</Text>
                        </TouchableOpacity>
                      </View>
                      <Text style={styles.cartLineTotal}>₹{lineTotal.toLocaleString()}</Text>
                    </View>
                  </View>
                );
              })}

              {/* GST-Inclusive Billing & Delivery Note */}
              <View style={styles.checkoutSectionCard}>
                <View style={[styles.billOptionBtn, styles.billOptionActive, { marginBottom: 10 }]}>
                  <Text style={[styles.billOptionText, styles.billOptionTextActive]}>
                    🧾 {t.gstBill || 'GST Included in Product Prices'}
                  </Text>
                </View>

                <Text style={styles.checkoutFieldLabel}>
                  {t.deliveryNote || 'Delivery / Urgency Note (Optional)'}
                </Text>
                <TextInput
                  style={styles.noteInput}
                  value={checkoutNotes}
                  onChangeText={setCheckoutNotes}
                  placeholder="Transport name, urgent dispatch date, or remarks..."
                  placeholderTextColor="#64748b"
                  multiline
                />
              </View>

              {SHOW_CREDIT_LIMIT && exceedsCredit && (
                <View style={styles.creditWarnBox}>
                  <Text style={styles.creditWarnText}>
                    ⚠️ {t.creditWarning || 'Order + dues exceeds your credit limit. Warehouse approval may apply.'}
                  </Text>
                </View>
              )}

              {/* Totals Summary & Place Order CTA */}
              <View style={styles.checkoutSummaryCard}>
                <View style={styles.summaryRow}>
                  <Text style={styles.summaryLabel}>Items Subtotal (Incl. GST)</Text>
                  <Text style={styles.summaryValue}>₹{cartSubtotal.toLocaleString()}</Text>
                </View>
                <View style={[styles.summaryRow, styles.summaryGrandRow]}>
                  <Text style={styles.summaryGrandLabel}>Order Total</Text>
                  <Text style={styles.summaryGrandValue}>₹{Math.round(cartGrandTotal).toLocaleString()}</Text>
                </View>

                <TouchableOpacity
                  style={[styles.placeOrderBtn, submittingOrder && { opacity: 0.7 }]}
                  disabled={submittingOrder}
                  onPress={handleDirectOrder}
                >
                  {submittingOrder ? (
                    <ActivityIndicator color="#ffffff" />
                  ) : (
                    <Text style={styles.placeOrderBtnText}>
                      ✓ {t.placeOrder || 'Confirm & Place Order'}
                    </Text>
                  )}
                </TouchableOpacity>
              </View>
            </>
          )}
        </ScrollView>
      )}

      {/* ========================================================================= */}
      {/* TAB 3: ORDER HISTORY */}
      {/* ========================================================================= */}
      {activeTab === 'ORDERS' && (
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
          {...scrollbar.scrollHandlers}
        >
          <Text style={styles.sectionHeader}>{t.ordersHistory} ({orders.length}):</Text>

          {orders.length === 0 ? (
            <Text style={styles.emptyText}>No wholesale orders found.</Text>
          ) : (
            orders.map((o) => {
              const allItems = o.items || [];
              const previewItems = allItems.slice(0, 4);
              const extraCount = Math.max(0, allItems.length - previewItems.length);
              const totalBoxes = allItems.reduce((s, i) => s + (i.boxCount || 1), 0);

              return (
                <TouchableOpacity
                  key={o._id}
                  style={styles.orderCard}
                  activeOpacity={0.85}
                  onPress={() => setSelectedOrder(o)}
                >
                  <View style={styles.orderHeader}>
                    <Text style={styles.orderNum}>{o.orderNumber}</Text>
                    <View style={styles.statusBadge}>
                      <Text style={styles.statusBadgeText}>
                        {t.statusLabels[o.status] || o.status}
                      </Text>
                    </View>
                  </View>
                  <Text style={styles.orderMeta}>
                    Placed on: {new Date(o.createdAt).toLocaleDateString('en-IN')} • Bill: {o.billType}
                  </Text>

                  {/* Product Items Preview (Thumbnail, Name, Quantity, Price) */}
                  <View style={styles.orderItemsPreviewList}>
                    {previewItems.map((it, idx) => {
                      const info = getOrderItemDisplay(it, catalogById);
                      return (
                        <View
                          key={`${o._id}-item-${idx}`}
                          style={[
                            styles.orderPreviewRow,
                            idx > 0 && styles.orderPreviewRowBorder,
                          ]}
                        >
                          <TouchableOpacity
                            activeOpacity={info.imageUrl ? 0.75 : 1}
                            onPress={() => {
                              if (info.imageUrl) {
                                setZoomPhoto({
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
                              <Image
                                source={{ uri: info.imageUrl }}
                                style={styles.orderThumbImg}
                                resizeMode="cover"
                              />
                            ) : (
                              <Text style={styles.orderThumbFallback}>📦</Text>
                            )}
                          </TouchableOpacity>

                          <View style={{ flex: 1, paddingHorizontal: 10 }}>
                            <Text style={styles.orderPreviewName} numberOfLines={1}>
                              {info.name}
                            </Text>
                            <Text style={styles.orderPreviewMeta} numberOfLines={1}>
                              {info.variantName ? `${info.variantName} • ` : ''}
                              Qty: {info.quantity} {info.uom}
                              {info.boxCount > 0 ? ` (${info.boxCount} box)` : ''} • ₹{info.price}
                            </Text>
                          </View>

                          <Text style={styles.orderPreviewSubtotal}>
                            ₹{info.lineTotal.toLocaleString()}
                          </Text>
                        </View>
                      );
                    })}

                    {extraCount > 0 && (
                      <Text style={styles.orderMoreItemsText}>
                        + {extraCount} more product{extraCount > 1 ? 's' : ''} • Tap to view all
                      </Text>
                    )}
                  </View>

                  <View style={styles.orderFooter}>
                    <Text style={styles.orderItems}>
                      {allItems.length} Products ({totalBoxes} Boxes) • {t.viewItems} →
                    </Text>
                    <Text style={styles.orderAmount}>₹{o.totalAmount?.toLocaleString()}</Text>
                  </View>
                </TouchableOpacity>
              );
            })
          )}
        </ScrollView>
      )}

      {/* ========================================================================= */}
      {/* TAB 4: ACCOUNT ALL-IN-ONE HUB (PROFILE, LEDGER, RECEIPTS, SUPPORT, SECURITY) */}
      {/* ========================================================================= */}
      {activeTab === 'ACCOUNT' && (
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
          {...scrollbar.scrollHandlers}
        >
          <Text style={styles.sectionHeader}>{t.profileTitle || 'My Account & All-in-One Hub'}</Text>

          {/* Shop Profile Card */}
          <View style={styles.acctProfileCard}>
            <View style={styles.acctAvatar}>
              <Text style={styles.acctAvatarText}>
                {(shop?.shopName || user?.name || 'S').charAt(0).toUpperCase()}
              </Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.acctShopName}>{shop?.shopName || user?.name || 'Shop Owner'}</Text>
              <Text style={styles.acctOwnerMeta}>
                {shop?.ownerName ? `${shop.ownerName} • ` : ''}{shop?.phone || user?.phone || ''}
              </Text>
              {shop?.city || shop?.address ? (
                <Text style={styles.acctAddress} numberOfLines={2}>
                  📍 {[shop?.address, shop?.city].filter(Boolean).join(', ')}
                </Text>
              ) : null}
              {shop?.gstNumber ? (
                <Text style={styles.acctGstPill}>GSTIN: {shop.gstNumber}</Text>
              ) : null}
            </View>
          </View>

          {/* Language Switcher */}
          <View style={styles.acctCard}>
            <Text style={styles.acctCardTitle}>🌐 {t.languageLabel || 'App Language'}</Text>
            <View style={styles.langRow}>
              {LANGUAGES.map((l) => (
                <TouchableOpacity
                  key={l.code}
                  style={[styles.langBtn, lang === l.code && styles.langBtnActive]}
                  onPress={() => handleChangeLang(l.code)}
                >
                  <Text style={[styles.langBtnText, lang === l.code && styles.langBtnTextActive]}>
                    {l.label}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>

          {/* Credit Limit & Health Gauge Card (hidden while SHOW_CREDIT_LIMIT is false) */}
          {SHOW_CREDIT_LIMIT && (
            <View style={styles.creditCard}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                <Text style={styles.creditTitle}>💳 {t.creditHealth}</Text>
                <Text style={styles.creditLimitTotal}>Limit: ₹{creditLimit.toLocaleString()}</Text>
              </View>

              <View style={styles.progressBarBg}>
                <View style={[styles.progressBarFill, { width: `${creditUsagePercent}%` }]} />
              </View>

              <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 6 }}>
                <Text style={styles.creditMeta}>Used: ₹{totalDue.toLocaleString()} ({creditUsagePercent}%)</Text>
                <Text style={styles.creditAvailable}>Available: ₹{availableCredit.toLocaleString()}</Text>
              </View>
            </View>
          )}

          {/* Unified Account Statement & Outstanding Balance */}
          <View style={styles.duesCard}>
            <View style={styles.duesHeaderRow}>
              <Text style={styles.duesHeaderTitle}>{t.accountStatement}</Text>
              <View style={styles.ledgerBadge}>
                <Text style={styles.ledgerBadgeText}>ACCOUNT LEDGER</Text>
              </View>
            </View>
            <View style={styles.matrixBox}>
              <View style={styles.matrixCol}>
                <Text style={styles.matrixLabel}>{t.totalOutstanding}</Text>
                <Text style={styles.matrixTotal}>₹{totalDue.toLocaleString()}</Text>
              </View>
            </View>

            <View style={styles.ledgerActionRow}>
              <TouchableOpacity
                style={styles.ledgerPayBtn}
                onPress={() => setIsPaymentModalOpen(true)}
              >
                <Text style={styles.ledgerActionText}>💳 {t.payViaUpi}</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.ledgerShareBtn}
                onPress={() => {
                  const msg =
                    `*${shop?.shopName || 'Shop'} — Account Statement*\n` +
                    `*Total Outstanding: ₹${totalDue.toLocaleString()}*`;
                  openWhatsAppMessage(shop?.assignedSalesmen?.[0]?.phone || '', msg);
                }}
              >
                <Text style={styles.ledgerActionText}>📤 {t.shareStatement}</Text>
              </TouchableOpacity>
            </View>
          </View>

          {/* Assigned Salesman / Support Desk */}
          {shop?.assignedSalesmen?.length > 0 && (
            <View style={styles.acctCard}>
              <Text style={styles.acctCardTitle}>📞 {t.supportDesk}</Text>
              {shop.assignedSalesmen.map((s, idx) => (
                <View
                  key={s._id || s.phone || idx}
                  style={[styles.salesmanRow, idx > 0 && { borderTopWidth: 1, borderTopColor: '#1e293b', paddingTop: 10, marginTop: 10 }]}
                >
                  <View style={{ flex: 1 }}>
                    <Text style={styles.salesmanName}>{s.name || 'Sales Executive'}</Text>
                    <Text style={styles.salesmanPhone}>{s.phone}</Text>
                  </View>
                  {s.phone ? (
                    <View style={styles.salesmanActions}>
                      <TouchableOpacity
                        style={styles.callSmallBtn}
                        onPress={() => Linking.openURL(`tel:${s.phone}`)}
                      >
                        <Text style={styles.smallActionText}>📞 {t.call || 'Call'}</Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={styles.waSmallBtn}
                        onPress={() =>
                          openWhatsAppMessage(
                            s.phone,
                            `Hello ${s.name || ''}, messaging from *${shop?.shopName || 'Shop'}*.`
                          )
                        }
                      >
                        <Text style={styles.smallActionText}>💬 {t.whatsapp || 'WhatsApp'}</Text>
                      </TouchableOpacity>
                    </View>
                  ) : null}
                </View>
              ))}
            </View>
          )}

          {/* Payment Receipts */}
          <Text style={styles.sectionHeader}>{t.paymentReceipts} ({payments.length}):</Text>
          {payments.length === 0 ? (
            <Text style={[styles.emptyText, { marginBottom: 14 }]}>No payment receipts logged yet.</Text>
          ) : (
            payments.map((p) => (
              <View key={p._id} style={styles.orderCard}>
                <View style={styles.orderHeader}>
                  <Text style={styles.orderNum}>{p.receiptNumber}</Text>
                  <Text style={styles.paymentMode}>
                    {p.mode} {p.chequeNumber ? `(#${p.chequeNumber})` : ''}
                  </Text>
                </View>
                <Text style={styles.orderMeta}>
                  Collected: {new Date(p.collectedAt).toLocaleDateString('en-IN')}
                </Text>
                <View style={styles.orderFooter}>
                  <Text style={styles.paymentCredited}>Balance Credited</Text>
                  <Text style={styles.paidAmount}>₹{p.amount?.toLocaleString()}</Text>
                </View>
              </View>
            ))
          )}

          {/* Security: Inline Change Password */}
          <View style={styles.acctCard}>
            <TouchableOpacity
              style={styles.acctToggleHeader}
              onPress={() => setShowPasswordForm((prev) => !prev)}
            >
              <Text style={styles.acctCardTitle}>🔑 {t.changePassword || 'Change Password'}</Text>
              <Text style={styles.acctChevron}>{showPasswordForm ? '▲' : '▼'}</Text>
            </TouchableOpacity>

            {showPasswordForm && (
              <View style={{ marginTop: 10 }}>
                <TextInput
                  style={styles.passwordInput}
                  value={currentPassword}
                  onChangeText={setCurrentPassword}
                  placeholder="Current Password"
                  placeholderTextColor="#64748b"
                  secureTextEntry
                />
                <TextInput
                  style={styles.passwordInput}
                  value={newPassword}
                  onChangeText={setNewPassword}
                  placeholder="New Password (min 6 chars)"
                  placeholderTextColor="#64748b"
                  secureTextEntry
                />
                <TouchableOpacity
                  style={[styles.savePwdBtn, savingPassword && { opacity: 0.7 }]}
                  disabled={savingPassword}
                  onPress={handleChangePassword}
                >
                  {savingPassword ? (
                    <ActivityIndicator color="#ffffff" />
                  ) : (
                    <Text style={styles.savePwdText}>Update Password</Text>
                  )}
                </TouchableOpacity>
              </View>
            )}
          </View>

          {/* Logout */}
          <TouchableOpacity style={styles.acctLogoutBtn} onPress={onLogout}>
            <Text style={styles.acctLogoutText}>🚪 Log Out</Text>
          </TouchableOpacity>
        </ScrollView>
      )}
      <AutoHideScrollbar {...scrollbar.scrollbarProps} />
      </View>

      {/* Review Cart Bottom Bar (normal flex flow above Bottom Nav Bar — never overlaps) */}
      {activeTab === 'CATALOG' && cartSkuCount > 0 && (
        <View style={styles.floatingCartBar}>
          <View>
            <Text style={styles.cartBarLabel}>🛒 {cartSkuCount} Products ({cartTotalPcs} pcs)</Text>
            <Text style={styles.cartBarTotal}>₹{cartSubtotal.toLocaleString()}</Text>
          </View>

          <TouchableOpacity
            style={styles.cartBarBtn}
            onPress={() => setActiveTab('CART')}
          >
            <Text style={styles.cartBarBtnText}>{t.reviewCart} &rarr;</Text>
          </TouchableOpacity>
        </View>
      )}

      {/* ========================================================================= */}
      {/* PERSISTENT BOTTOM NAVIGATION BAR (4 TABS: CATALOG, CART, ORDERS, ACCOUNT) */}
      {/* ========================================================================= */}
      <View style={styles.bottomNavBar}>
        <TouchableOpacity
          style={styles.navItem}
          onPress={() => setActiveTab('CATALOG')}
        >
          <Text style={[styles.navIcon, activeTab === 'CATALOG' && styles.navIconActive]}>🛍️</Text>
          <Text style={[styles.navLabel, activeTab === 'CATALOG' && styles.navLabelActive]}>
            {t.tabCatalog}
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.navItem}
          onPress={() => setActiveTab('CART')}
        >
          <View style={styles.navIconWrap}>
            <Text style={[styles.navIcon, activeTab === 'CART' && styles.navIconActive]}>🛒</Text>
            {cartSkuCount > 0 && (
              <View style={styles.navBadge}>
                <Text style={styles.navBadgeText}>{cartSkuCount > 99 ? '99+' : cartSkuCount}</Text>
              </View>
            )}
          </View>
          <Text style={[styles.navLabel, activeTab === 'CART' && styles.navLabelActive]}>
            {t.tabCart || 'Cart'}
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.navItem}
          onPress={() => setActiveTab('ORDERS')}
        >
          <Text style={[styles.navIcon, activeTab === 'ORDERS' && styles.navIconActive]}>📦</Text>
          <Text style={[styles.navLabel, activeTab === 'ORDERS' && styles.navLabelActive]}>
            {t.tabOrders || 'Orders'}
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.navItem}
          onPress={() => setActiveTab('ACCOUNT')}
        >
          <Text style={[styles.navIcon, activeTab === 'ACCOUNT' && styles.navIconActive]}>👤</Text>
          <Text style={[styles.navLabel, activeTab === 'ACCOUNT' && styles.navLabelActive]}>
            {t.tabAccount || 'Account'}
          </Text>
        </TouchableOpacity>
      </View>

      <ImageZoomModal
        visible={!!zoomPhoto}
        photo={zoomPhoto}
        onClose={() => setZoomPhoto(null)}
      />

      <ProductDetailModal
        visible={!!detailProduct}
        product={detailProduct}
        lang={lang}
        selectedVarIdx={detailProduct ? selectedVariants[detailProduct._id] : 0}
        onSelectVariant={handleSelectVariant}
        qtyInCart={(() => {
          if (!detailProduct) return 0;
          const hasVars = Boolean(detailProduct.hasVariants && detailProduct.variants?.length > 0);
          const v = hasVars
            ? detailProduct.variants[selectedVariants[detailProduct._id] ?? 0] || detailProduct.variants[0]
            : null;
          const k = v ? `${detailProduct._id}___${v.size}` : detailProduct._id;
          return cart[k]?.quantity || 0;
        })()}
        onUpdateCart={handleUpdateCart}
        onZoomPhoto={setZoomPhoto}
        onClose={() => setDetailProduct(null)}
      />

      <OrderDetailModal
        visible={!!selectedOrder}
        order={selectedOrder}
        shopName={shop?.shopName}
        catalogById={catalogById}
        t={t}
        onReorder={handleReorder}
        onZoomPhoto={setZoomPhoto}
        onClose={() => setSelectedOrder(null)}
      />

      <PaymentNotifyModal
        visible={isPaymentModalOpen}
        shop={shop}
        totalDue={totalDue}
        onClose={() => setIsPaymentModalOpen(false)}
      />

      {/* Notifications Inbox Modal */}
      <Modal
        visible={isNotifModalOpen}
        animationType="slide"
        transparent
        onRequestClose={() => setIsNotifModalOpen(false)}
      >
        <View style={styles.notifModalOverlay}>
          <View style={[styles.notifModalCard, { paddingBottom: Math.max(16, insets.bottom + 12) }]}>
            <View style={styles.notifModalHeader}>
              <View>
                <Text style={styles.notifModalTitle}>🔔 Updates & Alerts</Text>
                <Text style={styles.notifModalSub}>
                  {unreadCount > 0 ? `${unreadCount} unread notification(s)` : 'All caught up'}
                </Text>
              </View>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                {notifications.length > 0 && (
                  <TouchableOpacity style={styles.markAllBtn} onPress={handleMarkAllRead}>
                    <Text style={styles.markAllText}>
                      {unreadCount > 0 ? 'Mark read & clear' : 'Clear all'}
                    </Text>
                  </TouchableOpacity>
                )}
                <TouchableOpacity
                  style={styles.notifCloseBtn}
                  onPress={() => setIsNotifModalOpen(false)}
                >
                  <Text style={styles.notifCloseText}>✕</Text>
                </TouchableOpacity>
              </View>
            </View>

            <ScrollView style={{ maxHeight: '80%' }} showsVerticalScrollIndicator={false}>
              {notifications.length === 0 ? (
                <View style={{ paddingVertical: 40, alignItems: 'center' }}>
                  <Text style={{ fontSize: 28, marginBottom: 8 }}>🔕</Text>
                  <Text style={{ color: '#94a3b8', fontSize: 13 }}>No announcements yet.</Text>
                </View>
              ) : (
                notifications.map((n) => (
                  <TouchableOpacity
                    key={n._id}
                    style={[styles.notifItem, !n.isRead && styles.notifItemUnread]}
                    activeOpacity={0.75}
                    onPress={() => handleMarkNotificationRead(n)}
                  >
                    {n.imageUrl ? (
                      <Image source={{ uri: n.imageUrl }} style={styles.notifThumb} resizeMode="cover" />
                    ) : (
                      <View style={styles.notifThumbPlaceholder}>
                        <Text style={{ fontSize: 18 }}>
                          {n.type === 'NEW_PRODUCT' ? '🆕' : '📢'}
                        </Text>
                      </View>
                    )}
                    <View style={{ flex: 1 }}>
                      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                        <Text style={[styles.notifItemTitle, { flex: 1, paddingRight: 8 }]} numberOfLines={1}>
                          {n.title}
                        </Text>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                          {!n.isRead && <View style={styles.unreadDot} />}
                          <TouchableOpacity
                            onPress={() => handleDismissNotification(n)}
                            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                          >
                            <Text style={{ color: '#64748b', fontSize: 13, fontWeight: 'bold' }}>✕</Text>
                          </TouchableOpacity>
                        </View>
                      </View>
                      <Text style={styles.notifItemBody}>{n.body}</Text>
                      <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 6 }}>
                        <Text style={styles.notifItemTime}>
                          {new Date(n.createdAt).toLocaleString('en-IN', {
                            day: 'numeric',
                            month: 'short',
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </Text>
                        {n.type === 'NEW_PRODUCT' && (
                          <Text style={styles.notifViewProd}>Tap to view in Catalog →</Text>
                        )}
                      </View>
                    </View>
                  </TouchableOpacity>
                ))
              )}
            </ScrollView>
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
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingTop: 6,
    paddingBottom: 10,
    minHeight: 56,
    backgroundColor: '#090d16',
    borderBottomWidth: 1,
    borderBottomColor: '#1e293b',
  },
  logoBadgeContainer: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: '#ffffff',
    borderWidth: 1.5,
    borderColor: '#334155',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 10,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 3,
    elevation: 3,
  },
  headerLogo: {
    width: 30,
    height: 30,
  },
  shopName: {
    fontSize: 15,
    fontWeight: 'bold',
    color: '#ffffff',
    letterSpacing: 0.2,
  },
  ownerSubtitle: {
    fontSize: 11,
    color: '#94a3b8',
    marginTop: 2,
  },
  logoutBtn: {
    paddingVertical: 7,
    paddingHorizontal: 10,
    backgroundColor: 'rgba(225, 29, 72, 0.12)',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: 'rgba(244, 63, 94, 0.35)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  logoutText: {
    color: '#fb7185',
    fontSize: 11,
    fontWeight: 'bold',
  },
  scrollContent: {
    padding: 14,
    paddingBottom: 26,
  },
  catalogListContent: {
    padding: 12,
    paddingBottom: 26,
  },
  catalogColumnWrapper: {
    justifyContent: 'space-between',
  },
  tabBanner: {
    marginBottom: 10,
  },
  tabBannerTitle: {
    fontSize: 15,
    fontWeight: 'bold',
    color: '#818cf8',
  },
  tabBannerSubtitle: {
    fontSize: 11,
    color: '#94a3b8',
    marginTop: 2,
  },
  searchBarWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#0f172a',
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: '#1e293b',
    paddingHorizontal: 12,
    height: 44,
    marginBottom: 10,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.15,
    shadowRadius: 4,
    elevation: 2,
  },
  searchIconBadge: {
    marginRight: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  searchIconGlyph: {
    fontSize: 14,
    opacity: 0.85,
  },
  searchInputField: {
    flex: 1,
    color: '#ffffff',
    fontSize: 13,
    fontWeight: '500',
    paddingVertical: 0,
  },
  searchClearBtn: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: '#1e293b',
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 6,
  },
  searchClearGlyph: {
    color: '#94a3b8',
    fontSize: 10,
    fontWeight: 'bold',
  },
  categoryScroll: {
    flexDirection: 'row',
    marginBottom: 4,
  },
  categoryChip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
    backgroundColor: '#0f172a',
    borderWidth: 1,
    borderColor: '#1e293b',
    marginRight: 6,
  },
  categoryChipActive: {
    backgroundColor: '#4338ca',
    borderColor: '#818cf8',
  },
  categoryChipText: {
    fontSize: 11,
    color: '#94a3b8',
    fontWeight: '600',
  },
  categoryChipTextActive: {
    color: '#ffffff',
    fontWeight: 'bold',
  },
  gridCard: {
    width: '48.5%',
    backgroundColor: '#0f172a',
    borderRadius: 16,
    padding: 10,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: '#1e293b',
    justifyContent: 'space-between',
  },
  gridCardDisabled: {
    opacity: 0.55,
  },
  gridImageContainer: {
    width: '100%',
    aspectRatio: 1,
    borderRadius: 12,
    overflow: 'hidden',
    backgroundColor: '#1e293b',
    marginBottom: 8,
    borderWidth: 1,
    borderColor: '#1e293b',
    position: 'relative',
    justifyContent: 'center',
    alignItems: 'center',
  },
  gridImage: {
    width: '100%',
    height: '100%',
  },
  imagePlaceholder: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  placeholderEmoji: {
    fontSize: 28,
  },
  gridBrandBadge: {
    position: 'absolute',
    top: 6,
    left: 6,
    backgroundColor: 'rgba(15, 23, 42, 0.85)',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.1)',
  },
  gridBrandBadgeText: {
    fontSize: 9,
    fontWeight: 'bold',
    color: '#38bdf8',
  },
  gridProdName: {
    fontSize: 12,
    fontWeight: 'bold',
    color: '#ffffff',
    minHeight: 32,
    lineHeight: 16,
  },
  gridProdCategory: {
    fontSize: 10,
    color: '#64748b',
    marginTop: 1,
    marginBottom: 4,
  },
  gridVariantScroll: {
    flexDirection: 'row',
    marginBottom: 6,
  },
  gridVarChip: {
    paddingHorizontal: 7,
    paddingVertical: 3,
    backgroundColor: '#1e293b',
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#334155',
    marginRight: 4,
  },
  gridVarChipActive: {
    backgroundColor: '#0284c7',
    borderColor: '#38bdf8',
  },
  gridVarChipText: {
    fontSize: 9,
    fontWeight: 'bold',
    color: '#94a3b8',
  },
  gridVarChipTextActive: {
    color: '#ffffff',
  },
  gridBoxTag: {
    backgroundColor: 'rgba(14, 165, 233, 0.08)',
    borderWidth: 1,
    borderColor: 'rgba(14, 165, 233, 0.2)',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
    marginBottom: 4,
  },
  gridBoxTagText: {
    fontSize: 9,
    color: '#38bdf8',
    fontWeight: '600',
  },
  gridPriceRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    marginBottom: 8,
  },
  gridPrice: {
    fontSize: 14,
    fontWeight: 'bold',
    color: '#34d399',
  },
  gridPriceUnit: {
    fontSize: 9,
    color: '#64748b',
  },
  gridOutOfStockBanner: {
    backgroundColor: 'rgba(239, 68, 68, 0.15)',
    borderWidth: 1,
    borderColor: 'rgba(239, 68, 68, 0.3)',
    borderRadius: 8,
    paddingVertical: 6,
    alignItems: 'center',
  },
  gridOutOfStockText: {
    color: '#f87171',
    fontSize: 10,
    fontWeight: 'bold',
  },
  gridActionContainer: {
    gap: 4,
  },
  gridBoxBtn: {
    backgroundColor: '#1e293b',
    borderRadius: 8,
    paddingVertical: 5,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#334155',
  },
  gridBoxBtnText: {
    color: '#38bdf8',
    fontSize: 10,
    fontWeight: 'bold',
  },
  gridStepper: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#090d16',
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#1e293b',
    paddingHorizontal: 2,
    height: 32,
  },
  gridStepperBtn: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    height: '100%',
    justifyContent: 'center',
    alignItems: 'center',
  },
  gridStepperBtnText: {
    color: '#38bdf8',
    fontSize: 15,
    fontWeight: 'bold',
    lineHeight: 18,
  },
  gridStepperInputContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    flex: 1,
    paddingHorizontal: 2,
  },
  gridStepperInput: {
    color: '#ffffff',
    fontSize: 11,
    fontWeight: 'bold',
    textAlign: 'center',
    minWidth: 26,
    paddingVertical: 0,
    paddingHorizontal: 2,
  },
  gridStepperUnitText: {
    color: '#64748b',
    fontSize: 9,
    fontWeight: '600',
    marginLeft: 1,
  },
  dispatchCard: {
    backgroundColor: '#0f172a',
    borderRadius: 16,
    padding: 14,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: '#1e293b',
  },
  dispatchTitle: {
    fontSize: 13,
    fontWeight: 'bold',
    color: '#ffffff',
  },
  dispatchOrderNum: {
    fontSize: 11,
    fontWeight: 'bold',
    color: '#38bdf8',
    backgroundColor: '#1e293b',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 6,
  },
  timelineRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 4,
  },
  timelineStep: {
    alignItems: 'center',
    width: 54,
  },
  stepCircle: {
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  stepCircleDone: {
    backgroundColor: '#059669',
  },
  stepCircleActive: {
    backgroundColor: '#0284c7',
  },
  stepCirclePending: {
    backgroundColor: '#1e293b',
    borderWidth: 1,
    borderColor: '#334155',
  },
  stepCircleText: {
    color: '#ffffff',
    fontSize: 11,
    fontWeight: 'bold',
  },
  stepLabelDone: {
    fontSize: 9,
    fontWeight: 'bold',
    color: '#34d399',
  },
  stepLabelActive: {
    fontSize: 9,
    fontWeight: 'bold',
    color: '#38bdf8',
  },
  stepLabelPending: {
    fontSize: 9,
    color: '#64748b',
  },
  stepTime: {
    fontSize: 8,
    color: '#64748b',
    marginTop: 1,
  },
  timelineConnectorDone: {
    flex: 1,
    height: 2,
    backgroundColor: '#059669',
    marginBottom: 18,
  },
  timelineConnectorActive: {
    flex: 1,
    height: 2,
    backgroundColor: '#0284c7',
    marginBottom: 18,
  },
  timelineConnectorPending: {
    flex: 1,
    height: 2,
    backgroundColor: '#334155',
    marginBottom: 18,
  },
  sectionHeader: {
    fontSize: 11,
    fontWeight: 'bold',
    color: '#94a3b8',
    textTransform: 'uppercase',
    marginBottom: 8,
    letterSpacing: 0.5,
  },
  orderCard: {
    backgroundColor: '#0f172a',
    borderRadius: 14,
    padding: 12,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: '#1e293b',
  },
  orderHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 4,
  },
  orderNum: {
    fontSize: 13,
    fontWeight: 'bold',
    color: '#ffffff',
  },
  statusBadge: {
    backgroundColor: '#064e3b',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 6,
  },
  statusBadgeText: {
    color: '#34d399',
    fontSize: 10,
    fontWeight: 'bold',
  },
  orderMeta: {
    fontSize: 10,
    color: '#64748b',
    marginBottom: 8,
  },
  orderFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderTopWidth: 1,
    borderTopColor: '#1e293b',
    paddingTop: 8,
  },
  orderItems: {
    fontSize: 11,
    color: '#94a3b8',
  },
  orderAmount: {
    fontSize: 14,
    fontWeight: 'bold',
    color: '#38bdf8',
  },
  creditCard: {
    backgroundColor: '#0f172a',
    borderRadius: 16,
    padding: 14,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#1e293b',
  },
  creditTitle: {
    fontSize: 12,
    fontWeight: 'bold',
    color: '#ffffff',
  },
  creditLimitTotal: {
    fontSize: 11,
    fontWeight: 'bold',
    color: '#38bdf8',
  },
  progressBarBg: {
    height: 6,
    backgroundColor: '#1e293b',
    borderRadius: 3,
    overflow: 'hidden',
    marginTop: 4,
  },
  progressBarFill: {
    height: '100%',
    backgroundColor: '#38bdf8',
    borderRadius: 3,
  },
  creditMeta: {
    fontSize: 10,
    color: '#94a3b8',
  },
  creditAvailable: {
    fontSize: 10,
    fontWeight: 'bold',
    color: '#34d399',
  },
  duesCard: {
    backgroundColor: '#0f172a',
    borderRadius: 16,
    padding: 14,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: '#1e293b',
  },
  duesHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  duesHeaderTitle: {
    fontSize: 11,
    fontWeight: 'bold',
    color: '#94a3b8',
    textTransform: 'uppercase',
  },
  ledgerBadge: {
    backgroundColor: '#020617',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#334155',
  },
  ledgerBadgeText: {
    color: '#38bdf8',
    fontSize: 9,
    fontWeight: 'bold',
  },
  matrixBox: {
    flexDirection: 'row',
    backgroundColor: '#020617',
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: '#1e293b',
  },
  matrixCol: {
    flex: 1,
    alignItems: 'center',
  },
  matrixDivider: {
    width: 1,
    backgroundColor: '#1e293b',
  },
  matrixLabel: {
    fontSize: 10,
    color: '#64748b',
    marginBottom: 4,
  },
  matrixGst: {
    fontSize: 14,
    fontWeight: 'bold',
    color: '#34d399',
  },
  matrixRough: {
    fontSize: 14,
    fontWeight: 'bold',
    color: '#fbbf24',
  },
  matrixTotal: {
    fontSize: 14,
    fontWeight: 'bold',
    color: '#f87171',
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
  emptyContainer: {
    alignItems: 'center',
    paddingVertical: 40,
  },
  emptyEmoji: {
    fontSize: 36,
    marginBottom: 8,
  },
  emptyText: {
    color: '#64748b',
    textAlign: 'center',
    paddingVertical: 20,
    fontSize: 13,
  },
  floatingCartBar: {
    backgroundColor: '#0f172a',
    borderTopWidth: 1,
    borderTopColor: '#1e293b',
    paddingHorizontal: 16,
    paddingVertical: 10,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  cartBarLabel: {
    fontSize: 11,
    color: '#94a3b8',
  },
  cartBarTotal: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#34d399',
  },
  cartBarBtn: {
    backgroundColor: '#059669',
    borderRadius: 10,
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  cartBarBtnDisabled: {
    opacity: 0.6,
  },
  cartBarBtnText: {
    color: '#ffffff',
    fontSize: 12,
    fontWeight: 'bold',
  },
  bottomNavBar: {
    minHeight: 60,
    paddingTop: 6,
    paddingBottom: 6,
    backgroundColor: '#090d16',
    borderTopWidth: 1,
    borderTopColor: '#1e293b',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
  },
  navItem: {
    alignItems: 'center',
    justifyContent: 'center',
    flex: 1,
    paddingVertical: 4,
  },
  navIcon: {
    fontSize: 18,
    opacity: 0.6,
  },
  navIconActive: {
    opacity: 1,
    transform: [{ scale: 1.15 }],
  },
  navLabel: {
    fontSize: 10,
    color: '#64748b',
    marginTop: 2,
    fontWeight: '600',
  },
  navLabelActive: {
    color: '#38bdf8',
    fontWeight: 'bold',
  },
  bellBtn: {
    position: 'relative',
    padding: 7,
    marginRight: 8,
    backgroundColor: '#1e293b',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#334155',
    alignItems: 'center',
    justifyContent: 'center',
  },
  bellIcon: {
    fontSize: 15,
  },
  bellBadge: {
    position: 'absolute',
    top: -4,
    right: -4,
    minWidth: 17,
    height: 17,
    borderRadius: 9,
    backgroundColor: '#ef4444',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 3,
  },
  bellBadgeText: {
    color: '#ffffff',
    fontSize: 9,
    fontWeight: 'bold',
  },
  liveNotifBanner: {
    marginHorizontal: 12,
    marginTop: 8,
    padding: 12,
    borderRadius: 12,
    backgroundColor: '#0c4a6e',
    borderWidth: 1,
    borderColor: '#38bdf8',
  },
  liveNotifTitle: {
    color: '#ffffff',
    fontSize: 13,
    fontWeight: 'bold',
  },
  liveNotifBody: {
    color: '#e0f2fe',
    fontSize: 11,
    marginTop: 2,
  },
  notifModalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(2, 6, 23, 0.8)',
    justifyContent: 'flex-end',
  },
  notifModalCard: {
    backgroundColor: '#0f172a',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderTopWidth: 1,
    borderColor: '#1e293b',
    padding: 16,
    maxHeight: '85%',
  },
  notifModalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#1e293b',
    marginBottom: 10,
  },
  notifModalTitle: {
    color: '#ffffff',
    fontSize: 16,
    fontWeight: 'bold',
  },
  notifModalSub: {
    color: '#94a3b8',
    fontSize: 11,
    marginTop: 2,
  },
  markAllBtn: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: 'rgba(56, 189, 248, 0.15)',
    borderWidth: 1,
    borderColor: 'rgba(56, 189, 248, 0.3)',
  },
  markAllText: {
    color: '#38bdf8',
    fontSize: 11,
    fontWeight: 'bold',
  },
  notifCloseBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: '#1e293b',
    alignItems: 'center',
    justifyContent: 'center',
  },
  notifCloseText: {
    color: '#cbd5e1',
    fontSize: 13,
    fontWeight: 'bold',
  },
  notifItem: {
    flexDirection: 'row',
    gap: 10,
    padding: 12,
    borderRadius: 14,
    backgroundColor: '#090d16',
    borderWidth: 1,
    borderColor: '#1e293b',
    marginBottom: 8,
  },
  notifItemUnread: {
    borderColor: '#0284c7',
    backgroundColor: 'rgba(2, 132, 199, 0.08)',
  },
  notifThumb: {
    width: 46,
    height: 46,
    borderRadius: 10,
    backgroundColor: '#1e293b',
  },
  notifThumbPlaceholder: {
    width: 46,
    height: 46,
    borderRadius: 10,
    backgroundColor: '#1e293b',
    alignItems: 'center',
    justifyContent: 'center',
  },
  notifItemTitle: {
    color: '#ffffff',
    fontSize: 13,
    fontWeight: 'bold',
    flex: 1,
    marginRight: 6,
  },
  notifItemBody: {
    color: '#cbd5e1',
    fontSize: 12,
    marginTop: 3,
    lineHeight: 16,
  },
  notifItemTime: {
    color: '#64748b',
    fontSize: 10,
  },
  notifViewProd: {
    color: '#38bdf8',
    fontSize: 10,
    fontWeight: 'bold',
  },
  unreadDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#38bdf8',
  },
  categoryChipNewActive: {
    backgroundColor: '#059669',
    borderColor: '#34d399',
  },
  brandChip: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 12,
    backgroundColor: '#090d16',
    borderWidth: 1,
    borderColor: '#1e293b',
    marginRight: 6,
  },
  brandChipActive: {
    backgroundColor: '#0284c7',
    borderColor: '#38bdf8',
  },
  brandChipText: {
    fontSize: 10,
    color: '#94a3b8',
    fontWeight: '600',
  },
  brandChipTextActive: {
    color: '#ffffff',
    fontWeight: 'bold',
  },
  frequentStripTitle: {
    color: '#fbbf24',
    fontSize: 11,
    fontWeight: 'bold',
    marginBottom: 6,
  },
  frequentCard: {
    width: 155,
    backgroundColor: '#0f172a',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#1e293b',
    padding: 9,
    marginRight: 8,
    justifyContent: 'space-between',
  },
  frequentName: {
    color: '#ffffff',
    fontSize: 11,
    fontWeight: 'bold',
  },
  frequentMeta: {
    color: '#94a3b8',
    fontSize: 10,
    marginTop: 2,
  },
  frequentAddBtn: {
    marginTop: 7,
    backgroundColor: 'rgba(2, 132, 199, 0.25)',
    borderWidth: 1,
    borderColor: 'rgba(56, 189, 248, 0.45)',
    borderRadius: 8,
    paddingVertical: 5,
    alignItems: 'center',
  },
  frequentAddText: {
    color: '#38bdf8',
    fontSize: 10,
    fontWeight: 'bold',
  },
  ledgerActionRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 12,
  },
  ledgerPayBtn: {
    flex: 1,
    backgroundColor: '#0284c7',
    borderRadius: 10,
    paddingVertical: 9,
    alignItems: 'center',
  },
  ledgerShareBtn: {
    flex: 1,
    backgroundColor: '#059669',
    borderRadius: 10,
    paddingVertical: 9,
    alignItems: 'center',
  },
  ledgerActionText: {
    color: '#ffffff',
    fontSize: 11,
    fontWeight: 'bold',
  },
  supportBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#0f172a',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#1e293b',
    padding: 12,
    marginBottom: 14,
  },
  supportBannerTitle: {
    color: '#ffffff',
    fontSize: 12,
    fontWeight: 'bold',
  },
  supportBannerSub: {
    color: '#94a3b8',
    fontSize: 11,
    marginTop: 2,
  },
  navIconWrap: {
    position: 'relative',
    alignItems: 'center',
    justifyContent: 'center',
  },
  navBadge: {
    position: 'absolute',
    top: -4,
    right: -12,
    backgroundColor: '#ef4444',
    borderRadius: 9,
    minWidth: 16,
    height: 16,
    paddingHorizontal: 4,
    alignItems: 'center',
    justifyContent: 'center',
  },
  navBadgeText: {
    color: '#ffffff',
    fontSize: 9,
    fontWeight: 'bold',
  },
  cartHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  cartSubMeta: {
    color: '#94a3b8',
    fontSize: 11,
    marginTop: -6,
  },
  cartClearBtn: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
    backgroundColor: 'rgba(244, 63, 94, 0.14)',
    borderWidth: 1,
    borderColor: 'rgba(244, 63, 94, 0.35)',
  },
  cartClearText: {
    color: '#fb7185',
    fontSize: 11,
    fontWeight: 'bold',
  },
  emptyCard: {
    backgroundColor: '#0f172a',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#1e293b',
    padding: 28,
    alignItems: 'center',
    marginTop: 12,
  },
  emptyCardIcon: {
    fontSize: 38,
    marginBottom: 10,
  },
  emptyCardTitle: {
    color: '#ffffff',
    fontSize: 16,
    fontWeight: 'bold',
    marginBottom: 6,
  },
  emptyCardSub: {
    color: '#94a3b8',
    fontSize: 12,
    textAlign: 'center',
    lineHeight: 18,
    marginBottom: 16,
  },
  emptyCardBtn: {
    backgroundColor: '#0284c7',
    borderRadius: 10,
    paddingHorizontal: 18,
    paddingVertical: 10,
  },
  emptyCardBtnText: {
    color: '#ffffff',
    fontSize: 13,
    fontWeight: 'bold',
  },
  cartItemCard: {
    backgroundColor: '#0f172a',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#1e293b',
    padding: 12,
    marginBottom: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  cartItemName: {
    color: '#ffffff',
    fontSize: 13,
    fontWeight: 'bold',
  },
  cartItemVariant: {
    color: '#38bdf8',
    fontSize: 11,
    fontWeight: '600',
    marginTop: 2,
  },
  cartItemRate: {
    color: '#94a3b8',
    fontSize: 11,
    marginTop: 3,
  },
  cartItemRight: {
    alignItems: 'flex-end',
  },
  cartQtyBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#020617',
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#334155',
    overflow: 'hidden',
  },
  cartQtyBtn: {
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  cartQtyBtnText: {
    color: '#38bdf8',
    fontSize: 15,
    fontWeight: 'bold',
  },
  cartQtyValue: {
    color: '#ffffff',
    fontSize: 12,
    fontWeight: 'bold',
    minWidth: 26,
    textAlign: 'center',
  },
  cartLineTotal: {
    color: '#10b981',
    fontSize: 13,
    fontWeight: 'bold',
    marginTop: 6,
  },
  checkoutSectionCard: {
    backgroundColor: '#0f172a',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#1e293b',
    padding: 12,
    marginTop: 4,
    marginBottom: 10,
  },
  checkoutFieldLabel: {
    color: '#cbd5e1',
    fontSize: 12,
    fontWeight: 'bold',
    marginBottom: 8,
  },
  billToggleRow: {
    flexDirection: 'row',
    gap: 8,
  },
  billOptionBtn: {
    flex: 1,
    paddingVertical: 9,
    paddingHorizontal: 8,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#334155',
    backgroundColor: '#020617',
    alignItems: 'center',
  },
  billOptionActive: {
    backgroundColor: 'rgba(14, 165, 233, 0.16)',
    borderColor: '#38bdf8',
  },
  billOptionText: {
    color: '#94a3b8',
    fontSize: 11,
    fontWeight: 'bold',
  },
  billOptionTextActive: {
    color: '#38bdf8',
  },
  noteInput: {
    backgroundColor: '#020617',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#334155',
    color: '#ffffff',
    fontSize: 12,
    paddingHorizontal: 10,
    paddingVertical: 8,
    minHeight: 54,
    textAlignVertical: 'top',
  },
  creditWarnBox: {
    backgroundColor: 'rgba(245, 158, 11, 0.15)',
    borderWidth: 1,
    borderColor: 'rgba(245, 158, 11, 0.45)',
    borderRadius: 10,
    padding: 10,
    marginBottom: 10,
  },
  creditWarnText: {
    color: '#fbbf24',
    fontSize: 11,
    fontWeight: '600',
  },
  checkoutSummaryCard: {
    backgroundColor: '#0f172a',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#1e293b',
    padding: 14,
    marginBottom: 16,
  },
  summaryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 6,
  },
  summaryLabel: {
    color: '#94a3b8',
    fontSize: 12,
  },
  summaryValue: {
    color: '#e2e8f0',
    fontSize: 12,
    fontWeight: '600',
  },
  summaryGrandRow: {
    borderTopWidth: 1,
    borderTopColor: '#1e293b',
    paddingTop: 8,
    marginTop: 4,
    marginBottom: 12,
  },
  summaryGrandLabel: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: 'bold',
  },
  summaryGrandValue: {
    color: '#38bdf8',
    fontSize: 16,
    fontWeight: 'bold',
  },
  placeOrderBtn: {
    backgroundColor: '#059669',
    borderRadius: 12,
    paddingVertical: 13,
    alignItems: 'center',
  },
  placeOrderBtnText: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: 'bold',
  },
  acctProfileCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#0f172a',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#1e293b',
    padding: 14,
    marginBottom: 12,
    gap: 12,
  },
  acctAvatar: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: '#0284c7',
    alignItems: 'center',
    justifyContent: 'center',
  },
  acctAvatarText: {
    color: '#ffffff',
    fontSize: 20,
    fontWeight: 'bold',
  },
  acctShopName: {
    color: '#ffffff',
    fontSize: 15,
    fontWeight: 'bold',
  },
  acctOwnerMeta: {
    color: '#cbd5e1',
    fontSize: 12,
    marginTop: 2,
  },
  acctAddress: {
    color: '#94a3b8',
    fontSize: 11,
    marginTop: 3,
  },
  acctGstPill: {
    color: '#38bdf8',
    fontSize: 10,
    fontWeight: 'bold',
    marginTop: 4,
  },
  acctCard: {
    backgroundColor: '#0f172a',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#1e293b',
    padding: 13,
    marginBottom: 12,
  },
  acctCardTitle: {
    color: '#ffffff',
    fontSize: 13,
    fontWeight: 'bold',
  },
  langRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 10,
  },
  langBtn: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 9,
    backgroundColor: '#020617',
    borderWidth: 1,
    borderColor: '#334155',
    alignItems: 'center',
  },
  langBtnActive: {
    backgroundColor: 'rgba(14, 165, 233, 0.16)',
    borderColor: '#38bdf8',
  },
  langBtnText: {
    color: '#94a3b8',
    fontSize: 12,
    fontWeight: 'bold',
  },
  langBtnTextActive: {
    color: '#38bdf8',
  },
  salesmanRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 10,
  },
  salesmanName: {
    color: '#e2e8f0',
    fontSize: 13,
    fontWeight: 'bold',
  },
  salesmanPhone: {
    color: '#94a3b8',
    fontSize: 11,
    marginTop: 2,
  },
  salesmanActions: {
    flexDirection: 'row',
    gap: 6,
  },
  callSmallBtn: {
    backgroundColor: '#0284c7',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  waSmallBtn: {
    backgroundColor: '#059669',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  smallActionText: {
    color: '#ffffff',
    fontSize: 11,
    fontWeight: 'bold',
  },
  acctToggleHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  acctChevron: {
    color: '#94a3b8',
    fontSize: 12,
    fontWeight: 'bold',
  },
  passwordInput: {
    backgroundColor: '#020617',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#334155',
    color: '#ffffff',
    fontSize: 13,
    paddingHorizontal: 12,
    paddingVertical: 9,
    marginBottom: 8,
  },
  savePwdBtn: {
    backgroundColor: '#0284c7',
    borderRadius: 10,
    paddingVertical: 10,
    alignItems: 'center',
    marginTop: 2,
  },
  savePwdText: {
    color: '#ffffff',
    fontSize: 13,
    fontWeight: 'bold',
  },
  acctLogoutBtn: {
    backgroundColor: 'rgba(244, 63, 94, 0.14)',
    borderWidth: 1,
    borderColor: 'rgba(244, 63, 94, 0.45)',
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: 'center',
    marginTop: 4,
    marginBottom: 18,
  },
  acctLogoutText: {
    color: '#fb7185',
    fontSize: 13,
    fontWeight: 'bold',
  },
  orderItemsPreviewList: {
    backgroundColor: '#020617',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#1e293b',
    paddingHorizontal: 10,
    paddingVertical: 4,
    marginBottom: 10,
  },
  orderPreviewRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 7,
  },
  orderPreviewRowBorder: {
    borderTopWidth: 1,
    borderTopColor: '#1e293b',
  },
  orderThumbBox: {
    width: 40,
    height: 40,
    borderRadius: 8,
    backgroundColor: '#0f172a',
    borderWidth: 1,
    borderColor: '#334155',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  orderThumbImg: {
    width: '100%',
    height: '100%',
  },
  orderThumbFallback: {
    fontSize: 16,
  },
  orderPreviewName: {
    color: '#f8fafc',
    fontSize: 12,
    fontWeight: 'bold',
  },
  orderPreviewMeta: {
    color: '#94a3b8',
    fontSize: 11,
    marginTop: 2,
  },
  orderPreviewSubtotal: {
    color: '#34d399',
    fontSize: 12,
    fontWeight: 'bold',
  },
  orderMoreItemsText: {
    color: '#38bdf8',
    fontSize: 11,
    fontWeight: '600',
    textAlign: 'center',
    paddingVertical: 6,
    borderTopWidth: 1,
    borderTopColor: '#1e293b',
  },
});
