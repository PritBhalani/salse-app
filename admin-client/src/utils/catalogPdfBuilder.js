// Standard Company-Style A4 Product Catalog PDF Builder
// Pure HTML/CSS print-ready paginated A4 brochure generator with Logo Header & Page Watermark.

const DEFAULT_TERMS = [
  'All prices listed are wholesale dealer rates; GST extra as applicable unless specified.',
  'Prices and product specifications are subject to change without prior notice.',
  'Minimum order quantities and box packing standards apply on bulk dispatch.',
  'Goods once sold will not be taken back without prior written authorization.',
  'All disputes are subject to local jurisdiction only.',
];

export const DEFAULT_CATALOG_SETTINGS = {
  // Company Branding
  companyName: 'SHIVAM MARKETING',
  companyTagline: 'Bath Accessories & Wholesale Supplier',
  catalogTitle: 'PRODUCT CATALOG',
  catalogEdition: `Edition ${new Date().getFullYear()}`,
  phone: '',
  email: '',
  website: '',
  address: '',
  gstin: '',
  logoUrl: '', // Empty => uses default /logo.png resolved against origin

  // Theme
  primaryColor: '#C8231D', // Matches SM Bath Accessories diamond red
  secondaryColor: '#111827', // Matches SM Bath Accessories charcoal black

  // Watermark
  watermarkEnabled: true,
  watermarkStyle: 'LOGO_AND_TEXT', // 'LOGO_AND_TEXT' | 'LOGO_ONLY' | 'TEXT_ONLY'
  watermarkText: 'SHIVAM MARKETING',
  watermarkOpacity: 0.07, // 0.03 to 0.25
  watermarkAngle: -30, // 0 or -30

  // Structure & Layout
  layout: 'GRID_2', // 'GRID_2' | 'GRID_3' | 'TABLE'
  includeCoverPage: true,
  includeIndexPage: true,
  includeBackPage: true,
  groupByCategory: true,
  pageBreakPerCategory: false,
  headerSubtitle: 'Official Wholesale Price & Product Guide',

  // Visibility Toggles
  showPrices: true,
  showGst: true,
  showSku: true,
  showBoxQty: true,
  showBrand: true,
  showDescription: true,
  showStockStatus: false,
  showVariants: true,
  excludeOutOfStock: false,

  // Footer & Terms
  footerNote: 'Confidential — For Authorized Dealers & Business Partners Only',
  termsText: DEFAULT_TERMS.join('\n'),
};

export const escapeHtml = (value) => {
  if (value === null || value === undefined) return '';
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
};

export const resolveAbsoluteUrl = (rawUrl) => {
  if (!rawUrl || typeof rawUrl !== 'string') return '';
  const trimmed = rawUrl.trim();
  if (!trimmed) return '';
  if (/^(https?:|data:image\/)/i.test(trimmed)) return trimmed;
  if (typeof window !== 'undefined' && window.location?.origin) {
    return `${window.location.origin}${trimmed.startsWith('/') ? '' : '/'}${trimmed}`;
  }
  return trimmed;
};

const safeCssColor = (val, fallback) => {
  const s = String(val || '').trim();
  return /^#[0-9a-fA-F]{3,8}$/.test(s) ? s : fallback;
};

const formatCurrency = (amount) => {
  const num = Number(amount);
  if (!Number.isFinite(num)) return '0';
  return num.toLocaleString('en-IN', {
    maximumFractionDigits: num % 1 === 0 ? 0 : 2,
  });
};

const normalizeKey = (val) => String(val || '').trim().replace(/\s+/g, ' ').toLowerCase();

const getPriceDisplay = (product) => {
  const hasVars = product.hasVariants && Array.isArray(product.variants) && product.variants.length > 0;
  if (!hasVars) {
    return `₹${formatCurrency(product.basePrice)}`;
  }
  const prices = product.variants
    .map((v) => Number(v.basePrice))
    .filter((n) => Number.isFinite(n));
  if (prices.length === 0) return `₹${formatCurrency(product.basePrice)}`;
  const min = Math.min(...prices);
  const max = Math.max(...prices);
  return min === max ? `₹${formatCurrency(min)}` : `₹${formatCurrency(min)} – ₹${formatCurrency(max)}`;
};

const PLACEHOLDER_SVG = `data:image/svg+xml;utf8,${encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" width="240" height="240" viewBox="0 0 240 240" fill="none">
    <rect width="240" height="240" fill="#F8FAFC"/>
    <rect x="70" y="62" width="100" height="100" rx="12" stroke="#CBD5E1" stroke-width="5" fill="#F1F5F9"/>
    <circle cx="102" cy="96" r="10" fill="#CBD5E1"/>
    <path d="M78 144L108 112L130 134L146 118L162 144" stroke="#94A3B8" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>
    <text x="120" y="192" text-anchor="middle" font-family="Arial, sans-serif" font-size="13" font-weight="600" fill="#94A3B8">NO IMAGE</text>
  </svg>`
)}`;

const getEffectiveLogoUrl = (settings) => {
  const custom = settings.logoUrl && settings.logoUrl.trim();
  if (custom) return resolveAbsoluteUrl(custom);
  return resolveAbsoluteUrl('/logo.png');
};

/**
 * Filter & sort products for the catalog based on modal selections.
 */
export const prepareCatalogProducts = (products, settings, filterOptions = {}) => {
  const {
    selectedCategories = null, // Array of normalized category keys, or null for ALL
    selectedBrands = null, // Array of normalized brand keys (or '__unbranded__'), or null for ALL
    selectedBrand = 'ALL', // Legacy single-brand fallback
    searchQuery = '',
  } = filterOptions;

  const q = normalizeKey(searchQuery);

  let filtered = (Array.isArray(products) ? products : []).filter((p) => {
    if (p.isActive === false) return false;
    if (settings.excludeOutOfStock && p.isOutOfStock) return false;
    if (selectedCategories && Array.isArray(selectedCategories)) {
      if (!selectedCategories.includes(normalizeKey(p.category))) return false;
    }
    if (selectedBrands && Array.isArray(selectedBrands)) {
      const bKey = normalizeKey(p.brand) || '__unbranded__';
      if (!selectedBrands.includes(bKey)) return false;
    } else if (selectedBrand && selectedBrand !== 'ALL') {
      if (normalizeKey(p.brand) !== normalizeKey(selectedBrand)) return false;
    }
    if (q) {
      const hay = `${p.name || ''} ${p.brand || ''} ${p.sku || ''} ${p.category || ''}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  if (settings.groupByCategory) {
    filtered = [...filtered].sort((a, b) => {
      const catCmp = String(a.category || 'General').localeCompare(String(b.category || 'General'));
      if (catCmp !== 0) return catCmp;
      const brandCmp = String(a.brand || '').localeCompare(String(b.brand || ''));
      if (brandCmp !== 0) return brandCmp;
      return String(a.name || '').localeCompare(String(b.name || ''));
    });
  } else {
    filtered = [...filtered].sort((a, b) => String(a.name || '').localeCompare(String(b.name || '')));
  }

  return filtered;
};

// Exact A4 usable content area height:
// 297mm - header(20mm) - accentBar(1.4mm) - footer(12mm) - pageBodyPad(4.5mm + 4mm = 8.5mm) = 255.1mm
const CONTENT_AREA_HEIGHT_MM = 251; // Keeps clean safety cushion above footer
const CATEGORY_BANNER_HEIGHT_MM = 12; // ~8.8mm banner + 3mm flex gap
const GRID_ROW_GAP_MM = 3;

const estimateGridCardRowHeight = (item, layout, settings) => {
  const hasVars =
    settings.showVariants &&
    item.hasVariants &&
    Array.isArray(item.variants) &&
    item.variants.length > 0;
  const varCount = hasVars ? Math.min(item.variants.length, 6) : 0;
  const extraVars = hasVars && item.variants.length > 6;
  const nameLen = String(item.name || '').trim().length;
  const hasSku = Boolean(settings.showSku && item.sku);
  const hasDesc = Boolean(settings.showDescription && item.description);
  const hasFooter = Boolean(
    settings.showPrices || settings.showBoxQty
  );

  if (layout === 'GRID_3') {
    // Image(34mm) + body pad/border(4.6mm)
    let h = 38.6;
    // Name: 1 line (~2.8mm) or 2 lines (~5.6mm)
    h += nameLen > 22 ? 5.6 : 2.8;
    // SKU
    if (hasSku) h += 3.3;
    // Description
    if (hasDesc) h += String(item.description).length > 36 ? 6.2 : 3.8;
    // Variant chips (~2 chips per row, max 6 shown)
    if (varCount > 0) {
      const chipRows = Math.ceil((varCount + (extraVars ? 1 : 0)) / 2);
      h += 1 + chipRows * 4.2;
    }
    // Footer row (wraps to 2 lines in narrow 3-col cards when price + pills are shown)
    if (hasFooter) {
      const pillsCount = (settings.showBoxQty ? 1 : 0) + (settings.showPrices && settings.showGst ? 1 : 0);
      h += settings.showPrices && pillsCount >= 1 ? 8.6 : 5.4;
    }
    return h;
  }

  // GRID_2: Image(35mm) + body pad/border(4.6mm)
  let h = 39.6;
  // Name: 1 line (~3.2mm) or 2 lines (~6.3mm)
  h += nameLen > 34 ? 6.3 : 3.2;
  // SKU
  if (hasSku) h += 3.5;
  // Description
  if (hasDesc) h += String(item.description).length > 52 ? 6.4 : 4.0;
  // Variant mini-table
  if (varCount > 0) {
    h += 5.0 + varCount * 4.2 + (extraVars ? 3.2 : 0);
  }
  // Footer row (price + box + GST fits on 1 line in 2-col cards)
  if (hasFooter) h += 6.2;
  return h;
};

// ---------------------------------------------------------------------------
// Smart Size Extraction & Product Grouping (for GROUPED_PRICE_LIST layout)
// Recognizes Indian wholesale notations: 0I/0II/0III (=¼/½/¾), ½/¼/¾, 1/2,
// compound "1'' X 0III''", metric "110mm x 75mm", quotes '', ", trailing sizes.
// ---------------------------------------------------------------------------
const QUOTE_CHARS = `(?:''|""|″|′′|[""''′’])`;
const UNIT_TOKENS = `(?:[iI][nN][cC][hH](?:[eE][sS])?|[mM][mM]|[cC][mM]|[fF][tT]|[mM][tT][rR]|[lL][tT][rR]|[mM][lL]|[kK][gG]|[gG][mM]|[iI][nN])`;
// Single numeric size atom — careful: Roman I/II/III only matches immediately before a quote or end/x
const SIZE_ATOM = `(?:\\d+(?:\\s*[-/]\\s*\\d+|\\s+\\d+\\/\\d+|\\.\\d+|[¼½¾⅛⅜⅝⅞]|I{1,3}(?=\\s*(?:${QUOTE_CHARS}|[xX×]|$)))?(?:\\s*${QUOTE_CHARS}|\\s*${UNIT_TOKENS}\\b)?|[¼½¾⅛⅜⅝⅞](?:\\s*${QUOTE_CHARS})?)`;

const LEADING_COMPOUND_RE = new RegExp(
  `^(${SIZE_ATOM}(?:\\s*[xX×]\\s*${SIZE_ATOM})+)\\s*[-–:]?\\s+(.+)$`
);
const LEADING_SINGLE_RE = new RegExp(
  `^(${SIZE_ATOM})\\s*[-–:]?\\s+(.+)$`
);
const TRAILING_SIZE_RE = new RegExp(
  `^(.+?)\\s*(?:[-–]\\s*|\\(\\s*)(${SIZE_ATOM}(?:\\s*[xX×]\\s*${SIZE_ATOM})*)\\s*\\)?$`
);

const cleanBaseName = (raw) =>
  String(raw || '')
    .replace(/\s+/g, ' ')
    .replace(/^[-–:,\s]+|[-–:,\s]+$/g, '')
    .trim();

