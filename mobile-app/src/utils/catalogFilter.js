/**
 * Shared case-insensitive and whitespace-normalized catalog filter helpers.
 * Prevents duplicate chips and missed items when records differ only by casing
 * or extra spaces (e.g., "N STAR" vs "N star").
 */

export const normalizeCatalogKey = (val) =>
  String(val || '')
    .trim()
    .replace(/\s+/g, ' ')
    .toLowerCase();

export const getMergedFilterOptions = (items = [], field) => {
  const groups = new Map();

  items.forEach((item) => {
    const raw = String(item?.[field] || '').trim().replace(/\s+/g, ' ');
    if (!raw) return;
    const key = raw.toLowerCase();
    if (!groups.has(key)) {
      groups.set(key, new Map());
    }
    const variants = groups.get(key);
    variants.set(raw, (variants.get(raw) || 0) + 1);
  });

  const options = [];
  for (const variants of groups.values()) {
    let bestLabel = '';
    let bestCount = -1;
    for (const [label, count] of variants.entries()) {
      if (count > bestCount) {
        bestLabel = label;
        bestCount = count;
      }
    }
    if (bestLabel) options.push(bestLabel);
  }

  return ['ALL', ...options];
};

export const matchesNormalizedField = (itemValue, selectedOption) => {
  if (!selectedOption || selectedOption === 'ALL') return true;
  return normalizeCatalogKey(itemValue) === normalizeCatalogKey(selectedOption);
};
