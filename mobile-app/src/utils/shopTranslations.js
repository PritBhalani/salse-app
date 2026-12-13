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
    tabOrders: 'Tracking & Orders',
    tabLedger: 'Ledger & Dues',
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
    billType: 'Select Bill Type',
    gstBill: 'GST Tax Invoice',
    roughBill: 'Non-GST (Estimate)',
    deliveryNote: 'Delivery / Urgency Note (Optional)',
    creditWarning: 'This order exceeds your credit limit. Warehouse approval may apply.',
    liveTracking: 'Live Order Delivery Tracking',
    ordersHistory: 'Wholesale Orders History',
    repeatOrder: 'Re-order Items',
    viewItems: 'View Details',
    creditHealth: 'Credit Limit Health Gauge',
    accountStatement: 'Account Statement & Outstanding Balance',
    gstDue: 'GST Tax Due',
    roughDue: 'Rough / Cash Due',
    totalOutstanding: 'Total Outstanding',
    payViaUpi: 'Notify Payment / UPI',
    shareStatement: 'Share on WhatsApp',
    paymentReceipts: 'Payment Receipts & Settlements',
    supportDesk: 'Salesman & Support Desk',
    call: 'Call',
    whatsapp: 'WhatsApp',
    profileTitle: 'Shop Profile & Settings',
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
    tabOrders: 'ટ્રેકિંગ અને ઓર્ડર',
    tabLedger: 'ખાતું અને બાકી',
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
    billType: 'બિલનો પ્રકાર પસંદ કરો',
    gstBill: 'GST ટેક્સ બિલ',
    roughBill: 'વગર GST (અંદાજિત)',
    deliveryNote: 'ડિલિવરી નોટ (વૈકલ્પિક)',
    creditWarning: 'આ ઓર્ડર તમારી ક્રેડિટ લિમિટ કરતા વધારે છે.',
    liveTracking: 'લાઇવ ઓર્ડર ટ્રેકિંગ',
    ordersHistory: 'ઓર્ડર હિસ્ટ્રી',
    repeatOrder: 'ફરી ઓર્ડર કરો',
    viewItems: 'વિગત જુઓ',
    creditHealth: 'ક્રેડિટ લિમિટ સ્થિતિ',
    accountStatement: 'બાકી હિસાબ અને લેજર',
    gstDue: 'GST બાકી',
    roughDue: 'રોકડ / રફ બાકી',
    totalOutstanding: 'કુલ બાકી',
    payViaUpi: 'પેમેન્ટ / UPI જાણ કરો',
    shareStatement: 'WhatsApp પર શેર કરો',
    paymentReceipts: 'જમા રસીદો',
    supportDesk: 'સેલ્સમેન અને સપોર્ટ',
    call: 'કોલ કરો',
    whatsapp: 'WhatsApp',
    profileTitle: 'શોપ પ્રોફાઇલ અને સેટિંગ્સ',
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
    tabOrders: 'ट्रैकिंग व ऑर्डर',
    tabLedger: 'खाता व बकाया',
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
    billType: 'बिल प्रकार चुनें',
    gstBill: 'GST टैक्स बिल',
    roughBill: 'बिना GST (कच्चा)',
    deliveryNote: 'डिलीवरी नोट (वैकल्पिक)',
    creditWarning: 'यह ऑर्डर आपकी क्रेडिट लिमिट से अधिक है।',
    liveTracking: 'लाइव ऑर्डर ट्रैकिंग',
    ordersHistory: 'ऑर्डर हिस्ट्री',
    repeatOrder: 'दोबारा ऑर्डर करें',
    viewItems: 'विवरण देखें',
    creditHealth: 'क्रेडिट लिमिट स्थिति',
    accountStatement: 'बकाया खाता विवरण',
    gstDue: 'GST बकाया',
    roughDue: 'कच्चा / कैश बकाया',
    totalOutstanding: 'कुल बकाया',
    payViaUpi: 'पेमेंट / UPI सूचित करें',
    shareStatement: 'WhatsApp पर शेयर करें',
    paymentReceipts: 'पेमेंट रसीदें',
    supportDesk: 'सेल्समैन व सपोर्ट',
    call: 'कॉल करें',
    whatsapp: 'WhatsApp',
    profileTitle: 'शॉप प्रोफाइल व सेटिंग्स',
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