const normalizeBaseGroupKey = (name) =>
  cleanBaseName(name)
    .toUpperCase()
    .replace(/[""''′’]/g, '"')
    .replace(/\s+/g, ' ');

const hasExplicitSizeMarker = (token) => {
  const t = String(token || '').trim();
  if (!t) return false;
  if (/[xX×"''′’”¼½¾⅛⅜⅝⅞\/]/.test(t)) return true;
  if (new RegExp(`(?:\\d|\\s)${UNIT_TOKENS}\\b`, 'i').test(t)) return true;
  if (/\dI{1,3}\b/.test(t)) return true;
  return false;
};

/**
 * Splits a product name into { baseName, sizeLabel } for grouping.
 * Keeps spec tags like [10kg] / [6KG ISI] inside baseName so different grades never merge.
 */
export const extractProductSizeAndBase = (rawName) => {
  const name = String(rawName || '').trim().replace(/\s+/g, ' ');
  if (!name) return { baseName: 'Product', sizeLabel: '' };

  // 1. Leading compound size: e.g. "1'' X 0III'' PP BLACK BUSHING"
  let m = name.match(LEADING_COMPOUND_RE);
  if (m && cleanBaseName(m[2]).length >= 2) {
    return {
      sizeLabel: m[1].trim(),
      baseName: cleanBaseName(m[2]),
    };
  }

  // 2. Leading single size: e.g. '2" PVC NON ISI BEND [10kg]', '110mm SWR PIPE'
  // Only accept single leading token if it has an explicit size marker (quote/fraction/unit/I-notation)
  m = name.match(LEADING_SINGLE_RE);
  if (m && hasExplicitSizeMarker(m[1]) && cleanBaseName(m[2]).length >= 2) {
    return {
      sizeLabel: m[1].trim(),
      baseName: cleanBaseName(m[2]),
    };
  }

  // 3. Trailing size after dash or inside parentheses: e.g. 'FLOOR TRAP (4")', 'BIB COCK - 15mm'
  m = name.match(TRAILING_SIZE_RE);
  if (m && hasExplicitSizeMarker(m[2]) && cleanBaseName(m[1]).length >= 2) {
    return {
      sizeLabel: m[2].trim(),
      baseName: cleanBaseName(m[1]),
    };
  }

  return { baseName: name, sizeLabel: '' };
};

const parseSingleSizeValue = (part) => {
  const s = String(part || '')
    .trim()
    .replace(/[""''′’”]/g, '')
    .replace(/¼/g, ' 0.25')
    .replace(/½/g, ' 0.5')
    .replace(/¾/g, ' 0.75')
    .replace(/⅛/g, ' 0.125')
    .replace(/⅜/g, ' 0.375')
    .replace(/⅝/g, ' 0.625')
    .replace(/⅞/g, ' 0.875')
    .trim();

  // Roman plumbing fraction: 0III = 0.75, 1II = 1.5, 2I = 2.25
  const romanMatch = s.match(/^(\d+)(I{1,3})\b/);
  if (romanMatch) {
    return parseFloat(romanMatch[1]) + romanMatch[2].length * 0.25;
  }

  // Mixed fraction: "1-1/2" or "1 1/2"
  const mixedMatch = s.match(/^(\d+)\s*[-\s]\s*(\d+)\s*\/\s*(\d+)/);
  if (mixedMatch && Number(mixedMatch[3]) !== 0) {
    return parseFloat(mixedMatch[1]) + parseFloat(mixedMatch[2]) / parseFloat(mixedMatch[3]);
  }

  // Simple fraction: "1/2", "3/4"
  const fracMatch = s.match(/^(\d+)\s*\/\s*(\d+)/);
  if (fracMatch && Number(fracMatch[2]) !== 0) {
    return parseFloat(fracMatch[1]) / parseFloat(fracMatch[2]);
  }

  // Decimal or integer + optional unicode fraction offset ("2 0.5" from "2½")
  const numPlusFrac = s.match(/^(\d+(?:\.\d+)?)\s+(0\.\d+)/);
  if (numPlusFrac) {
    return parseFloat(numPlusFrac[1]) + parseFloat(numPlusFrac[2]);
  }

  const numMatch = s.match(/^(\d+(?:\.\d+)?)/);
  if (numMatch) {
    return parseFloat(numMatch[1]);
  }

  return Number.POSITIVE_INFINITY;
};

export const compareSizeLabels = (a, b) => {
  const partsA = String(a || '').split(/\s*[xX×]\s*/);
  const partsB = String(b || '').split(/\s*[xX×]\s*/);
  const len = Math.max(partsA.length, partsB.length);
  for (let i = 0; i < len; i++) {
    const va = i < partsA.length ? parseSingleSizeValue(partsA[i]) : -1;
    const vb = i < partsB.length ? parseSingleSizeValue(partsB[i]) : -1;
    if (va !== vb) return va - vb;
  }
  return String(a || '').localeCompare(String(b || ''));
};

/**
 * Groups sibling products (different sizes of the same product) into one card with 1 common photo.
 * Also expands products that already have variants[] into size rows.
 */
export const groupProductsForPriceList = (products) => {
  const groupsMap = new Map();

  for (const p of products) {
    const brand = String(p.brand || '').trim();
    const category = String(p.category || 'Uncategorized').trim() || 'Uncategorized';
    const uom = String(p.uom || 'Pcs').trim() || 'Pcs';
    const hasVars = p.hasVariants && Array.isArray(p.variants) && p.variants.length > 0;

    if (hasVars) {
      const groupKey = `${normalizeKey(category)}||${normalizeKey(brand)}||${normalizeBaseGroupKey(p.name)}`;
      if (!groupsMap.has(groupKey)) {
        groupsMap.set(groupKey, {
          baseName: cleanBaseName(p.name),
          brand,
          category,
          uom,
          gstPercentage: p.gstPercentage ?? 18,
          imageUrl: p.imageUrl || '',
          rows: [],
        });
      }
      const g = groupsMap.get(groupKey);
      if (!g.imageUrl && p.imageUrl) g.imageUrl = p.imageUrl;
      for (const v of p.variants) {
        g.rows.push({
          size: String(v.size || 'Standard').trim(),
          basePrice: v.basePrice,
          boxQuantity: v.boxQuantity || p.boxQuantity || 1,
          sku: v.sku || p.sku || '',
          isOutOfStock: Boolean(v.isOutOfStock || p.isOutOfStock),
          uom,
        });
      }
      continue;
    }

    const { baseName, sizeLabel } = extractProductSizeAndBase(p.name);
    const groupKey = `${normalizeKey(category)}||${normalizeKey(brand)}||${normalizeBaseGroupKey(baseName)}`;

    if (!groupsMap.has(groupKey)) {
      groupsMap.set(groupKey, {
        baseName,
        brand,
        category,
        uom,
        gstPercentage: p.gstPercentage ?? 18,
        imageUrl: p.imageUrl || '',
        rows: [],
      });
    }
    const g = groupsMap.get(groupKey);
    if (!g.imageUrl && p.imageUrl) g.imageUrl = p.imageUrl;
    g.rows.push({
      size: sizeLabel || 'Standard',
      basePrice: p.basePrice,
      boxQuantity: p.boxQuantity || 1,
      sku: p.sku || '',
      isOutOfStock: Boolean(p.isOutOfStock),
      uom,
    });
  }

  return Array.from(groupsMap.values())
    .map((g) => ({
      ...g,
      rows: g.rows.sort((a, b) => compareSizeLabels(a.size, b.size)),
    }))
    .sort((a, b) => {
      const brandCmp = a.brand.localeCompare(b.brand);
      if (brandCmp !== 0) return brandCmp;
      return a.baseName.localeCompare(b.baseName);
    });
};

const getGroupedSubCols = (settings) => {
  // Use 2 side-by-side size columns when Box Qty or SKU is shown; 3 when ultra-compact (Size + Rate)
  if (settings.showBoxQty || settings.showSku) return 2;
  return 3;
};

const estimateGroupedCardHeight = (group, settings) => {
  const subCols = getGroupedSubCols(settings);
  const dataRows = Math.max(1, Math.ceil(group.rows.length / subCols));
  const rowHeightMm = settings.showSku ? 5.6 : 4.25;
  const headerMm = 5.4;
  const tableHeaderMm = 4.0;
  const padBorderMm = 2.4;
  const total = padBorderMm + headerMm + tableHeaderMm + dataRows * rowHeightMm;
  return Math.max(20.5, total);
};

const GROUPED_CARD_GAP_MM = 2.1;

const estimateTableRowHeight = (item, settings) => {
  const hasVars =
    settings.showVariants &&
    item.hasVariants &&
    Array.isArray(item.variants) &&
    item.variants.length > 0;
  let h = 14.5; // Base thumbnail(11mm) + padding
  if (settings.showDescription && item.description) h += 4;
  if (hasVars) {
    const varRows = Math.ceil(Math.min(item.variants.length, 12) / 2);
    h += varRows * 4.1;
  }
  return h;
};

const INDEX_ROWS_PER_PAGE = 16;

/**
 * Paginate products into exact A4 content pages with accurate height accounting.
 * Returns { contentPages, categoryIndex, indexPageCount, totalPages, uniqueBrandCount, brandNames }
 */
export const paginateCatalog = (products, settings) => {
  const layout = settings.layout || 'GRID_2';
  const groupByCategory = Boolean(settings.groupByCategory);
  const pageBreakPerCategory = Boolean(groupByCategory && settings.pageBreakPerCategory);

  // Build ordered segments of categories (or single flat list)
  const segments = [];
  if (groupByCategory) {
    const map = new Map();
    for (const p of products) {
      const label = String(p.category || 'Uncategorized').trim() || 'Uncategorized';
      const key = normalizeKey(label);
      if (!map.has(key)) map.set(key, { name: label, items: [] });
      map.get(key).items.push(p);
    }
    for (const seg of map.values()) {
      segments.push(seg);
    }
  } else if (products.length > 0) {
    segments.push({ name: null, items: products });
  }

  const contentPages = [];
  const categoryStartMap = new Map(); // category name -> 1-based content page index

  const createEmptyPage = (primaryCategory) => ({
    primaryCategory: primaryCategory || 'All Products',
    blocks: [], // [{ type: 'CATEGORY', name, count } | { type: 'ITEMS', items: [...] }]
    usedHeight: 0,
  });

  let currentPage = null;

  const flushPage = () => {
    if (currentPage && currentPage.blocks.length > 0) {
      contentPages.push(currentPage);
    }
    currentPage = null;
  };

  for (const segment of segments) {
    const segName = segment.name;
    const segItems = segment.items;
    if (segItems.length === 0) continue;

    if (pageBreakPerCategory && currentPage) {
      flushPage();
    }

    if (layout === 'GROUPED_PRICE_LIST') {
      const groups = groupProductsForPriceList(segItems);
      const firstCardMm = estimateGroupedCardHeight(groups[0], settings);
      const neededToStart = (segName ? CATEGORY_BANNER_HEIGHT_MM : 0) + firstCardMm;

      if (!currentPage || currentPage.usedHeight + neededToStart > CONTENT_AREA_HEIGHT_MM) {
        flushPage();
        currentPage = createEmptyPage(segName);
      }

      if (segName) {
        const catBrands = Array.from(
          new Set(segItems.map((it) => String(it.brand || '').trim()).filter(Boolean))
        ).sort((a, b) => a.localeCompare(b));
        categoryStartMap.set(segName, {
          name: segName,
          count: segItems.length,
          brands: catBrands,
          contentPageIndex: contentPages.length,
        });
        currentPage.blocks.push({ type: 'CATEGORY', name: segName, count: segItems.length });
        currentPage.usedHeight += CATEGORY_BANNER_HEIGHT_MM;
      }

      let groupedBlock = { type: 'GROUPED_LIST', groups: [] };
      currentPage.blocks.push(groupedBlock);

      for (const group of groups) {
        const gapMm = groupedBlock.groups.length > 0 ? GROUPED_CARD_GAP_MM : 0;
        const cardMm = estimateGroupedCardHeight(group, settings);
        if (
          groupedBlock.groups.length > 0 &&
          currentPage.usedHeight + gapMm + cardMm > CONTENT_AREA_HEIGHT_MM
        ) {
          flushPage();
          currentPage = createEmptyPage(segName);
          if (segName) {
            currentPage.blocks.push({
              type: 'CATEGORY',
              name: `${segName} (contd.)`,
              count: segItems.length,
              isContd: true,
            });
            currentPage.usedHeight += CATEGORY_BANNER_HEIGHT_MM;
          }
          groupedBlock = { type: 'GROUPED_LIST', groups: [] };
          currentPage.blocks.push(groupedBlock);
          groupedBlock.groups.push(group);
          currentPage.usedHeight += cardMm;
          continue;
        }
        groupedBlock.groups.push(group);
        currentPage.usedHeight += gapMm + cardMm;
      }
      continue;
    }

    const colCount = layout === 'GRID_3' ? 3 : layout === 'GRID_2' ? 2 : 1;
    const firstBatchSize = Math.min(colCount, segItems.length);
    const firstBatchHeight =
      layout === 'TABLE'
        ? 8 + estimateTableRowHeight(segItems[0], settings) // header + first row
        : Math.max(...segItems.slice(0, firstBatchSize).map((it) => estimateGridCardRowHeight(it, layout, settings)));

    const neededToStart = (segName ? CATEGORY_BANNER_HEIGHT_MM : 0) + firstBatchHeight;

    if (!currentPage || currentPage.usedHeight + neededToStart > CONTENT_AREA_HEIGHT_MM) {
      flushPage();
      currentPage = createEmptyPage(segName);
    }

    if (segName) {
      const catBrands = Array.from(
        new Set(segItems.map((it) => String(it.brand || '').trim()).filter(Boolean))
      ).sort((a, b) => a.localeCompare(b));
      categoryStartMap.set(segName, {
        name: segName,
        count: segItems.length,
        brands: catBrands,
        contentPageIndex: contentPages.length, // 0-based index into contentPages
      });

      currentPage.blocks.push({ type: 'CATEGORY', name: segName, count: segItems.length });
      currentPage.usedHeight += CATEGORY_BANNER_HEIGHT_MM;
    }

    if (layout === 'TABLE') {
      let tableBlock = { type: 'TABLE', items: [] };
      const tableHeaderMm = 8.5;
      currentPage.blocks.push(tableBlock);
      currentPage.usedHeight += tableHeaderMm;

      for (const item of segItems) {
        const rowMm = estimateTableRowHeight(item, settings);
        if (
          tableBlock.items.length > 0 &&
          currentPage.usedHeight + rowMm > CONTENT_AREA_HEIGHT_MM
        ) {
          flushPage();
          currentPage = createEmptyPage(segName);
          if (segName) {
            currentPage.blocks.push({
              type: 'CATEGORY',
              name: `${segName} (contd.)`,
              count: segItems.length,
              isContd: true,
            });
            currentPage.usedHeight += CATEGORY_BANNER_HEIGHT_MM;
          }
          tableBlock = { type: 'TABLE', items: [] };
          currentPage.blocks.push(tableBlock);
          currentPage.usedHeight += tableHeaderMm;
        }
        tableBlock.items.push(item);
        currentPage.usedHeight += rowMm;
      }
    } else {
      // Grid row-by-row packing (2 or 3 cards per row)
      let gridBlock = { type: 'GRID', cols: colCount, items: [] };
      currentPage.blocks.push(gridBlock);

      for (let i = 0; i < segItems.length; i += colCount) {
        const rowItems = segItems.slice(i, i + colCount);
        const gapBeforeRow = gridBlock.items.length > 0 ? GRID_ROW_GAP_MM : 0;
        const rowMm =
          gapBeforeRow +
          Math.max(...rowItems.map((it) => estimateGridCardRowHeight(it, layout, settings)));

        if (
          gridBlock.items.length > 0 &&
          currentPage.usedHeight + rowMm > CONTENT_AREA_HEIGHT_MM
        ) {
          flushPage();
          currentPage = createEmptyPage(segName);
          if (segName) {
            currentPage.blocks.push({
              type: 'CATEGORY',
              name: `${segName} (contd.)`,
              count: segItems.length,
              isContd: true,
            });
            currentPage.usedHeight += CATEGORY_BANNER_HEIGHT_MM;
          }
          gridBlock = { type: 'GRID', cols: colCount, items: [] };
          currentPage.blocks.push(gridBlock);
          gridBlock.items.push(...rowItems);
          currentPage.usedHeight += Math.max(
            ...rowItems.map((it) => estimateGridCardRowHeight(it, layout, settings))
          );
          continue;
        }

        gridBlock.items.push(...rowItems);
        currentPage.usedHeight += rowMm;
      }
    }
  }

  flushPage();

  const rawCategoryIndex = Array.from(categoryStartMap.values());
  const useIndexPage = Boolean(settings.includeIndexPage && rawCategoryIndex.length > 0);
  const coverCount = settings.includeCoverPage ? 1 : 0;
  const indexPageCount = useIndexPage ? Math.ceil(rawCategoryIndex.length / INDEX_ROWS_PER_PAGE) : 0;
  const backCount = settings.includeBackPage ? 1 : 0;
  const contentStartPageNum = coverCount + indexPageCount + 1;

  // Assign final exact PDF page numbers accounting for Cover + Index page(s)
  const categoryIndex = rawCategoryIndex.map((entry, idx) => ({
    ...entry,
    serial: idx + 1,
    pageNumber: contentStartPageNum + entry.contentPageIndex,
  }));

  const brandNames = Array.from(
    new Set(products.map((p) => String(p.brand || '').trim()).filter(Boolean))
  ).sort((a, b) => a.localeCompare(b));

  const totalPages = coverCount + indexPageCount + Math.max(1, contentPages.length) + backCount;

  return {
    contentPages,
    categoryIndex,
    indexPageCount,
    contentStartPageNum,
    totalPages,
    uniqueBrandCount: brandNames.length,
    brandNames,
  };
};

const renderWatermarkHtml = (settings, logoUrl) => {
  if (!settings.watermarkEnabled) return '';
  const style = settings.watermarkStyle || 'LOGO_AND_TEXT';
  const text = escapeHtml(settings.watermarkText || settings.companyName || 'SHIVAM MARKETING');
  const opacity = Math.max(0.02, Math.min(0.3, Number(settings.watermarkOpacity) || 0.07));
  const angle = Number.isFinite(Number(settings.watermarkAngle)) ? Number(settings.watermarkAngle) : -30;

  return `
    <div class="wm-layer" style="opacity: ${opacity};">
      <div class="wm-inner" style="transform: rotate(${angle}deg);">
        ${
          style === 'LOGO_ONLY' || style === 'LOGO_AND_TEXT'
            ? `<img class="wm-logo" src="${escapeHtml(logoUrl)}" alt="" onerror="this.style.display='none'" />`
            : ''
        }
        ${
          style === 'TEXT_ONLY' || style === 'LOGO_AND_TEXT'
            ? `<div class="wm-text">${text}</div>`
            : ''
        }
      </div>
    </div>
  `;
};

const renderHeaderHtml = (settings, logoUrl, categoryLabel) => `
  <header class="page-header">
    <div class="ph-left">
      <div class="ph-logo-wrap">
        <img src="${escapeHtml(logoUrl)}" alt="${escapeHtml(settings.companyName)}" onerror="this.style.display='none'" />
      </div>
      <div class="ph-brand">
        <div class="ph-company">${escapeHtml(settings.companyName)}</div>
        <div class="ph-tagline">${escapeHtml(settings.companyTagline)}</div>
      </div>
    </div>
    <div class="ph-right">
      <div class="ph-cat-badge">${escapeHtml(categoryLabel || settings.catalogTitle)}</div>
      <div class="ph-edition">${escapeHtml(settings.catalogTitle)}${settings.catalogEdition ? ` · ${escapeHtml(settings.catalogEdition)}` : ''}</div>
    </div>
  </header>
  <div class="ph-accent-bar">
    <div class="ph-accent-red"></div>
    <div class="ph-accent-dark"></div>
  </div>
`;

const renderFooterHtml = (settings, pageNum, totalPages) => {
  const contactParts = [];
  if (settings.phone) contactParts.push(`Tel: ${escapeHtml(settings.phone)}`);
  if (settings.email) contactParts.push(escapeHtml(settings.email));
  if (settings.website) contactParts.push(escapeHtml(settings.website));
  if (contactParts.length === 0 && settings.footerNote) {
    contactParts.push(escapeHtml(settings.footerNote));
  }

  return `
    <footer class="page-footer">
      <div class="pf-left">
        <span class="pf-company">${escapeHtml(settings.companyName)}</span>
        ${contactParts.length > 0 ? `<span class="pf-sep">|</span><span class="pf-meta">${contactParts.join(' · ')}</span>` : ''}
      </div>
      <div class="pf-right">
        Page <strong>${pageNum}</strong> of <strong>${totalPages}</strong>
      </div>
    </footer>
  `;
};

const renderProductCardHtml = (item, settings, isThreeCol) => {
  const imgSrc = item.imageUrl ? resolveAbsoluteUrl(item.imageUrl) : PLACEHOLDER_SVG;
  const hasVars =
    settings.showVariants &&
    item.hasVariants &&
    Array.isArray(item.variants) &&
    item.variants.length > 0;
  const uom = escapeHtml(item.uom || 'Pcs');
  const boxQty = item.boxQuantity || 1;
  const maxShownVars = isThreeCol ? 6 : 6;
  const extraVars = hasVars ? Math.max(0, item.variants.length - maxShownVars) : 0;
  const displayedVars = hasVars ? item.variants.slice(0, maxShownVars) : [];

  const priceHtml = settings.showPrices
    ? `<div class="pc-price">${getPriceDisplay(item)}<span class="pc-uom">/${uom}</span></div>`
    : '';

  const gstHtml =
    settings.showPrices && settings.showGst
      ? `<span class="pc-meta-pill">GST ${Number(item.gstPercentage ?? 18)}%</span>`
      : '';

  const boxHtml = settings.showBoxQty
    ? `<span class="pc-meta-pill">Box: ${boxQty} ${uom}</span>`
    : '';

  const stockHtml = settings.showStockStatus
    ? `<span class="pc-stock ${item.isOutOfStock ? 'out' : 'in'}">${item.isOutOfStock ? 'Out of Stock' : 'In Stock'}</span>`
    : '';

  let variantsHtml = '';
  if (hasVars) {
    if (isThreeCol) {
      variantsHtml = `
        <div class="pc-var-chips">
          ${displayedVars
            .map(
              (v) =>
                `<span class="pc-var-chip">${escapeHtml(v.size)}${
                  settings.showPrices ? ` · ₹${formatCurrency(v.basePrice)}` : ''
                }</span>`
            )
            .join('')}
          ${extraVars > 0 ? `<span class="pc-var-chip more">+${extraVars} more</span>` : ''}
        </div>
      `;
    } else {
      variantsHtml = `
        <table class="pc-var-table">
          <thead>
            <tr>
              <th>Size / Variant</th>
              ${settings.showBoxQty ? '<th class="num">Box</th>' : ''}
              ${settings.showPrices ? '<th class="num">Rate (₹)</th>' : ''}
            </tr>
          </thead>
          <tbody>
            ${displayedVars
              .map(
                (v) => `
                  <tr>
                    <td>${escapeHtml(v.size)}</td>
                    ${settings.showBoxQty ? `<td class="num">${v.boxQuantity || boxQty}</td>` : ''}
                    ${settings.showPrices ? `<td class="num price">₹${formatCurrency(v.basePrice)}</td>` : ''}
                  </tr>
                `
              )
              .join('')}
          </tbody>
        </table>
        ${extraVars > 0 ? `<div class="pc-var-more">+${extraVars} additional size(s) available on request</div>` : ''}
      `;
    }
  }

  return `
    <article class="product-card ${isThreeCol ? 'cols-3' : 'cols-2'}">
      <div class="pc-img-box">
        ${settings.showBrand && item.brand ? `<span class="pc-brand-badge">${escapeHtml(item.brand)}</span>` : ''}
        ${stockHtml}
        <img src="${escapeHtml(imgSrc)}" alt="${escapeHtml(item.name)}" onerror="this.onerror=null;this.src='${PLACEHOLDER_SVG}'" />
      </div>
      <div class="pc-body">
        <div class="pc-name">${escapeHtml(item.name)}</div>
        ${settings.showSku && item.sku ? `<div class="pc-sku">SKU: ${escapeHtml(item.sku)}</div>` : ''}
        ${settings.showDescription && item.description ? `<div class="pc-desc">${escapeHtml(item.description)}</div>` : ''}
        ${variantsHtml}
        <div class="pc-footer-row">
          ${priceHtml}
          <div class="pc-meta-pills">
            ${boxHtml}
            ${gstHtml}
          </div>
        </div>
      </div>
    </article>
  `;
};

const renderGroupedPriceListBlockHtml = (groups, settings) => {
  const showPrice = settings.showPrices;
  const showBox = settings.showBoxQty;
  const showSku = settings.showSku;
  const showBrand = settings.showBrand;
  const showGst = settings.showPrices && settings.showGst;
  const showStock = settings.showStockStatus;
  const subCols = getGroupedSubCols(settings);

  return `
    <div class="gpl-list">
      ${groups
        .map((group) => {
          const imgSrc = group.imageUrl ? resolveAbsoluteUrl(group.imageUrl) : PLACEHOLDER_SVG;
          const totalRows = group.rows.length;
          const rowPairsCount = Math.ceil(totalRows / subCols);

          // Build multi-column header cells
          let theadCols = '';
          for (let c = 0; c < subCols; c++) {
            theadCols += `
              <th class="gpl-th-size${c > 0 ? ' gpl-col-sep' : ''}">Size</th>
              ${showBox ? '<th class="gpl-th-box">Box</th>' : ''}
              ${showPrice ? '<th class="gpl-th-rate">Rate (₹)</th>' : ''}
            `;
          }

          // Fill row-major across subCols so reading left-to-right shows sorted sizes
          let tbodyRows = '';
          for (let r = 0; r < rowPairsCount; r++) {
            let cells = '';
            for (let c = 0; c < subCols; c++) {
              const entry = group.rows[r * subCols + c];
              if (!entry) {
                const span = 1 + (showBox ? 1 : 0) + (showPrice ? 1 : 0);
                cells += `<td class="gpl-td-empty${c > 0 ? ' gpl-col-sep' : ''}" colspan="${span}"></td>`;
              } else {
                const oosTag = showStock && entry.isOutOfStock ? '<span class="gpl-oos">OOS</span>' : '';
                const skuLine = showSku && entry.sku ? `<div class="gpl-sku">${escapeHtml(entry.sku)}</div>` : '';
                cells += `
                  <td class="gpl-td-size${c > 0 ? ' gpl-col-sep' : ''}">
                    <span class="gpl-size-txt">${escapeHtml(entry.size)}</span>${oosTag}${skuLine}
                  </td>
                  ${showBox ? `<td class="gpl-td-box">${entry.boxQuantity || 1}</td>` : ''}
                  ${showPrice ? `<td class="gpl-td-rate">₹${formatCurrency(entry.basePrice)}</td>` : ''}
                `;
              }
            }
            tbodyRows += `<tr>${cells}</tr>`;
          }

          return `
            <article class="gpl-card">
              <div class="gpl-photo-col">
                <img src="${escapeHtml(imgSrc)}" alt="${escapeHtml(group.baseName)}" onerror="this.onerror=null;this.src='${PLACEHOLDER_SVG}'" />
              </div>
              <div class="gpl-data-col">
                <div class="gpl-card-head">
                  <div class="gpl-title-wrap">
                    <span class="gpl-title">${escapeHtml(group.baseName)}</span>
                    ${showBrand && group.brand ? `<span class="gpl-brand-pill">${escapeHtml(group.brand)}</span>` : ''}
                  </div>
                  <div class="gpl-head-meta">
                    ${showGst ? `<span class="gpl-gst-pill">GST ${Number(group.gstPercentage ?? 18)}%</span>` : ''}
                    <span class="gpl-count-pill">${totalRows} ${totalRows === 1 ? 'Size' : 'Sizes'}</span>
                  </div>
                </div>
                <table class="gpl-size-table">
                  <thead><tr>${theadCols}</tr></thead>
                  <tbody>${tbodyRows}</tbody>
                </table>
              </div>
            </article>
          `;
        })
        .join('')}
    </div>
  `;
};

const renderTableBlockHtml = (items, settings) => {
  const showPrice = settings.showPrices;
  const showGst = settings.showPrices && settings.showGst;
  const showBox = settings.showBoxQty;
  const showBrand = settings.showBrand;

  return `
    <table class="catalog-table">
      <thead>
        <tr>
          <th class="col-img">Photo</th>
          <th class="col-name">Product Details${settings.showSku ? ' / SKU' : ''}</th>
          ${showBrand ? '<th class="col-brand">Brand</th>' : ''}
          ${showBox ? '<th class="col-center">Pack / UOM</th>' : ''}
          ${showGst ? '<th class="col-center">GST</th>' : ''}
          ${showPrice ? '<th class="col-price">Rate (₹)</th>' : ''}
        </tr>
      </thead>
      <tbody>
        ${items
          .map((item) => {
            const imgSrc = item.imageUrl ? resolveAbsoluteUrl(item.imageUrl) : PLACEHOLDER_SVG;
            const uom = escapeHtml(item.uom || 'Pcs');
            const hasVars =
              settings.showVariants &&
              item.hasVariants &&
              Array.isArray(item.variants) &&
              item.variants.length > 0;
            const varHtml = hasVars
              ? `<div class="tbl-vars">${item.variants
                  .slice(0, 12)
                  .map(
                    (v) =>
                      `<span class="tbl-var-pill">${escapeHtml(v.size)}${
                        showPrice ? `: <strong>₹${formatCurrency(v.basePrice)}</strong>` : ''
                      }</span>`
                  )
                  .join('')}${
                  item.variants.length > 12
                    ? `<span class="tbl-var-pill">+${item.variants.length - 12} more</span>`
                    : ''
                }</div>`
              : '';

            return `
              <tr>
                <td class="col-img">
                  <div class="tbl-img-wrap">
                    <img src="${escapeHtml(imgSrc)}" alt="" onerror="this.onerror=null;this.src='${PLACEHOLDER_SVG}'" />
                  </div>
                </td>
                <td class="col-name">
                  <div class="tbl-name">
                    ${escapeHtml(item.name)}
                    ${
                      settings.showStockStatus && item.isOutOfStock
                        ? '<span class="tbl-oos">Out of Stock</span>'
                        : ''
                    }
                  </div>
                  ${settings.showSku && item.sku ? `<div class="tbl-sku">SKU: ${escapeHtml(item.sku)}</div>` : ''}
                  ${settings.showDescription && item.description ? `<div class="tbl-desc">${escapeHtml(item.description)}</div>` : ''}
                  ${varHtml}
                </td>
                ${showBrand ? `<td class="col-brand">${escapeHtml(item.brand || '—')}</td>` : ''}
                ${showBox ? `<td class="col-center">${item.boxQuantity || 1} ${uom}</td>` : ''}
                ${showGst ? `<td class="col-center">${Number(item.gstPercentage ?? 18)}%</td>` : ''}
                ${showPrice ? `<td class="col-price">${getPriceDisplay(item)}<span class="tbl-uom">/${uom}</span></td>` : ''}
              </tr>
            `;
          })
          .join('')}
      </tbody>
    </table>
  `;
};

const renderCoverPageHtml = (settings, logoUrl, stats) => {
  const { productCount, categoryCount, uniqueBrandCount } = stats;
  const formattedDate = new Date().toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  });

  const contactItems = [];
  if (settings.phone) contactItems.push({ label: 'Phone', value: settings.phone });
  if (settings.email) contactItems.push({ label: 'Email', value: settings.email });
  if (settings.website) contactItems.push({ label: 'Website', value: settings.website });
  if (settings.gstin) contactItems.push({ label: 'GSTIN', value: settings.gstin });

  return `
    <section class="catalog-page cover-page">
      <!-- Top Diagonal Brand Geometry -->
      <div class="cover-top-band">
        <div class="cover-top-dark"></div>
        <div class="cover-top-red"></div>
      </div>

      ${renderWatermarkHtml({ ...settings, watermarkOpacity: Math.min(Number(settings.watermarkOpacity) || 0.07, 0.05) }, logoUrl)}

      <div class="cover-content">
        <div class="cover-logo-card">
          <img src="${escapeHtml(logoUrl)}" alt="${escapeHtml(settings.companyName)}" onerror="this.style.display='none'" />
        </div>

        <div class="cover-edition-pill">${escapeHtml(settings.catalogEdition || `Edition ${new Date().getFullYear()}`)}</div>

        <h1 class="cover-company">${escapeHtml(settings.companyName)}</h1>
        <p class="cover-tagline">${escapeHtml(settings.companyTagline)}</p>

        <div class="cover-divider"></div>

        <div class="cover-title">${escapeHtml(settings.catalogTitle)}</div>
        <div class="cover-subtitle">${escapeHtml(settings.headerSubtitle || 'Official Wholesale Price & Product Guide')}</div>

        <!-- KPI Strip -->
        <div class="cover-stats">
          <div class="cover-stat">
            <div class="cs-num">${productCount}</div>
            <div class="cs-lbl">Products</div>
          </div>
          <div class="cover-stat-div"></div>
          <div class="cover-stat">
            <div class="cs-num">${categoryCount || 1}</div>
            <div class="cs-lbl">Categories</div>
          </div>
          <div class="cover-stat-div"></div>
          <div class="cover-stat">
            <div class="cs-num">${uniqueBrandCount || 1}</div>
            <div class="cs-lbl">Brands</div>
          </div>
          <div class="cover-stat-div"></div>
          <div class="cover-stat">
            <div class="cs-num cs-date">${escapeHtml(formattedDate)}</div>
            <div class="cs-lbl">Issued Date</div>
          </div>
        </div>

        <div class="cover-badge-row">
          <span class="cover-feature-pill">Authorized Dealer Edition</span>
          <span class="cover-feature-pill">Wholesale Rate Guide</span>
          <span class="cover-feature-pill">Quality Assured</span>
        </div>
      </div>

      <!-- Bottom Corporate Contact Bar -->
      <div class="cover-footer">
        ${settings.address ? `<div class="cf-address">${escapeHtml(settings.address)}</div>` : ''}
        ${
          contactItems.length > 0
            ? `<div class="cf-contacts">${contactItems
                .map((it) => `<span><strong>${escapeHtml(it.label)}:</strong> ${escapeHtml(it.value)}</span>`)
                .join('<span class="cf-dot">•</span>')}</div>`
            : `<div class="cf-contacts">${escapeHtml(settings.footerNote || 'Official Company Product Catalog')}</div>`
        }
      </div>
    </section>
  `;
};

