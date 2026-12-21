// Zero-API-key product name translator for Indian wholesale plumbing & bathware.
// Protects sizes (1'' X 0III'', 2½", 110mm, 1/2") and bracket specs ([10kg], [FLIP], [6KG ISI])
// so technical markings stay exact while descriptive words translate cleanly into Gujarati / Hindi.

const GU_GLOSSARY = {
  // Materials & Types
  PVC: 'પીવીસી',
  UPVC: 'યુપીવીસી',
  CPVC: 'સીપીવીસી',
  SWR: 'એસડબલ્યુઆર',
  PP: 'પીપી',
  PTMT: 'પીટીએમટી',
  BRASS: 'બ્રાસ',
  SS: 'એસએસ',
  STEEL: 'સ્ટીલ',
  PLASTIC: 'પ્લાસ્ટિક',
  CHROME: 'ક્રોમ',
  BLACK: 'બ્લેક',
  WHITE: 'વ્હાઇટ',
  BLUE: 'બ્લુ',
  GREY: 'ગ્રે',
  GRAY: 'ગ્રે',
  HEAVY: 'હેવી',
  LIGHT: 'લાઇટ',
  PLAIN: 'પ્લેન',
  THREADED: 'થ્રેડેડ',
  LONG: 'લોંગ',
  SHORT: 'શોર્ટ',
  NON: 'નોન',
  ISI: 'આઈએસઆઈ',
  ROUND: 'રાઉન્ડ',
  SQUARE: 'સ્ક્વેર',
  DOUBLE: 'ડબલ',
  SINGLE: 'સિંગલ',
  // Fittings
  BEND: 'બેન્ડ',
  ELBOW: 'એલ્બો',
  TEE: 'ટી',
  SOCKET: 'સોકેટ',
  COUPLER: 'કપલર',
  BUSHING: 'બુશિંગ',
  BUSH: 'બુશ',
  REDUCER: 'રિડ્યુસર',
  NIPPLE: 'નિપલ',
  UNION: 'યુનિયન',
  PLUG: 'પ્લગ',
  CAP: 'કેપ',
  FLANGE: 'ફ્લેન્જ',
  COLLAR: 'કોલર',
  ADAPTER: 'એડેપ્ટર',
  ADAPTOR: 'એડેપ્ટર',
  FTA: 'એફટીએ',
  MTA: 'એમટીએ',
  PIPE: 'પાઇપ',
  CLAMP: 'ક્લેમ્પ',
  TRAP: 'ટ્રેપ',
  FLOOR: 'ફ્લોર',
  NAHANITRAP: 'નહાની ટ્રેપ',
  NAHANI: 'નહાની',
  JALI: 'જાળી',
  GRATING: 'ગ્રેટિંગ',
  VALVE: 'વાલ્વ',
  FOOT: 'ફૂટ',
  BALL: 'બોલ',
  GATE: 'ગેટ',
  CHECK: 'ચેક',
  NRV: 'એનઆરવી',
  STOP: 'સ્ટોપ',
  CONCEALED: 'કન્સીલ્ડ',
  COCK: 'કોક',
  BIB: 'બિબ',
  PILLAR: 'પિલર',
  ANGLE: 'એંગલ',
  MIXER: 'મિક્સર',
  WALL: 'વોલ',
  SINK: 'સિંક',
  BASIN: 'બેસિન',
  SHOWER: 'શાવર',
  FAUCET: 'ફોસેટ',
  HEALTH: 'હેલ્થ',
  HOSE: 'હોસ',
  CONNECTION: 'કનેક્શન',
  TANK: 'ટાંકી',
  CISTERN: 'સિસ્ટર્ન',
  FLUSH: 'ફ્લશ',
  SEAT: 'સીટ',
  COVER: 'કવર',
  TAPE: 'ટેપ',
  TEFLON: 'ટેફ્લોન',
  SOLVENT: 'સોલ્વન્ટ',
  CEMENT: 'સિમેન્ટ',
  RUBBER: 'રબર',
  WASHER: 'વોશર',
  RING: 'રિંગ',
  SHIELD: 'શીલ્ડ',
  SCREW: 'સ્ક્રૂ',
  HOOK: 'હૂક',
  ROD: 'રોડ',
  HOLDER: 'હોલ્ડર',
  SOAP: 'સોપ',
  DISH: 'ડિશ',
  SHELF: 'શેલ્ફ',
  TOWEL: 'ટોવેલ',
  BAR: 'બાર',
  MIRROR: 'મિરર',
  NOZZLE: 'નોઝલ',
  SHOE: 'શૂ',
  CROSS: 'ક્રોસ',
  BODY: 'બોડી',
  HANDLE: 'હેન્ડલ',
  SPINDLE: 'સ્પિન્ડલ',
  FILTER: 'ફિલ્ટર',
  FLEXIBLE: 'ફ્લેક્સિબલ',
  DRAIN: 'ડ્રેઇન',
  GULLY: 'ગલી',
  MULTIFLOOR: 'મલ્ટી ફ્લોર',
  DOOR: 'ડોર',
  OVER: 'ઓવર',
  FLOW: 'ફ્લો',
  EXTENDER: 'એક્સ્ટેન્ડર',
  EXTENSION: 'એક્સ્ટેન્શન',
  PUMP: 'પંપ',
  MOTOR: 'મોટર',
  WATER: 'વોટર',
};

