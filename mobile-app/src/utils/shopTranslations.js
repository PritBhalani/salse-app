import AsyncStorage from '@react-native-async-storage/async-storage';

const LANG_KEY = '@salase_shop_lang';

export const LANGUAGES = [
  { code: 'en', label: 'English', short: 'EN' },
  { code: 'gu', label: 'ગુજરાતી', short: 'ગુજ' },
  { code: 'hi', label: 'हिन्दी', short: 'हिं' },
];

export const SHOP_STRINGS = {
  en: {
    tabCatalog: 'Catalog',
    tabCart: 'Cart',
    tabOrders: 'Orders',
    tabAccount: 'Account',
    catalogTitle: 'Quick-Commerce Wholesale Catalog',
    catalogSub: 'Direct re-order from Morbi central warehouse',
    searchPlaceholder: 'Search Astral CPVC, Jaquar bib cocks, Cera basins...',
    allItems: 'All Items',
    newArrivals: 'New Arrivals',
    allBrands: 'All Brands',
    regularItems: 'Frequently Ordered Items',
    reviewCart: 'Review Cart',
    cartSummary: 'Order Cart & Checkout',
    placeOrder: 'Confirm & Place Order',
    gstBill: 'All Prices Include GST',
    deliveryNote: 'Delivery / Urgency Note (Optional)',
    creditWarning: 'This order exceeds your credit limit. Warehouse approval may apply.',
    emptyCartTitle: 'Your Cart is Empty',
    emptyCartSub: 'Browse the Catalog tab and add products using +1 Box or quantity buttons.',
    browseCatalog: 'Browse Catalog',
    ordersHistory: 'Order History',
    repeatOrder: 'Re-order Items',
    viewItems: 'View Details',
    creditHealth: 'Credit Limit Health Gauge',
    accountStatement: 'Account Statement & Outstanding Balance',
    totalOutstanding: 'Total Outstanding',
    payViaUpi: 'Notify Payment / UPI',
    shareStatement: 'Share on WhatsApp',
    paymentReceipts: 'Payment Receipts & Settlements',
    supportDesk: 'Salesman & Support Desk',
    call: 'Call',
    whatsapp: 'WhatsApp',
    profileTitle: 'My Account & All-in-One Hub',
    changePassword: 'Change Password',
    languageLabel: 'App Language',
    statusLabels: {
      PENDING: 'Pending',
      PACKED: 'Packed',
      DISPATCHED: 'On Route',
      DELIVERED: 'Delivered',
      CANCELLED: 'Cancelled',
    },
  },
  gu: {
    tabCatalog: 'કેટલોગ',
    tabCart: 'કાર્ટ',
    tabOrders: 'ઓર્ડર',
    tabAccount: 'એકાઉન્ટ',
    catalogTitle: 'હોલસેલ કેટલોગ',
    catalogSub: 'મોરબી ગોડાઉનમાંથી સીધો ઓર્ડર કરો',
    searchPlaceholder: 'પ્રોડક્ટ, બ્રાન્ડ અથવા કેટેગરી શોધો...',
    allItems: 'બધી વસ્તુઓ',
    newArrivals: 'નવી વસ્તુઓ',
    allBrands: 'બધી બ્રાન્ડ',
    regularItems: 'નિયમિત મંગાવાતી વસ્તુઓ',
    reviewCart: 'કાર્ટ જુઓ',
    cartSummary: 'ઓર્ડર કાર્ટ અને કન્ફર્મ',
    placeOrder: 'ઓર્ડર કન્ફર્મ કરો',
    gstBill: 'તમામ ભાવમાં GST સામેલ છે',
    deliveryNote: 'ડિલિવરી નોટ (વૈકલ્પિક)',
    creditWarning: 'આ ઓર્ડર તમારી ક્રેડિટ લિમિટ કરતા વધારે છે.',
    emptyCartTitle: 'તમારું કાર્ટ ખાલી છે',
    emptyCartSub: 'કેટલોગમાંથી વસ્તુઓ ઉમેરવા માટે +1 Box અથવા + બટન દબાવો.',
    browseCatalog: 'કેટલોગ જુઓ',
    ordersHistory: 'ઓર્ડર હિસ્ટ્રી',
    repeatOrder: 'ફરી ઓર્ડર કરો',
    viewItems: 'વિગત જુઓ',
    creditHealth: 'ક્રેડિટ લિમિટ સ્થિતિ',
    accountStatement: 'બાકી હિસાબ અને લેજર',
    totalOutstanding: 'કુલ બાકી',
    payViaUpi: 'પેમેન્ટ / UPI જાણ કરો',
    shareStatement: 'WhatsApp પર શેર કરો',
    paymentReceipts: 'જમા રસીદો',
    supportDesk: 'સેલ્સમેન અને સપોર્ટ',
    call: 'કોલ કરો',
    whatsapp: 'WhatsApp',
    profileTitle: 'મારું એકાઉન્ટ અને હિસાબ',
    changePassword: 'પાસવર્ડ બદલો',
    languageLabel: 'એપ ભાષા',
    statusLabels: {
      PENDING: 'બાકી',
      PACKED: 'પેક થયેલ',
      DISPATCHED: 'રસ્તામાં',
      DELIVERED: 'પહોંચી ગયેલ',
      CANCELLED: 'રદ',
    },
  },
  hi: {
    tabCatalog: 'कैटलॉग',
    tabCart: 'कार्ट',
    tabOrders: 'ऑर्डर',
    tabAccount: 'अकाउंट',
    catalogTitle: 'होलसेल कैटलॉग',
    catalogSub: 'मोरबी गोदाम से सीधा ऑर्डर करें',
    searchPlaceholder: 'प्रोडक्ट, ब्रांड या कैटेगरी खोजें...',
    allItems: 'सभी आइटम',
    newArrivals: 'नए प्रोडक्ट्स',
    allBrands: 'सभी ब्रांड',
    regularItems: 'नियमित ऑर्डर आइटम',
    reviewCart: 'कार्ट देखें',
    cartSummary: 'ऑर्डर कार्ट व कन्फर्म',
    placeOrder: 'ऑर्डर कन्फर्म करें',
    gstBill: 'सभी कीमतों में GST शामिल है',
    deliveryNote: 'डिलीवरी नोट (वैकल्पिक)',
    creditWarning: 'यह ऑर्डर आपकी क्रेडिट लिमिट से अधिक है।',
    emptyCartTitle: 'आपका कार्ट खाली है',
    emptyCartSub: 'कैटलॉग से प्रोडक्ट्स जोड़ने के लिए +1 Box या + बटन दबाएं।',
    browseCatalog: 'कैटलॉग देखें',
    ordersHistory: 'ऑर्डर हिस्ट्री',
    repeatOrder: 'दोबारा ऑर्डर करें',
    viewItems: 'विवरण देखें',
    creditHealth: 'क्रेडिट लिमिट स्थिति',
    accountStatement: 'बकाया खाता विवरण',
    totalOutstanding: 'कुल बकाया',
    payViaUpi: 'पेमेंट / UPI सूचित करें',
    shareStatement: 'WhatsApp पर शेयर करें',
    paymentReceipts: 'पेमेंट रसीदें',
    supportDesk: 'सेल्समैन व सपोर्ट',
    call: 'कॉल करें',
    whatsapp: 'WhatsApp',
    profileTitle: 'मेरा अकाउंट व सभी विकल्प',
    changePassword: 'पासवर्ड बदलें',
    languageLabel: 'ऐप भाषा',
    statusLabels: {
      PENDING: 'पेंडिंग',
      PACKED: 'पैक हो गया',
      DISPATCHED: 'रास्ते में',
      DELIVERED: 'डिलीवर',
      CANCELLED: 'रद्द',
    },
  },
};

export const getSavedLanguage = async () => {
  try {
    const code = await AsyncStorage.getItem(LANG_KEY);
    return code && SHOP_STRINGS[code] ? code : 'en';
  } catch {
    return 'en';
  }
};

export const saveLanguage = async (code) => {
  try {
    if (SHOP_STRINGS[code]) {
      await AsyncStorage.setItem(LANG_KEY, code);
    }
  } catch {}
};

/**
 * Returns the product name in the active app language ('en' | 'gu' | 'hi'),
 * falling back cleanly to the English master name if a translation isn't saved yet.
 */
export const getLocalizedProductName = (product, lang = 'en') => {
  if (!product) return '';
  if (lang === 'gu' && String(product.nameGu || '').trim()) {
    return String(product.nameGu).trim();
  }
  if (lang === 'hi' && String(product.nameHi || '').trim()) {
    return String(product.nameHi).trim();
  }
  return String(product.name || '');
};