const renderIndexPagesHtml = (settings, logoUrl, stats) => {
  const {
    categoryIndex,
    productCount,
    brandNames,
    startPageNum,
    totalPages,
  } = stats;

  if (!categoryIndex || categoryIndex.length === 0) return [];

  const totalIndexPages = Math.ceil(categoryIndex.length / INDEX_ROWS_PER_PAGE);
  const pages = [];

  for (let p = 0; p < totalIndexPages; p++) {
    const chunk = categoryIndex.slice(p * INDEX_ROWS_PER_PAGE, (p + 1) * INDEX_ROWS_PER_PAGE);
    const pageNum = startPageNum + p;
    const isFirst = p === 0;
    const isLast = p === totalIndexPages - 1;
    const headingTitle = isFirst ? 'Catalog Index' : 'Catalog Index (Continued)';

    const rowsHtml = chunk
      .map((cat) => {
        const serialStr = String(cat.serial).padStart(2, '0');
        const pageStr = String(cat.pageNumber).padStart(2, '0');
        const shownBrands = Array.isArray(cat.brands) ? cat.brands.slice(0, 4) : [];
        const extraBrands = Array.isArray(cat.brands) ? Math.max(0, cat.brands.length - 4) : 0;
        const brandLine =
          shownBrands.length > 0
            ? `${shownBrands.map(escapeHtml).join(' · ')}${extraBrands > 0 ? ` +${extraBrands} more` : ''}`
            : '';

        return `
          <div class="idx-row">
            <div class="idx-num">${serialStr}</div>
            <div class="idx-main">
              <div class="idx-cat-name">${escapeHtml(cat.name)}</div>
              ${brandLine ? `<div class="idx-cat-brands">${brandLine}</div>` : ''}
            </div>
            <div class="idx-dots"></div>
            <div class="idx-count">${cat.count} ${cat.count === 1 ? 'Item' : 'Items'}</div>
            <div class="idx-page-pill">Page ${pageStr}</div>
          </div>
        `;
      })
      .join('');

    const brandsFooterHtml =
      isLast && brandNames && brandNames.length > 0
        ? `
          <div class="idx-brands-box">
            <div class="idx-brands-title">Featured Brands in This Catalog (${brandNames.length})</div>
            <div class="idx-brands-list">
              ${brandNames
                .slice(0, 28)
                .map((b) => `<span class="idx-brand-chip">${escapeHtml(b)}</span>`)
                .join('')}
              ${
                brandNames.length > 28
                  ? `<span class="idx-brand-chip more">+${brandNames.length - 28} more</span>`
                  : ''
              }
            </div>
          </div>
        `
        : '';

    pages.push(`
      <section class="catalog-page index-page">
        ${renderWatermarkHtml(settings, logoUrl)}
        ${renderHeaderHtml(settings, logoUrl, 'Index / Contents')}

        <main class="index-body">
          <div class="idx-hero">
            <div>
              <div class="idx-kicker">Table of Contents${totalIndexPages > 1 ? ` · Part ${p + 1} of ${totalIndexPages}` : ''}</div>
              <h2 class="idx-heading">${headingTitle}</h2>
            </div>
            <div class="idx-summary-badge">
              <span><strong>${categoryIndex.length}</strong> Categories</span>
              <span class="idx-sum-sep">·</span>
              <span><strong>${productCount}</strong> Products</span>
              ${brandNames.length > 0 ? `<span class="idx-sum-sep">·</span><span><strong>${brandNames.length}</strong> Brands</span>` : ''}
            </div>
          </div>

          <div class="idx-list-header">
            <span class="ilh-num">#</span>
            <span class="ilh-cat">Category / Brands</span>
            <span class="ilh-count">Products</span>
            <span class="ilh-page">Starts At</span>
          </div>

          <div class="idx-list">
            ${rowsHtml}
          </div>

          ${brandsFooterHtml}
        </main>

        ${renderFooterHtml(settings, pageNum, totalPages)}
      </section>
    `);
  }

  return pages;
};