const HI_GLOSSARY = {
  PVC: 'पीवीसी',
  UPVC: 'यूपीवीसी',
  CPVC: 'सीपीवीसी',
  SWR: 'एसडब्ल्यूआर',
  PP: 'पीपी',
  PTMT: 'पीटीएमटी',
  BRASS: 'ब्रास',
  SS: 'एसएस',
  STEEL: 'स्टील',
  PLASTIC: 'प्लास्टिक',
  CHROME: 'क्रोम',
  BLACK: 'ब्लैक',
  WHITE: 'व्हाइट',
  BLUE: 'ब्लू',
  GREY: 'ग्रे',
  GRAY: 'ग्रे',
  HEAVY: 'हेवी',
  LIGHT: 'लाइट',
  PLAIN: 'प्लेन',
  THREADED: 'थ्रेडेड',
  LONG: 'लॉन्ग',
  SHORT: 'शॉर्ट',
  NON: 'नॉन',
  ISI: 'आईएसआई',
  BEND: 'बेंड',
  ELBOW: 'एल्बो',
  TEE: 'टी',
  SOCKET: 'सॉकेट',
  COUPLER: 'कपलर',
  BUSHING: 'बुशिंग',
  BUSH: 'बुश',
  REDUCER: 'रिड्यूसर',
  NIPPLE: 'निपल',
  UNION: 'यूनियन',
  PLUG: 'प्लग',
  CAP: 'कैप',
  FLANGE: 'फ्लैंज',
  COLLAR: 'कॉलर',
  ADAPTER: 'एडाप्टर',
  ADAPTOR: 'एडाप्टर',
  FTA: 'एफटीए',
  MTA: 'एमटीए',
  PIPE: 'पाइप',
  CLAMP: 'क्लैंप',
  TRAP: 'ट्रैप',
  FLOOR: 'फ्लोर',
  NAHANI: 'नहानी',
  JALI: 'जाली',
  VALVE: 'वाल्व',
  FOOT: 'फुट',
  BALL: 'बॉल',
  GATE: 'गेट',
  CHECK: 'चेक',
  NRV: 'एनआरवी',
  STOP: 'स्टॉप',
  CONCEALED: 'कंसील्ड',
  COCK: 'कॉक',
  BIB: 'बिब',
  PILLAR: 'पिलर',
  ANGLE: 'एंगल',
  MIXER: 'मिक्सर',
  WALL: 'वॉल',
  SINK: 'सिंक',
  BASIN: 'बेसिन',
  SHOWER: 'शावर',
  FAUCET: 'फॉसेट',
  HEALTH: 'हेल्थ',
  HOSE: 'होस',
  CONNECTION: 'कनेक्शन',
  TANK: 'टंकी',
  CISTERN: 'सिस्टर्न',
  FLUSH: 'फ्लश',
  SEAT: 'सीट',
  COVER: 'कवर',
  TAPE: 'टेप',
  TEFLON: 'टेफ्लॉन',
  SOLVENT: 'सॉल्वेंट',
  CEMENT: 'सीमेंट',
  WASHER: 'वॉशर',
  RING: 'रिंग',
  HOLDER: 'होल्डर',
  SOAP: 'सोप',
  DISH: 'डिश',
  SHELF: 'शेल्फ',
  TOWEL: 'टॉवल',
  BAR: 'बार',
  MIRROR: 'मिरर',
  DRAIN: 'ड्रेन',
  BODY: 'बॉडी',
  HANDLE: 'हैंडल',
  CROSS: 'क्रॉस',
  EXTENSION: 'एक्सटेंशन',
  FLEXIBLE: 'फ्लेक्सिबल',
};

// Protect bracket tags like [10kg], [6KG ISI], [FLIP] and plumbing sizes like 1'' X 0III'', 2½", 110mm
const PROTECT_TOKEN_RE =
  /\[[^\]]+\]|(?:\d+(?:\s*[-/]\s*\d+|\s+\d+\/\d+|\.\d+|[¼½¾⅛⅜⅝⅞]|I{1,3}(?=\s*(?:''|""|″|[""''′’]|[xX×]|\s|$)))?(?:\s*(?:''|""|″|[""''′’]|\b(?:mm|cm|ft|mtr|ltr|ml|kg|gm|inch|in)\b))(?:\s*[xX×]\s*\d+(?:\s*[-/]\s*\d+|\.\d+|[¼½¾⅛⅜⅝⅞]|I{1,3})?(?:\s*(?:''|""|″|[""''′’]|\b(?:mm|cm|ft|mtr|ltr|ml|kg|gm|inch|in)\b))?)*)|\b(?:[xX×])\b/gi;

const protectTechnicalTokens = (raw) => {
  const tokens = [];
  const masked = String(raw || '').replace(PROTECT_TOKEN_RE, (match) => {
    const idx = tokens.length;
    tokens.push(match);
    return `[[T${idx}]]`;
  });
  return { masked, tokens };
};

const restoreTechnicalTokens = (translated, tokens) => {
  let out = String(translated || '');
  tokens.forEach((tok, idx) => {
    const re = new RegExp(`\\[\\s*\\[\\s*[tT]\\s*${idx}\\s*\\]\\s*\\]`, 'g');
    out = out.replace(re, tok);
  });
  return out.replace(/\s+/g, ' ').trim();
};

const applyGlossaryFallback = (maskedText, targetLang) => {
  const dict = targetLang === 'hi' ? HI_GLOSSARY : GU_GLOSSARY;
  return maskedText
    .replace(/\b([A-Za-z]+)\b/g, (word) => {
      const upper = word.toUpperCase();
      return dict[upper] || word;
    })
    .replace(/\s+/g, ' ')
    .trim();
};

const fetchGoogleTranslate = async (text, targetLang) => {
  const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=en&tl=${encodeURIComponent(
    targetLang
  )}&dt=t&q=${encodeURIComponent(text)}`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5500);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: { 'User-Agent': 'Mozilla/5.0' },
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    if (Array.isArray(data) && Array.isArray(data[0])) {
      const joined = data[0].map((part) => (Array.isArray(part) ? part[0] : '')).join('');
      if (joined && joined.trim()) return joined.trim();
    }
    throw new Error('Empty translation response');
  } finally {
    clearTimeout(timer);
  }
};

/**
 * Translates an English wholesale product name to Gujarati ('gu') or Hindi ('hi'),
 * keeping plumbing sizes and bracket specs untouched.
 * Falls back cleanly to built-in plumbing glossary if the online service is unavailable.
 */
export async function translateProductName(rawName, targetLang = 'gu') {
  const name = String(rawName || '').trim().replace(/\s+/g, ' ');
  if (!name) return { text: '', source: 'empty' };
  const lang = targetLang === 'hi' ? 'hi' : 'gu';

  const { masked, tokens } = protectTechnicalTokens(name);

  // If the whole string was just technical tokens (rare), return original
  if (!/[A-Za-z]{2,}/.test(masked.replace(/\[\[T\d+\]\]/g, ''))) {
    return { text: name, source: 'unchanged' };
  }

  // Try free Google Translate first, keeping glossary for ultra-consistent fallback
  try {
    const remote = await fetchGoogleTranslate(masked, lang);
    const restored = restoreTechnicalTokens(remote, tokens);
    // Clean any leftover untranslated placeholder artifacts
    if (restored && !/\[\[T\d+\]\]/.test(restored)) {
      return { text: restored, source: 'online' };
    }
  } catch {
    // Fall through to offline glossary
  }

  const fallback = restoreTechnicalTokens(applyGlossaryFallback(masked, lang), tokens);
  return { text: fallback, source: 'glossary' };
}