const renderBackPageHtml = (settings, logoUrl, pageNum, totalPages) => {
  const terms = String(settings.termsText || '')
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);

  const cards = [
    settings.phone ? { title: 'Call / WhatsApp', value: settings.phone } : null,
    settings.email ? { title: 'Email Inquiries', value: settings.email } : null,
    settings.website ? { title: 'Website', value: settings.website } : null,
    settings.gstin ? { title: 'GSTIN', value: settings.gstin } : null,
  ].filter(Boolean);

  return `
    <section class="catalog-page back-page">
      ${renderWatermarkHtml(settings, logoUrl)}
      ${renderHeaderHtml(settings, logoUrl, 'Contact & Terms')}

      <div class="back-body">
        <div class="back-hero">
          <div class="back-logo-wrap">
            <img src="${escapeHtml(logoUrl)}" alt="${escapeHtml(settings.companyName)}" onerror="this.style.display='none'" />
          </div>
          <h2>Thank You for Your Business</h2>
          <p>For wholesale orders, bulk inquiries, dealership opportunities, or latest price updates, please contact our sales desk.</p>
        </div>

        ${
          cards.length > 0 || settings.address
            ? `
          <div class="back-contact-grid">
            ${cards
              .map(
                (c) => `
                <div class="bc-card">
                  <div class="bc-label">${escapeHtml(c.title)}</div>
                  <div class="bc-value">${escapeHtml(c.value)}</div>
                </div>
              `
              )
              .join('')}
            ${
              settings.address
                ? `
              <div class="bc-card full">
                <div class="bc-label">Registered Office & Warehouse Address</div>
                <div class="bc-value">${escapeHtml(settings.address)}</div>
              </div>
            `
                : ''
            }
          </div>
        `
            : ''
        }

        ${
          terms.length > 0
            ? `
          <div class="back-terms">
            <div class="bt-title">Standard Wholesale Terms & Conditions</div>
            <ol>
              ${terms.map((t) => `<li>${escapeHtml(t)}</li>`).join('')}
            </ol>
          </div>
        `
            : ''
        }

        <div class="back-sign">
          <div class="bs-line"></div>
          <div class="bs-label">Authorized Signatory · ${escapeHtml(settings.companyName)}</div>
        </div>
      </div>

      ${renderFooterHtml(settings, pageNum, totalPages)}
    </section>
  `;
};

/**
 * Generates the complete standalone HTML document for the A4 Catalog PDF.
 * @param {Array} products - Already filtered & sorted products from prepareCatalogProducts()
 * @param {Object} rawSettings - User settings merged with defaults
 * @param {Object} options - { previewOnlyPage?: number | null, showToolbar?: boolean }
 */
export const buildCatalogDocumentHtml = (products, rawSettings = {}, options = {}) => {
  const settings = { ...DEFAULT_CATALOG_SETTINGS, ...rawSettings };
  const primary = safeCssColor(settings.primaryColor, '#C8231D');
  const secondary = safeCssColor(settings.secondaryColor, '#111827');
  const logoUrl = getEffectiveLogoUrl(settings);
  const { showToolbar = false, autoPrint = false, previewPageIndex = null } = options;

  const {
    contentPages,
    categoryIndex,
    indexPageCount,
    contentStartPageNum,
    totalPages,
    uniqueBrandCount,
    brandNames,
  } = paginateCatalog(products, settings);

  const pageHtmlList = [];

  if (settings.includeCoverPage) {
    pageHtmlList.push(
      renderCoverPageHtml(settings, logoUrl, {
        productCount: products.length,
        categoryCount: categoryIndex.length,
        uniqueBrandCount,
      })
    );
  }

  if (indexPageCount > 0) {
    const indexStartPageNum = settings.includeCoverPage ? 2 : 1;
    const indexPages = renderIndexPagesHtml(settings, logoUrl, {
      categoryIndex,
      productCount: products.length,
      brandNames,
      startPageNum: indexStartPageNum,
      totalPages,
    });
    pageHtmlList.push(...indexPages);
  }

  contentPages.forEach((page, idx) => {
    const pageNum = contentStartPageNum + idx;
    const hasTable = page.blocks.some((b) => b.type === 'TABLE');
    const gridBlocks = page.blocks.filter((b) => b.type === 'GRID');
    const totalGridRows = gridBlocks.reduce(
      (sum, b) => sum + Math.ceil((b.items?.length || 0) / (b.cols || 2)),
      0
    );
    const hasVariantCards = gridBlocks.some((b) =>
      settings.showVariants &&
      (b.items || []).some((it) => it.hasVariants && Array.isArray(it.variants) && it.variants.length > 0)
    );
    // Stretch grid cards evenly to cover bottom whitespace on full/dense pages (3+ rows or >= 180mm)
    // Skip forcing equal 1fr rows when cards have variable-height variant tables so nothing clips.
    const shouldFillPage =
      !hasTable &&
      gridBlocks.length > 0 &&
      !hasVariantCards &&
      (totalGridRows >= 3 || page.usedHeight >= 180);

    const blocksHtml = page.blocks
      .map((block) => {
        if (block.type === 'CATEGORY') {
          return `
            <div class="cat-banner ${block.isContd ? 'contd' : ''}">
              <div class="cat-banner-left">
                <span class="cat-bar"></span>
                <span class="cat-name">${escapeHtml(block.name)}</span>
              </div>
              <span class="cat-count">${block.count} ${block.count === 1 ? 'Product' : 'Products'}</span>
            </div>
          `;
        }
        if (block.type === 'TABLE') {
          return renderTableBlockHtml(block.items, settings);
        }
        if (block.type === 'GROUPED_LIST') {
          return renderGroupedPriceListBlockHtml(block.groups, settings);
        }
        if (block.type === 'GRID') {
          const isThree = block.cols === 3;
          const rowCount = Math.max(1, Math.ceil((block.items?.length || 0) / (block.cols || 2)));
          const fillStyle = shouldFillPage
            ? `style="flex: ${rowCount} 1 0; min-height: 0; grid-template-rows: repeat(${rowCount}, minmax(0, 1fr));"`
            : '';
          return `
            <div class="product-grid ${isThree ? 'grid-3' : 'grid-2'} ${shouldFillPage ? 'fill-rows' : ''}" ${fillStyle}>
              ${block.items.map((item) => renderProductCardHtml(item, settings, isThree)).join('')}
            </div>
          `;
        }
        return '';
      })
      .join('');

    pageHtmlList.push(`
      <section class="catalog-page">
        ${renderWatermarkHtml(settings, logoUrl)}
        ${renderHeaderHtml(settings, logoUrl, page.primaryCategory)}
        <main class="page-body ${shouldFillPage ? 'fill-grid' : ''}">
          ${blocksHtml}
        </main>
        ${renderFooterHtml(settings, pageNum, totalPages)}
      </section>
    `);
  });

  if (contentPages.length === 0) {
    const emptyPageNum = contentStartPageNum;
    pageHtmlList.push(`
      <section class="catalog-page">
        ${renderWatermarkHtml(settings, logoUrl)}
        ${renderHeaderHtml(settings, logoUrl, settings.catalogTitle)}
        <main class="page-body empty-state">
          <div class="empty-box">
            <h3>No Products Selected</h3>
            <p>Adjust your category, brand, or stock filters to include products in this catalog.</p>
          </div>
        </main>
        ${renderFooterHtml(settings, emptyPageNum, Math.max(totalPages, emptyPageNum))}
      </section>
    `);
  }

  if (settings.includeBackPage) {
    pageHtmlList.push(renderBackPageHtml(settings, logoUrl, totalPages, totalPages));
  }

  const finalPagesHtml =
    previewPageIndex !== null && pageHtmlList[previewPageIndex]
      ? pageHtmlList[previewPageIndex]
      : pageHtmlList.join('\n');

  const safeTitle = escapeHtml(`${settings.companyName} - ${settings.catalogTitle}`);

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${safeTitle}</title>
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800;900&display=swap" rel="stylesheet" />
  <style>
    :root {
      --brand-primary: ${primary};
      --brand-dark: ${secondary};
      --text-main: #111827;
      --text-muted: #4b5563;
      --text-light: #6b7280;
      --border-soft: #e5e7eb;
      --border-mid: #d1d5db;
      --bg-tint: #f8fafc;
    }

    * {
      box-sizing: border-box;
      margin: 0;
      padding: 0;
      -webkit-print-color-adjust: exact !important;
      print-color-adjust: exact !important;
      color-adjust: exact !important;
    }

    @page {
      size: A4 portrait;
      margin: 0;
    }

    html, body {
      font-family: 'Inter', 'Segoe UI', Arial, sans-serif;
      color: var(--text-main);
      background: ${previewPageIndex !== null ? 'transparent' : '#1e293b'};
      font-size: 10px;
      line-height: 1.35;
    }

    /* Non-printing toolbar in standalone print tab */
    .print-toolbar {
      position: sticky;
      top: 0;
      z-index: 9999;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      padding: 12px 24px;
      background: #0f172a;
      color: #f8fafc;
      border-bottom: 1px solid #334155;
      box-shadow: 0 4px 16px rgba(0, 0, 0, 0.35);
    }
    .pt-info strong {
      font-size: 13px;
      display: block;
    }
    .pt-info span {
      font-size: 11px;
      color: #94a3b8;
    }
    .pt-actions {
      display: flex;
      align-items: center;
      gap: 10px;
    }
    .pt-btn {
      border: none;
      border-radius: 8px;
      padding: 9px 18px;
      font-size: 12px;
      font-weight: 700;
      cursor: pointer;
      font-family: inherit;
      transition: opacity 0.15s ease;
    }
    .pt-btn:hover { opacity: 0.92; }
    .pt-btn-primary {
      background: var(--brand-primary);
      color: #ffffff;
    }
    .pt-btn-secondary {
      background: #334155;
      color: #f1f5f9;
    }

    .pages-wrapper {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: ${previewPageIndex !== null ? '0' : '18px'};
      padding: ${previewPageIndex !== null ? '0' : '22px 12px 36px'};
    }

    /* Exact A4 Page */
    .catalog-page {
      position: relative;
      width: 210mm;
      height: 297mm;
      background: #ffffff;
      overflow: hidden;
      display: flex;
      flex-direction: column;
      page-break-after: always;
      break-after: page;
      box-shadow: ${previewPageIndex !== null ? '0 10px 30px rgba(0,0,0,0.28)' : '0 16px 40px rgba(0,0,0,0.45)'};
    }
    .catalog-page:last-child {
      page-break-after: auto;
      break-after: auto;
    }

    /* Watermark Overlay (every page) */
    .wm-layer {
      position: absolute;
      inset: 0;
      z-index: 0;
      display: flex;
      align-items: center;
      justify-content: center;
      pointer-events: none;
      overflow: hidden;
    }
    .wm-inner {
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      gap: 6mm;
      text-align: center;
    }
    .wm-logo {
      width: 105mm;
      height: 105mm;
      object-fit: contain;
      filter: grayscale(100%) contrast(1.1);
    }
    .wm-text {
      font-size: 40px;
      font-weight: 900;
      letter-spacing: 7px;
      color: var(--brand-dark);
      text-transform: uppercase;
      white-space: nowrap;
      line-height: 1.1;
    }

    /* Running Company Header */
    .page-header {
      position: relative;
      z-index: 2;
      height: 20mm;
      padding: 3.5mm 10mm 2.5mm;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8mm;
      background: rgba(255, 255, 255, 0.92);
      flex-shrink: 0;
    }
    .ph-left {
      display: flex;
      align-items: center;
      gap: 3.5mm;
      min-width: 0;
    }
    .ph-logo-wrap {
      width: 13mm;
      height: 13mm;
      border-radius: 2.5mm;
      border: 1px solid var(--border-soft);
      background: #ffffff;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 1mm;
      flex-shrink: 0;
    }
    .ph-logo-wrap img {
      max-width: 100%;
      max-height: 100%;
      object-fit: contain;
    }
    .ph-company {
      font-size: 14px;
      font-weight: 900;
      letter-spacing: 0.7px;
      color: var(--brand-dark);
      line-height: 1.1;
      text-transform: uppercase;
    }
    .ph-tagline {
      font-size: 8.5px;
      font-weight: 600;
      color: var(--brand-primary);
      letter-spacing: 0.4px;
      text-transform: uppercase;
      margin-top: 1px;
    }
    .ph-right {
      text-align: right;
      flex-shrink: 0;
    }
    .ph-cat-badge {
      display: inline-block;
      background: var(--brand-dark);
      color: #ffffff;
      font-size: 8.5px;
      font-weight: 700;
      letter-spacing: 0.5px;
      text-transform: uppercase;
      padding: 1.2mm 3mm;
      border-radius: 1.5mm;
    }
    .ph-edition {
      font-size: 8px;
      font-weight: 600;
      color: var(--text-light);
      margin-top: 1.2mm;
    }
    .ph-accent-bar {
      position: relative;
      z-index: 2;
      height: 1.4mm;
      display: flex;
      flex-shrink: 0;
    }
    .ph-accent-red {
      width: 38%;
      background: var(--brand-primary);
    }
    .ph-accent-dark {
      width: 62%;
      background: var(--brand-dark);
    }

    /* Main Content Area */
    .page-body {
      position: relative;
      z-index: 1;
      flex: 1;
      padding: 4.5mm 10mm 4mm;
      display: flex;
      flex-direction: column;
      gap: 3mm;
      overflow: hidden;
    }

    /* Category Section Banner */
    .cat-banner {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 1.8mm 3.5mm;
      background: #f8fafc;
      border: 1px solid var(--border-soft);
      border-left: 3.5px solid var(--brand-primary);
      border-radius: 1.5mm;
      flex-shrink: 0;
    }
    .cat-banner.contd {
      background: #ffffff;
      border-left-color: var(--brand-dark);
    }
    .cat-banner-left {
      display: flex;
      align-items: center;
      gap: 2mm;
    }
    .cat-name {
      font-size: 11px;
      font-weight: 800;
      text-transform: uppercase;
      letter-spacing: 0.5px;
      color: var(--brand-dark);
    }
    .cat-count {
      font-size: 8.5px;
      font-weight: 700;
      color: var(--brand-primary);
      background: rgba(200, 35, 29, 0.08);
      padding: 0.8mm 2.4mm;
      border-radius: 99px;
    }

    /* Product Grids */
    .product-grid {
      display: grid;
      row-gap: 3mm;
      column-gap: 3.5mm;
      align-items: stretch;
    }
    .product-grid.grid-2 {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
    .product-grid.grid-3 {
      grid-template-columns: repeat(3, minmax(0, 1fr));
      column-gap: 3mm;
    }

    .product-card {
      background: rgba(255, 255, 255, 0.94);
      border: 1px solid var(--border-mid);
      border-radius: 2.5mm;
      overflow: hidden;
      display: flex;
      flex-direction: column;
      break-inside: avoid;
      page-break-inside: avoid;
    }

    .pc-img-box {
      position: relative;
      height: 35mm;
      background: #f8fafc;
      border-bottom: 1px solid var(--border-soft);
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 2mm;
      flex-shrink: 0;
      overflow: hidden;
    }
    .product-card.cols-3 .pc-img-box {
      height: 34mm;
    }
    .pc-img-box img {
      position: relative;
      z-index: 1;
      max-width: 100%;
      max-height: 100%;
      object-fit: contain;
    }
    .pc-brand-badge {
      position: absolute;
      z-index: 2;
      top: 1.8mm;
      left: 1.8mm;
      background: var(--brand-dark);
      color: #ffffff;
      font-size: 7.2px;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.4px;
      padding: 0.7mm 1.8mm;
      border-radius: 1mm;
    }
    .pc-stock {
      position: absolute;
      z-index: 2;
      top: 1.8mm;
      right: 1.8mm;
      font-size: 6.8px;
      font-weight: 700;
      padding: 0.6mm 1.6mm;
      border-radius: 1mm;
      text-transform: uppercase;
    }
    .pc-stock.in { background: #dcfce7; color: #166534; }
    .pc-stock.out { background: #fee2e2; color: #991b1b; }

    /* Auto-fill full A4 page height on dense grid pages (zero bottom whitespace) */
    .page-body.fill-grid .product-grid.fill-rows .product-card {
      height: 100%;
      min-height: 0;
    }
    .page-body.fill-grid .product-grid.fill-rows .pc-img-box {
      flex: 1 1 0;
      height: auto;
      min-height: 28mm;
      padding: 0;
    }
    .page-body.fill-grid .product-grid.fill-rows .pc-img-box img {
      position: absolute;
      inset: 2mm;
      width: calc(100% - 4mm);
      height: calc(100% - 4mm);
      max-width: none;
      max-height: none;
      object-fit: contain;
    }
    .page-body.fill-grid .product-grid.fill-rows .pc-body {
      flex: 0 0 auto;
    }

    .pc-body {
      padding: 2mm 2.8mm;
      display: flex;
      flex-direction: column;
      flex: 1;
      gap: 1mm;
    }
    .product-card.cols-3 .pc-body {
      padding: 2mm 2.3mm;
    }
    .pc-name {
      font-size: 9.8px;
      font-weight: 800;
      color: var(--brand-dark);
      line-height: 1.22;
      display: -webkit-box;
      -webkit-line-clamp: 2;
      -webkit-box-orient: vertical;
      overflow: hidden;
    }
    .product-card.cols-3 .pc-name {
      font-size: 8.6px;
    }
    .pc-sku {
      font-size: 7.4px;
      font-weight: 600;
      color: var(--text-light);
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    }
    .pc-desc {
      font-size: 7.6px;
      color: var(--text-muted);
      line-height: 1.25;
      display: -webkit-box;
      -webkit-line-clamp: 2;
      -webkit-box-orient: vertical;
      overflow: hidden;
    }

    /* Variant Table (2-col) */
    .pc-var-table {
      width: 100%;
      border-collapse: collapse;
      margin-top: 1mm;
      font-size: 7.4px;
    }
    .pc-var-table th {
      text-align: left;
      background: #f1f5f9;
      color: #334155;
      font-weight: 700;
      padding: 0.9mm 1.5mm;
      border-top: 1px solid var(--border-soft);
      border-bottom: 1px solid var(--border-mid);
    }
    .pc-var-table td {
      padding: 0.85mm 1.5mm;
      border-bottom: 1px solid #f1f5f9;
      color: var(--text-main);
    }
    .pc-var-table th.num,
    .pc-var-table td.num {
      text-align: right;
    }
    .pc-var-table td.price {
      font-weight: 700;
      color: var(--brand-primary);
    }
    .pc-var-more {
      font-size: 6.9px;
      font-style: italic;
      color: var(--text-light);
      margin-top: 0.5mm;
    }

    /* Variant Chips (3-col) */
    .pc-var-chips {
      display: flex;
      flex-wrap: wrap;
      gap: 1mm;
      margin-top: 0.8mm;
    }
    .pc-var-chip {
      font-size: 6.7px;
      font-weight: 600;
      background: #f1f5f9;
      border: 1px solid var(--border-soft);
      color: #1f2937;
      padding: 0.5mm 1.3mm;
      border-radius: 1mm;
    }
    .pc-var-chip.more {
      background: #fee2e2;
      border-color: #fecaca;
      color: var(--brand-primary);
    }

    .pc-footer-row {
      margin-top: auto;
      padding-top: 1.6mm;
      border-top: 1px dashed var(--border-soft);
      display: flex;
      align-items: baseline;
      justify-content: space-between;
      gap: 2mm;
      flex-wrap: wrap;
    }
    .pc-price {
      font-size: 11px;
      font-weight: 900;
      color: var(--brand-primary);
      white-space: nowrap;
    }
    .product-card.cols-3 .pc-price {
      font-size: 9.5px;
    }
    .pc-uom {
      font-size: 7.4px;
      font-weight: 600;
      color: var(--text-light);
      margin-left: 1px;
    }
    .pc-meta-pills {
      display: flex;
      flex-wrap: wrap;
      gap: 1mm;
    }
    .pc-meta-pill {
      font-size: 6.9px;
      font-weight: 600;
      color: var(--text-muted);
      background: #f3f4f6;
      padding: 0.5mm 1.4mm;
      border-radius: 1mm;
      white-space: nowrap;
    }

    /* Grouped Size Price List Layout (1 Common Photo + Multi-Column Sizes & Rates) */
    .gpl-list {
      display: flex;
      flex-direction: column;
      gap: 2.1mm;
    }
    .gpl-card {
      display: flex;
      align-items: stretch;
      background: rgba(255, 255, 255, 0.95);
      border: 1px solid var(--border-mid);
      border-left: 3px solid var(--brand-primary);
      border-radius: 2mm;
      overflow: hidden;
      break-inside: avoid;
      page-break-inside: avoid;
    }
    .gpl-photo-col {
      width: 24mm;
      min-height: 18mm;
      background: #f8fafc;
      border-right: 1px solid var(--border-soft);
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 1.4mm;
      flex-shrink: 0;
      position: relative;
    }
    .gpl-photo-col img {
      max-width: 100%;
      max-height: 24mm;
      object-fit: contain;
    }
    .gpl-data-col {
      flex: 1;
      min-width: 0;
      display: flex;
      flex-direction: column;
    }
    .gpl-card-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 3mm;
      padding: 1.1mm 2.4mm;
      background: #f1f5f9;
      border-bottom: 1px solid var(--border-soft);
    }
    .gpl-title-wrap {
      display: flex;
      align-items: center;
      gap: 2mm;
      min-width: 0;
      flex: 1;
    }
    .gpl-title {
      font-size: 8.6px;
      font-weight: 800;
      color: var(--brand-dark);
      text-transform: uppercase;
      letter-spacing: 0.25px;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .gpl-brand-pill {
      font-size: 6.4px;
      font-weight: 800;
      text-transform: uppercase;
      letter-spacing: 0.35px;
      color: #ffffff;
      background: var(--brand-dark);
      padding: 0.45mm 1.5mm;
      border-radius: 0.9mm;
      white-space: nowrap;
      flex-shrink: 0;
    }
    .gpl-head-meta {
      display: flex;
      align-items: center;
      gap: 1.4mm;
      flex-shrink: 0;
    }
    .gpl-gst-pill {
      font-size: 6.3px;
      font-weight: 700;
      color: var(--text-muted);
      background: #ffffff;
      border: 1px solid var(--border-soft);
      padding: 0.35mm 1.4mm;
      border-radius: 0.9mm;
      white-space: nowrap;
    }
    .gpl-count-pill {
      font-size: 6.3px;
      font-weight: 800;
      color: var(--brand-primary);
      background: rgba(200, 35, 29, 0.08);
      padding: 0.35mm 1.5mm;
      border-radius: 99px;
      white-space: nowrap;
    }
    .gpl-size-table {
      width: 100%;
      border-collapse: collapse;
      font-size: 7.4px;
      table-layout: fixed;
    }
    .gpl-size-table thead th {
      background: #ffffff;
      color: var(--text-light);
      font-size: 6.3px;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.3px;
      padding: 0.7mm 1.8mm;
      border-bottom: 1px solid var(--border-soft);
      text-align: left;
    }
    .gpl-th-box, .gpl-td-box {
      width: 10mm;
      text-align: center !important;
      color: var(--text-muted);
      font-weight: 600;
      white-space: nowrap;
    }
    .gpl-th-rate, .gpl-td-rate {
      width: 16mm;
      text-align: right !important;
      white-space: nowrap;
    }
    .gpl-size-table tbody td {
      padding: 0.85mm 1.8mm;
      border-bottom: 0.7px solid #f1f5f9;
      vertical-align: middle;
    }
    .gpl-size-table tbody tr:last-child td {
      border-bottom: none;
    }
    .gpl-size-table tbody tr:nth-child(even) td {
      background: rgba(248, 250, 252, 0.65);
    }
    .gpl-col-sep {
      border-left: 1px solid var(--border-soft);
    }
    .gpl-size-txt {
      font-weight: 700;
      color: var(--brand-dark);
    }
    .gpl-td-rate {
      font-weight: 800;
      color: var(--brand-primary);
      font-size: 7.6px;
    }
    .gpl-sku {
      font-size: 6px;
      color: var(--text-light);
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      line-height: 1.1;
    }
    .gpl-oos {
      display: inline-block;
      margin-left: 1mm;
      font-size: 5.5px;
      font-weight: 800;
      color: #991b1b;
      background: #fee2e2;
      padding: 0.15mm 0.9mm;
      border-radius: 0.6mm;
      text-transform: uppercase;
      vertical-align: middle;
    }
    .gpl-td-empty {
      background: transparent !important;
    }

    /* Corporate Table Layout */
    .catalog-table {
      width: 100%;
      border-collapse: collapse;
      background: rgba(255, 255, 255, 0.94);
      border: 1px solid var(--border-mid);
      font-size: 8.5px;
    }
    .catalog-table thead th {
      background: var(--brand-dark);
      color: #ffffff;
      font-size: 7.8px;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.4px;
      padding: 2.2mm 2.2mm;
      text-align: left;
    }
    .catalog-table tbody td {
      padding: 1.6mm 2.2mm;
      border-bottom: 1px solid var(--border-soft);
      vertical-align: middle;
    }
    .catalog-table tbody tr:nth-child(even) td {
      background: rgba(248, 250, 252, 0.72);
    }
    .col-img { width: 14mm; text-align: center !important; }
    .col-brand { width: 24mm; font-weight: 600; color: var(--text-muted); }
    .col-center { width: 18mm; text-align: center !important; white-space: nowrap; }
    .col-price { width: 26mm; text-align: right !important; font-weight: 800; color: var(--brand-primary); white-space: nowrap; font-size: 9.2px; }
    .tbl-uom { font-size: 7.2px; font-weight: 500; color: var(--text-light); }
    .tbl-img-wrap {
      width: 10.5mm;
      height: 10.5mm;
      border: 1px solid var(--border-soft);
      border-radius: 1.5mm;
      background: #ffffff;
      display: flex;
      align-items: center;
      justify-content: center;
      margin: 0 auto;
      overflow: hidden;
      padding: 0.5mm;
    }
    .tbl-img-wrap img { max-width: 100%; max-height: 100%; object-fit: contain; }
    .tbl-name { font-weight: 700; color: var(--brand-dark); font-size: 8.8px; }
    .tbl-oos {
      display: inline-block;
      margin-left: 1.5mm;
      font-size: 6.5px;
      font-weight: 700;
      padding: 0.3mm 1.3mm;
      border-radius: 1mm;
      background: #fee2e2;
      color: #991b1b;
      text-transform: uppercase;
      vertical-align: middle;
    }
    .tbl-sku { font-size: 7px; color: var(--text-light); font-family: ui-monospace, SFMono-Regular, Menlo, monospace; }
    .tbl-desc { font-size: 7.2px; color: var(--text-muted); margin-top: 0.4mm; }
    .tbl-vars { display: flex; flex-wrap: wrap; gap: 1mm; margin-top: 0.8mm; }
    .tbl-var-pill {
      font-size: 6.8px;
      background: #f1f5f9;
      border: 1px solid var(--border-soft);
      padding: 0.4mm 1.3mm;
      border-radius: 1mm;
      color: #1e293b;
    }

    /* Running Corporate Footer */
    .page-footer {
      position: relative;
      z-index: 2;
      height: 12mm;
      padding: 0 10mm;
      border-top: 1px solid var(--border-mid);
      background: rgba(255, 255, 255, 0.94);
      display: flex;
      align-items: center;
      justify-content: space-between;
      font-size: 7.8px;
      color: var(--text-muted);
      flex-shrink: 0;
    }
    .pf-company {
      font-weight: 800;
      color: var(--brand-dark);
      letter-spacing: 0.3px;
    }
    .pf-sep { margin: 0 2mm; color: var(--border-mid); }
    .pf-right {
      font-weight: 600;
      color: var(--text-light);
      white-space: nowrap;
    }
    .pf-right strong { color: var(--brand-dark); }

    /* Executive Cover Page */
    .cover-page {
      justify-content: space-between;
      background: #ffffff;
    }
    .cover-top-band {
      position: relative;
      height: 36mm;
      width: 100%;
      overflow: hidden;
      flex-shrink: 0;
    }
    .cover-top-dark {
      position: absolute;
      inset: 0;
      background: var(--brand-dark);
      clip-path: polygon(0 0, 100% 0, 100% 52%, 0 100%);
    }
    .cover-top-red {
      position: absolute;
      top: 0;
      right: 0;
      width: 68%;
      height: 100%;
      background: var(--brand-primary);
      clip-path: polygon(22% 0, 100% 0, 100% 92%, 0 58%);
      opacity: 0.96;
    }
    .cover-content {
      position: relative;
      z-index: 2;
      flex: 1;
      padding: 6mm 18mm 10mm;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      text-align: center;
    }
    .cover-logo-card {
      width: 56mm;
      height: 56mm;
      border-radius: 6mm;
      background: #ffffff;
      border: 1.5px solid var(--border-soft);
      box-shadow: 0 14px 34px rgba(17, 24, 39, 0.14);
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 4mm;
      margin-top: -18mm;
      margin-bottom: 8mm;
    }
    .cover-logo-card img {
      max-width: 100%;
      max-height: 100%;
      object-fit: contain;
    }
    .cover-edition-pill {
      display: inline-block;
      background: rgba(200, 35, 29, 0.08);
      color: var(--brand-primary);
      border: 1px solid rgba(200, 35, 29, 0.25);
      font-size: 9px;
      font-weight: 800;
      letter-spacing: 1.8px;
      text-transform: uppercase;
      padding: 1.5mm 5mm;
      border-radius: 99px;
      margin-bottom: 4mm;
    }
    .cover-company {
      font-size: 28px;
      font-weight: 900;
      letter-spacing: 2px;
      color: var(--brand-dark);
      text-transform: uppercase;
      line-height: 1.1;
    }
    .cover-tagline {
      font-size: 11px;
      font-weight: 600;
      letter-spacing: 1.5px;
      text-transform: uppercase;
      color: var(--brand-primary);
      margin-top: 2mm;
    }
    .cover-divider {
      width: 28mm;
      height: 1.2mm;
      border-radius: 99px;
      background: linear-gradient(90deg, var(--brand-primary), var(--brand-dark));
      margin: 6mm 0;
    }
    .cover-title {
      font-size: 38px;
      font-weight: 900;
      letter-spacing: 2.5px;
      color: var(--brand-dark);
      text-transform: uppercase;
      line-height: 1.05;
    }
    .cover-subtitle {
      font-size: 12px;
      font-weight: 500;
      color: var(--text-muted);
      margin-top: 2.5mm;
      letter-spacing: 0.4px;
    }
    .cover-stats {
      width: 100%;
      margin-top: 9mm;
      padding: 4.5mm 4mm;
      border-radius: 3mm;
      background: #f8fafc;
      border: 1px solid var(--border-soft);
      display: flex;
      align-items: center;
      justify-content: space-around;
    }
    .cover-stat { text-align: center; }
    .cs-num {
      font-size: 20px;
      font-weight: 900;
      color: var(--brand-dark);
      line-height: 1.15;
    }
    .cs-num.cs-date {
      font-size: 11px;
      font-weight: 800;
    }
    .cs-lbl {
      font-size: 7.8px;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.8px;
      color: var(--text-light);
      margin-top: 1mm;
    }
    .cover-stat-div {
      width: 1px;
      height: 9mm;
      background: var(--border-mid);
    }

    .cover-badge-row {
      margin-top: 9mm;
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: center;
      gap: 3mm;
    }
    .cover-feature-pill {
      font-size: 8.2px;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.9px;
      color: var(--text-muted);
      background: #ffffff;
      border: 1px solid var(--border-mid);
      padding: 1.5mm 4mm;
      border-radius: 99px;
    }

    /* Dedicated Table of Contents / Index Page */
    .index-body {
      position: relative;
      z-index: 1;
      flex: 1;
      padding: 7mm 12mm 5mm;
      display: flex;
      flex-direction: column;
      gap: 4mm;
      overflow: hidden;
    }
    .idx-hero {
      display: flex;
      align-items: flex-end;
      justify-content: space-between;
      gap: 6mm;
      padding-bottom: 3mm;
      border-bottom: 2px solid var(--brand-dark);
      flex-shrink: 0;
    }
    .idx-kicker {
      font-size: 8.5px;
      font-weight: 800;
      letter-spacing: 1.4px;
      text-transform: uppercase;
      color: var(--brand-primary);
      margin-bottom: 0.8mm;
    }
    .idx-heading {
      font-size: 22px;
      font-weight: 900;
      letter-spacing: 0.4px;
      color: var(--brand-dark);
      text-transform: uppercase;
      line-height: 1.05;
    }
    .idx-summary-badge {
      display: flex;
      align-items: center;
      gap: 2mm;
      background: #f8fafc;
      border: 1px solid var(--border-mid);
      border-radius: 2mm;
      padding: 1.6mm 3.2mm;
      font-size: 8.5px;
      color: var(--text-muted);
      white-space: nowrap;
      flex-shrink: 0;
    }
    .idx-summary-badge strong { color: var(--brand-dark); font-weight: 800; }
    .idx-sum-sep { color: var(--border-mid); font-weight: 900; }

    .idx-list-header {
      display: flex;
      align-items: center;
      gap: 3mm;
      padding: 1.8mm 3mm;
      background: var(--brand-dark);
      color: #ffffff;
      border-radius: 1.6mm;
      font-size: 7.8px;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.7px;
      flex-shrink: 0;
    }
    .ilh-num { width: 9mm; text-align: center; }
    .ilh-cat { flex: 1; }
    .ilh-count { width: 20mm; text-align: center; }
    .ilh-page { width: 19mm; text-align: right; }

    .idx-list {
      display: flex;
      flex-direction: column;
      gap: 1.4mm;
    }
    .idx-row {
      display: flex;
      align-items: center;
      gap: 3mm;
      padding: 2mm 3mm;
      background: rgba(255, 255, 255, 0.92);
      border: 1px solid var(--border-soft);
      border-left: 3px solid var(--brand-primary);
      border-radius: 1.6mm;
    }
    .idx-row:nth-child(even) {
      background: rgba(248, 250, 252, 0.9);
      border-left-color: var(--brand-dark);
    }
    .idx-num {
      width: 9mm;
      height: 7.5mm;
      border-radius: 1.4mm;
      background: rgba(17, 24, 39, 0.06);
      color: var(--brand-dark);
      font-size: 9.5px;
      font-weight: 900;
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      display: flex;
      align-items: center;
      justify-content: center;
      flex-shrink: 0;
    }
    .idx-main {
      min-width: 0;
      max-width: 96mm;
      flex-shrink: 1;
    }
    .idx-cat-name {
      font-size: 10px;
      font-weight: 800;
      color: var(--brand-dark);
      text-transform: uppercase;
      letter-spacing: 0.3px;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .idx-cat-brands {
      font-size: 7.4px;
      font-weight: 600;
      color: var(--text-light);
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
      margin-top: 0.4mm;
    }
    .idx-dots {
      flex: 1;
      min-width: 6mm;
      border-bottom: 1.2px dotted var(--border-mid);
      margin-top: 0.5mm;
    }
    .idx-count {
      width: 20mm;
      text-align: center;
      font-size: 8px;
      font-weight: 700;
      color: var(--text-muted);
      background: #f1f5f9;
      border: 1px solid var(--border-soft);
      border-radius: 99px;
      padding: 0.8mm 2mm;
      white-space: nowrap;
      flex-shrink: 0;
    }
    .idx-page-pill {
      width: 19mm;
      text-align: center;
      font-size: 8.6px;
      font-weight: 800;
      color: #ffffff;
      background: var(--brand-primary);
      border-radius: 1.4mm;
      padding: 1mm 2mm;
      white-space: nowrap;
      flex-shrink: 0;
    }

    .idx-brands-box {
      margin-top: auto;
      padding: 3.5mm 4.5mm;
      background: #f8fafc;
      border: 1px solid var(--border-mid);
      border-top: 2.5px solid var(--brand-primary);
      border-radius: 2mm;
      flex-shrink: 0;
    }
    .idx-brands-title {
      font-size: 8px;
      font-weight: 800;
      text-transform: uppercase;
      letter-spacing: 0.8px;
      color: var(--brand-dark);
      margin-bottom: 2mm;
    }
    .idx-brands-list {
      display: flex;
      flex-wrap: wrap;
      gap: 1.4mm;
    }
    .idx-brand-chip {
      font-size: 7.4px;
      font-weight: 700;
      color: var(--brand-dark);
      background: #ffffff;
      border: 1px solid var(--border-mid);
      border-radius: 1.2mm;
      padding: 0.7mm 2.2mm;
    }
    .idx-brand-chip.more {
      background: rgba(200, 35, 29, 0.08);
      border-color: rgba(200, 35, 29, 0.25);
      color: var(--brand-primary);
    }

    .cover-footer {
      position: relative;
      z-index: 2;
      background: var(--brand-dark);
      color: #f8fafc;
      padding: 6mm 14mm;
      text-align: center;
      border-top: 3px solid var(--brand-primary);
      flex-shrink: 0;
    }
    .cf-address {
      font-size: 9px;
      font-weight: 600;
      color: #e2e8f0;
      margin-bottom: 1.5mm;
    }
    .cf-contacts {
      font-size: 8.6px;
      color: #cbd5e1;
    }
    .cf-contacts strong { color: #ffffff; }
    .cf-dot { margin: 0 2.5mm; color: var(--brand-primary); font-weight: 900; }

    /* Back / Contact & Terms Page */
    .back-body {
      position: relative;
      z-index: 1;
      flex: 1;
      padding: 16mm 16mm 12mm;
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 9mm;
    }
    .back-hero {
      text-align: center;
      max-width: 145mm;
    }
    .back-logo-wrap {
      width: 34mm;
      height: 34mm;
      margin: 0 auto 5mm;
      border-radius: 4mm;
      border: 1px solid var(--border-soft);
      background: #ffffff;
      padding: 2.5mm;
      display: flex;
      align-items: center;
      justify-content: center;
      box-shadow: 0 8px 20px rgba(0, 0, 0, 0.06);
    }
    .back-logo-wrap img { max-width: 100%; max-height: 100%; object-fit: contain; }
    .back-hero h2 {
      font-size: 22px;
      font-weight: 900;
      color: var(--brand-dark);
      margin-bottom: 2mm;
    }
    .back-hero p {
      font-size: 10.5px;
      color: var(--text-muted);
      line-height: 1.5;
    }
    .back-contact-grid {
      width: 100%;
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 4mm;
    }
    .bc-card {
      padding: 4.5mm 5.5mm;
      background: #f8fafc;
      border: 1px solid var(--border-soft);
      border-left: 3.5px solid var(--brand-primary);
      border-radius: 2mm;
    }
    .bc-card.full { grid-column: 1 / -1; }
    .bc-label {
      font-size: 7.8px;
      font-weight: 800;
      text-transform: uppercase;
      letter-spacing: 0.7px;
      color: var(--brand-primary);
      margin-bottom: 1mm;
    }
    .bc-value {
      font-size: 10.8px;
      font-weight: 700;
      color: var(--brand-dark);
      word-break: break-word;
    }
    .back-terms {
      width: 100%;
      padding: 6mm 7mm;
      border: 1px solid var(--border-mid);
      border-radius: 2.5mm;
      background: rgba(255, 255, 255, 0.94);
    }
    .bt-title {
      font-size: 10px;
      font-weight: 800;
      text-transform: uppercase;
      letter-spacing: 0.7px;
      color: var(--brand-dark);
      margin-bottom: 3mm;
      padding-bottom: 1.8mm;
      border-bottom: 1.5px solid var(--brand-primary);
    }
    .back-terms ol {
      padding-left: 5mm;
      display: flex;
      flex-direction: column;
      gap: 1.8mm;
      font-size: 9px;
      color: var(--text-muted);
      line-height: 1.45;
    }
    .back-sign {
      margin-top: auto;
      align-self: flex-end;
      text-align: center;
      min-width: 68mm;
    }
    .bs-line {
      height: 1px;
      background: var(--brand-dark);
      margin-bottom: 2mm;
    }
    .bs-label {
      font-size: 8.5px;
      font-weight: 700;
      color: var(--text-muted);
      text-transform: uppercase;
      letter-spacing: 0.5px;
    }

    .empty-state {
      align-items: center;
      justify-content: center;
    }
    .empty-box {
      text-align: center;
      padding: 12mm;
      border: 2px dashed var(--border-mid);
      border-radius: 4mm;
      color: var(--text-muted);
    }
    .empty-box h3 { font-size: 14px; color: var(--brand-dark); margin-bottom: 2mm; }

    @media print {
      html, body {
        background: #ffffff !important;
      }
      .print-toolbar {
        display: none !important;
      }
      .pages-wrapper {
        padding: 0 !important;
        gap: 0 !important;
      }
      .catalog-page {
        box-shadow: none !important;
        margin: 0 !important;
      }
    }
  </style>
</head>
<body>
  ${
    showToolbar
      ? `
    <div class="print-toolbar">
      <div class="pt-info">
        <strong>${escapeHtml(settings.companyName)} — ${escapeHtml(settings.catalogTitle)} (${totalPages} ${totalPages === 1 ? 'Page' : 'Pages'})</strong>
        <span>Tip: Choose <b>Save as PDF</b> as destination, Paper size <b>A4</b>, Margins <b>None</b>, and enable <b>Background graphics</b>.</span>
      </div>
      <div class="pt-actions">
        <button class="pt-btn pt-btn-secondary" onclick="window.close()">Close</button>
        <button class="pt-btn pt-btn-primary" onclick="window.print()">Print / Save as PDF</button>
      </div>
    </div>
  `
      : ''
  }

  <div class="pages-wrapper">
    ${finalPagesHtml}
  </div>

  ${
    autoPrint
      ? `
    <script>
      (function() {
        var triggered = false;
        function triggerPrint() {
          if (triggered) return;
          triggered = true;
          setTimeout(function() { window.print(); }, 250);
        }
        function waitForImagesAndFonts() {
          var imgs = Array.prototype.slice.call(document.images || []);
          var imgPromises = imgs.map(function(img) {
            if (img.complete) return Promise.resolve();
            return new Promise(function(resolve) {
              img.addEventListener('load', resolve, { once: true });
              img.addEventListener('error', resolve, { once: true });
            });
          });
          var fontPromise = (document.fonts && document.fonts.ready) ? document.fonts.ready : Promise.resolve();
          Promise.all([fontPromise].concat(imgPromises)).then(triggerPrint);
          setTimeout(triggerPrint, 5000);
        }
        if (document.readyState === 'complete') {
          waitForImagesAndFonts();
        } else {
          window.addEventListener('load', waitForImagesAndFonts, { once: true });
        }
      })();
    </script>
  `
      : ''
  }
</body>
</html>`;
};

/**
 * Opens the generated catalog in a dedicated print window (or iframe fallback if popups blocked).
 */
export const openCatalogPdfWindow = (products, settings, { autoPrint = true } = {}) => {
  const html = buildCatalogDocumentHtml(products, settings, {
    showToolbar: true,
    autoPrint,
  });

  const popup = window.open('', '_blank', 'width=1024,height=800');
  if (popup) {
    popup.document.open();
    popup.document.write(html);
    popup.document.close();
    popup.focus();
    return { mode: 'popup' };
  }

  // Popup blocker fallback: render inside a hidden iframe and call print()
  const iframe = document.createElement('iframe');
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  document.body.appendChild(iframe);

  const iframeDoc = iframe.contentWindow.document;
  iframeDoc.open();
  iframeDoc.write(buildCatalogDocumentHtml(products, settings, { showToolbar: false, autoPrint: false }));
  iframeDoc.close();

  const printAndCleanup = () => {
    try {
      iframe.contentWindow.focus();
      iframe.contentWindow.print();
    } finally {
      setTimeout(() => {
        if (iframe.parentNode) iframe.parentNode.removeChild(iframe);
      }, 2500);
    }
  };

  setTimeout(printAndCleanup, 900);
  return { mode: 'iframe' };
};
