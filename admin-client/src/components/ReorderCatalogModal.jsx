import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  X,
  GripVertical,
  ArrowUp,
  ArrowDown,
  ArrowUpToLine,
  Save,
  RotateCcw,
  Sparkles,
  Search,
  Tags,
  Package,
  ArrowUpAZ,
  IndianRupee,
  Loader2,
  AlertCircle,
  CheckCircle2,
  Layers,
  Check,
} from 'lucide-react';
import { productsAPI, categoriesAPI } from '../services/api';
import { extractProductSizeAndBase, compareSizeLabels } from '../utils/catalogPdfBuilder';

const normalizeKey = (val) => String(val || '').trim().replace(/\s+/g, ' ').toLowerCase();

const moveArrayItem = (list, fromIdx, toIdx) => {
  if (fromIdx === toIdx || fromIdx < 0 || toIdx < 0 || fromIdx >= list.length || toIdx >= list.length) {
    return list;
  }
  const next = [...list];
  const [moved] = next.splice(fromIdx, 1);
  next.splice(toIdx, 0, moved);
  return next;
};

const getDisplayOrder = (item) => {
  const n = Number(item?.displayOrder);
  return Number.isFinite(n) && item?.displayOrder !== null && item?.displayOrder !== undefined
    ? n
    : 999999;
};

const getCatOrder = (item) => {
  const n = Number(item?.order);
  return Number.isFinite(n) && item?.order !== null && item?.order !== undefined ? n : 999999;
};

export const ReorderCatalogModal = ({
  isOpen,
  onClose,
  products = [],
  categoriesList = [],
  initialCategory = 'ALL',
  onSaved,
  onNotify,
}) => {
  const [activeTab, setActiveTab] = useState('PRODUCTS'); // PRODUCTS | CATEGORIES
  const [selectedCats, setSelectedCats] = useState([]); // Array of category names (1 = single, 2+ = combined)
  const [combineOpen, setCombineOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [orderedProducts, setOrderedProducts] = useState([]);
  const [orderedCategories, setOrderedCategories] = useState([]);
  const [dirtyProducts, setDirtyProducts] = useState(false);
  const [dirtyCategories, setDirtyCategories] = useState(false);
  const [saving, setSaving] = useState(false);

  // Drag-and-drop visual state
  const [dragIndex, setDragIndex] = useState(null);
  const [dropIndex, setDropIndex] = useState(null);
  // Flash highlight & auto-scroll after typing a position number
  const [highlightId, setHighlightId] = useState(null);
  const rowRefs = useRef({});
  const highlightTimerRef = useRef(null);

  useEffect(() => {
    return () => {
      if (highlightTimerRef.current) clearTimeout(highlightTimerRef.current);
    };
  }, []);

  // All available categories ordered by Category.order -> name
  const sortedCategoriesSource = useMemo(() => {
    return [...categoriesList].sort((a, b) => {
      const diff = getCatOrder(a) - getCatOrder(b);
      if (diff !== 0) return diff;
      return String(a.name || '').localeCompare(String(b.name || ''));
    });
  }, [categoriesList]);

  // Distinct category options (DB categories + any product category not in DB list)
  const categoryOptions = useMemo(() => {
    const map = new Map();
    sortedCategoriesSource.forEach((c, idx) => {
      const name = String(c.name || '').trim();
      if (!name) return;
      map.set(normalizeKey(name), { name, count: 0, order: Number.isFinite(Number(c.order)) ? Number(c.order) : idx });
    });
    products.forEach((p) => {
      if (p.isActive === false) return;
      const name = String(p.category || 'Uncategorized').trim() || 'Uncategorized';
      const key = normalizeKey(name);
      if (!map.has(key)) map.set(key, { name, count: 0, order: 999999 });
      map.get(key).count += 1;
    });
    return Array.from(map.values()).filter((c) => c.count > 0);
  }, [sortedCategoriesSource, products]);

  const catOrderMap = useMemo(() => {
    const m = new Map();
    categoryOptions.forEach((c) => m.set(normalizeKey(c.name), c.order));
    return m;
  }, [categoryOptions]);

  const sortProductsMatchingBackend = (list) => {
    const getMix = (doc) => {
      const n = Number(doc?.mixOrderGroup);
      return doc?.mixOrderGroup !== null && doc?.mixOrderGroup !== undefined && Number.isFinite(n)
        ? n
        : null;
    };
    const getEff = (doc) => {
      const mg = getMix(doc);
      if (mg !== null) return mg;
      const key = normalizeKey(doc?.category);
      return catOrderMap.has(key) ? catOrderMap.get(key) : 999999;
    };
    return [...list].sort((a, b) => {
      const effDiff = getEff(a) - getEff(b);
      if (effDiff !== 0) return effDiff;
      const mixA = getMix(a);
      const mixB = getMix(b);
      const isMixA = mixA !== null ? 0 : 1;
      const isMixB = mixB !== null ? 0 : 1;
      if (isMixA !== isMixB) return isMixA - isMixB;
      if (mixA !== null && mixB !== null) {
        const diff = getDisplayOrder(a) - getDisplayOrder(b);
        if (diff !== 0) return diff;
        return String(a.name || '').localeCompare(String(b.name || ''));
      }
      const catCmp = String(a.category || '').localeCompare(String(b.category || ''));
      if (catCmp !== 0) return catCmp;
      const diff = getDisplayOrder(a) - getDisplayOrder(b);
      if (diff !== 0) return diff;
      return String(a.name || '').localeCompare(String(b.name || ''));
    });
  };

  // Initialize state when modal opens
  useEffect(() => {
    if (!isOpen) return;
    setSearchQuery('');
    setCombineOpen(false);
    setDragIndex(null);
    setDropIndex(null);
    setOrderedCategories([...sortedCategoriesSource]);
    setDirtyCategories(false);

    let defaultCat = '';
    if (initialCategory && initialCategory !== 'ALL') {
      const found = categoryOptions.find((c) => normalizeKey(c.name) === normalizeKey(initialCategory));
      defaultCat = found ? found.name : initialCategory;
    } else if (categoryOptions.length > 0) {
      defaultCat = categoryOptions[0].name;
    }
    setSelectedCats(defaultCat ? [defaultCat] : []);
    setDirtyProducts(false);
  }, [isOpen, initialCategory]);

  // Load products for selected category(ies) whenever selection changes
  useEffect(() => {
    if (!isOpen || selectedCats.length === 0) {
      if (isOpen && selectedCats.length === 0) setOrderedProducts([]);
      return;
    }
    const keySet = new Set(selectedCats.map(normalizeKey));
    const filtered = products.filter(
      (p) => p.isActive !== false && keySet.has(normalizeKey(p.category))
    );
    setOrderedProducts(sortProductsMatchingBackend(filtered));
    setDirtyProducts(false);
    setDragIndex(null);
    setDropIndex(null);
  }, [isOpen, selectedCats, products]);

  // Close on Escape
  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e) => {
      if (e.key === 'Escape' && !saving) onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, saving, onClose]);

  if (!isOpen) return null;

  const isProductsTab = activeTab === 'PRODUCTS';
  const isSearchActive = isProductsTab && searchQuery.trim().length > 0;
  const activeDirty = isProductsTab ? dirtyProducts : dirtyCategories;
  const isCombined = selectedCats.length > 1;

  const displayedProducts = isSearchActive
    ? orderedProducts.filter((p) => {
        const q = searchQuery.toLowerCase().trim();
        return (
          p.name?.toLowerCase().includes(q) ||
          p.brand?.toLowerCase().includes(q) ||
          p.sku?.toLowerCase().includes(q) ||
          p.category?.toLowerCase().includes(q)
        );
      })
    : orderedProducts;

  const confirmDiscardProducts = () => {
    if (!dirtyProducts) return true;
    return window.confirm('You have unsaved product order changes. Discard and switch categories?');
  };

  const handleSelectSingleCategory = (catName) => {
    if (!confirmDiscardProducts()) return;
    setSearchQuery('');
    setSelectedCats(catName ? [catName] : []);
  };

  const handleToggleCombineCategory = (catName) => {
    if (!confirmDiscardProducts()) return;
    setSearchQuery('');
    const targetKey = normalizeKey(catName);
    setSelectedCats((prev) => {
      const exists = prev.some((c) => normalizeKey(c) === targetKey);
      if (exists) {
        if (prev.length === 1) return prev; // Always keep at least 1 category selected
        return prev.filter((c) => normalizeKey(c) !== targetKey);
      }
      return [...prev, catName];
    });
  };

  const handleSelectAllCategories = () => {
    if (!confirmDiscardProducts()) return;
    setSearchQuery('');
    setSelectedCats(categoryOptions.map((c) => c.name));
  };

  // Native HTML5 Drag-and-Drop handlers
  const onDragStart = (e, idx) => {
    if (isSearchActive) return;
    setDragIndex(idx);
    setDropIndex(idx);
    e.dataTransfer.effectAllowed = 'move';
    try {
      e.dataTransfer.setData('text/plain', String(idx));
    } catch {
      // Ignore browsers that block setData
    }
  };

  const onDragOver = (e, idx) => {
    if (dragIndex === null || isSearchActive) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    if (dropIndex !== idx) setDropIndex(idx);
  };

  const onDrop = (e, idx) => {
    e.preventDefault();
    if (dragIndex === null || isSearchActive) {
      setDragIndex(null);
      setDropIndex(null);
      return;
    }
    if (dragIndex !== idx) {
      if (isProductsTab) {
        setOrderedProducts((prev) => moveArrayItem(prev, dragIndex, idx));
        setDirtyProducts(true);
      } else {
        setOrderedCategories((prev) => moveArrayItem(prev, dragIndex, idx));
        setDirtyCategories(true);
      }
    }
    setDragIndex(null);
    setDropIndex(null);
  };

  const onDragEnd = () => {
    setDragIndex(null);
    setDropIndex(null);
  };

  // Button-based move controls (great for touchpads/long lists)
  const moveItem = (fromIdx, toIdx, itemId = null, shouldScroll = false) => {
    const listLen = isProductsTab ? orderedProducts.length : orderedCategories.length;
    const clampedTo = Math.max(0, Math.min(listLen - 1, toIdx));
    if (fromIdx === clampedTo) return;
    if (isProductsTab) {
      setOrderedProducts((prev) => moveArrayItem(prev, fromIdx, clampedTo));
      setDirtyProducts(true);
    } else {
      setOrderedCategories((prev) => moveArrayItem(prev, fromIdx, clampedTo));
      setDirtyCategories(true);
    }
    if (itemId) {
      setHighlightId(itemId);
      if (highlightTimerRef.current) clearTimeout(highlightTimerRef.current);
      highlightTimerRef.current = setTimeout(() => setHighlightId(null), 1600);
      if (shouldScroll) {
        setTimeout(() => {
          const el = rowRefs.current[itemId];
          if (el && typeof el.scrollIntoView === 'function') {
            el.scrollIntoView({ behavior: 'smooth', block: 'center' });
          }
        }, 40);
      }
    }
  };

  // Quick-sort presets for Products
  const applyPreset = (mode) => {
    if (orderedProducts.length === 0) return;
    let next = [...orderedProducts];
    if (mode === 'SMART_SIZE') {
      next.sort((a, b) => {
        const brandCmp = String(a.brand || '').localeCompare(String(b.brand || ''));
        if (brandCmp !== 0) return brandCmp;
        const pa = extractProductSizeAndBase(a.name);
        const pb = extractProductSizeAndBase(b.name);
        const baseCmp = pa.baseName.localeCompare(pb.baseName);
        if (baseCmp !== 0) return baseCmp;
        return compareSizeLabels(pa.sizeLabel, pb.sizeLabel);
      });
    } else if (mode === 'ALPHA') {
      next.sort((a, b) => String(a.name || '').localeCompare(String(b.name || '')));
    } else if (mode === 'PRICE_ASC') {
      next.sort((a, b) => (Number(a.basePrice) || 0) - (Number(b.basePrice) || 0));
    } else if (mode === 'PRICE_DESC') {
      next.sort((a, b) => (Number(b.basePrice) || 0) - (Number(a.basePrice) || 0));
    }
    setOrderedProducts(next);
    setDirtyProducts(true);
  };

  const handleRevert = () => {
    if (isProductsTab) {
      const keySet = new Set(selectedCats.map(normalizeKey));
      const filtered = products.filter(
        (p) => p.isActive !== false && keySet.has(normalizeKey(p.category))
      );
      setOrderedProducts(sortProductsMatchingBackend(filtered));
      setDirtyProducts(false);
    } else {
      setOrderedCategories([...sortedCategoriesSource]);
      setDirtyCategories(false);
    }
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      if (isProductsTab) {
        const payload = orderedProducts.map((p, idx) => ({
          id: p._id,
          displayOrder: idx + 1,
        }));
        const mixGroup = isCombined
          ? Math.min(
              ...selectedCats.map((name) => {
                const k = normalizeKey(name);
                return catOrderMap.has(k) ? catOrderMap.get(k) : 999999;
              })
            )
          : null;
        const safeMixGroup = Number.isFinite(mixGroup) && mixGroup < 999999 ? mixGroup : 0;

        const res = await productsAPI.reorder(
          payload,
          isCombined ? { mixOrderGroup: safeMixGroup } : { clearMix: true }
        );
        if (res.data?.success) {
          setDirtyProducts(false);
          onNotify?.(
            'success',
            isCombined
              ? `Saved combined order for ${payload.length} products across ${selectedCats.length} categories.`
              : `Saved mobile order for ${payload.length} products in "${selectedCats[0] || ''}".`,
            isCombined ? 'Combined Order Saved' : 'Order Saved'
          );
          await onSaved?.();
        }
      } else {
        const payload = orderedCategories.map((c, idx) => ({
          id: c._id,
          order: idx + 1,
        }));
        const res = await categoriesAPI.reorder(payload);
        if (res.data?.success) {
          setDirtyCategories(false);
          onNotify?.(
            'success',
            `Saved mobile order for ${payload.length} categories.`,
            'Category Order Saved'
          );
          await onSaved?.();
        }
      }
    } catch (err) {
      console.error('Failed to save reorder:', err);
      onNotify?.(
        'error',
        err.response?.data?.message || 'Failed to save manual order.',
        'Save Error'
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4">
      <div className="w-full max-w-4xl h-[90vh] bg-slate-900 border border-slate-700/80 rounded-2xl shadow-2xl flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 bg-slate-950 border-b border-slate-800 flex items-center justify-between gap-4 shrink-0">
          <div>
            <h2 className="text-base font-bold text-white flex items-center gap-2">
              <GripVertical className="w-4 h-4 text-sky-400" />
              <span>Drag &amp; Drop Mobile Display Order</span>
            </h2>
            <p className="text-[11px] text-slate-400 mt-0.5">
              Drag rows, type a <strong>#</strong> position number (+ Enter), or use ↑ ↓ buttons to set the exact mobile order — updates instantly, no APK rebuild needed.
            </p>
          </div>
          <button
            onClick={() => {
              if ((dirtyProducts || dirtyCategories) && !window.confirm('Discard unsaved order changes?')) return;
              onClose();
            }}
            className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white transition-colors"
            title="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Mode Tabs */}
        <div className="px-5 py-3 bg-slate-900 border-b border-slate-800 flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="inline-flex bg-slate-950 border border-slate-800 p-1 rounded-xl gap-1">
            <button
              type="button"
              onClick={() => setActiveTab('PRODUCTS')}
              className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all ${
                isProductsTab ? 'bg-sky-600 text-white shadow' : 'text-slate-400 hover:text-white'
              }`}
            >
              <Package className="w-3.5 h-3.5" />
              <span>Products Order</span>
              {dirtyProducts && <span className="w-2 h-2 rounded-full bg-amber-400" />}
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('CATEGORIES')}
              className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all ${
                !isProductsTab ? 'bg-sky-600 text-white shadow' : 'text-slate-400 hover:text-white'
              }`}
            >
              <Tags className="w-3.5 h-3.5" />
              <span>Categories Order</span>
              {dirtyCategories && <span className="w-2 h-2 rounded-full bg-amber-400" />}
            </button>
          </div>

          {activeDirty ? (
            <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-amber-300 bg-amber-500/10 border border-amber-500/30 px-2.5 py-1 rounded-full">
              <AlertCircle className="w-3.5 h-3.5" /> Unsaved Changes
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 px-2.5 py-1 rounded-full">
              <CheckCircle2 className="w-3.5 h-3.5" /> Synced with Mobile
            </span>
          )}
        </div>

        {/* Products Toolbar (Category selector, Search & Quick Sort Presets) */}
        {isProductsTab && (
          <div className="px-5 py-3 bg-slate-950/50 border-b border-slate-800 space-y-2.5 shrink-0">
            <div className="flex flex-col sm:flex-row gap-2">
              {!isCombined ? (
                <select
                  value={selectedCats[0] || ''}
                  onChange={(e) => handleSelectSingleCategory(e.target.value)}
                  className="flex-1 bg-slate-950 border border-slate-700 text-white rounded-xl px-3 py-2 text-xs font-bold focus:outline-none focus:border-sky-500"
                >
                  {categoryOptions.map((c) => (
                    <option key={c.name} value={c.name}>
                      {c.name} ({c.count} products)
                    </option>
                  ))}
                </select>
              ) : (
                <div className="flex-1 bg-violet-500/10 border border-violet-500/40 rounded-xl px-3 py-2 flex items-center justify-between gap-2 min-w-0">
                  <div className="flex items-center gap-2 min-w-0">
                    <Layers className="w-3.5 h-3.5 text-violet-400 shrink-0" />
                    <span className="text-xs font-bold text-violet-200 truncate">
                      Combined: {selectedCats.length} categories ({orderedProducts.length} products)
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      if (!confirmDiscardProducts()) return;
                      setCombineOpen(false);
                      setSelectedCats(selectedCats[0] ? [selectedCats[0]] : []);
                    }}
                    className="text-[10px] font-bold text-violet-300 hover:text-white shrink-0 underline"
                  >
                    Single
                  </button>
                </div>
              )}

              <button
                type="button"
                onClick={() => setCombineOpen((v) => !v)}
                className={`px-3 py-2 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 shrink-0 transition-all ${
                  combineOpen || isCombined
                    ? 'bg-violet-600/25 border-violet-500 text-violet-200'
                    : 'bg-slate-800 hover:bg-slate-700 border-slate-700 text-slate-200'
                }`}
                title="Reorder products from 2 or more categories together while keeping categories separate"
              >
                <Layers className="w-3.5 h-3.5" />
                <span>{isCombined ? `Combining (${selectedCats.length})` : 'Combine Categories'}</span>
              </button>

              <div className="relative sm:w-56">
                <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-2.5" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Find product..."
                  className="w-full bg-slate-950 border border-slate-800 text-white rounded-xl pl-8 pr-3 py-2 text-xs focus:outline-none focus:border-sky-500"
                />
              </div>
            </div>

            {combineOpen && (
              <div className="p-2.5 rounded-xl bg-slate-900 border border-violet-500/30 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2 text-[10px]">
                  <span className="font-bold text-violet-300">
                    Pick 2+ categories to mix &amp; reorder together (categories stay separate in Manage Categories):
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleSelectAllCategories}
                      className="text-sky-400 hover:text-sky-300 font-bold"
                    >
                      Select All
                    </button>
                    {isCombined && (
                      <>
                        <span className="text-slate-600">|</span>
                        <button
                          type="button"
                          onClick={() => handleSelectSingleCategory(selectedCats[0])}
                          className="text-slate-400 hover:text-white font-semibold"
                        >
                          Keep First Only
                        </button>
                      </>
                    )}
                  </div>
                </div>
                <div className="flex flex-wrap gap-1.5 max-h-28 overflow-y-auto">
                  {categoryOptions.map((c) => {
                    const checked = selectedCats.some((s) => normalizeKey(s) === normalizeKey(c.name));
                    return (
                      <button
                        key={c.name}
                        type="button"
                        onClick={() => handleToggleCombineCategory(c.name)}
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-bold transition-all ${
                          checked
                            ? 'bg-violet-600 border-violet-500 text-white shadow'
                            : 'bg-slate-950 border-slate-700 text-slate-400 hover:text-white hover:border-slate-500'
                        }`}
                      >
                        <span
                          className={`w-3.5 h-3.5 rounded flex items-center justify-center border ${
                            checked ? 'bg-white/20 border-white/40 text-white' : 'border-slate-600'
                          }`}
                        >
                          {checked && <Check className="w-2.5 h-2.5" />}
                        </span>
                        <span>{c.name}</span>
                        <span className="text-[9px] opacity-75">({c.count})</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 mr-1">
                Quick Sort:
              </span>
              <button
                type="button"
                onClick={() => applyPreset('SMART_SIZE')}
                className="px-2.5 py-1 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 border border-emerald-500/30 text-[10px] font-bold flex items-center gap-1 transition-all"
                title="Groups by Brand & Base Name and sorts sizes naturally (0II < 0III < 1 < 1I < 1II < 2)"
              >
                <Sparkles className="w-3 h-3" /> Smart Size Order
              </button>
              <button
                type="button"
                onClick={() => applyPreset('ALPHA')}
                className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 text-[10px] font-bold flex items-center gap-1"
              >
                <ArrowUpAZ className="w-3 h-3" /> A → Z
              </button>
              <button
                type="button"
                onClick={() => applyPreset('PRICE_ASC')}
                className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 text-[10px] font-bold flex items-center gap-1"
              >
                <IndianRupee className="w-3 h-3" /> Low → High
              </button>
              <button
                type="button"
                onClick={() => applyPreset('PRICE_DESC')}
                className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 text-[10px] font-bold flex items-center gap-1"
              >
                <IndianRupee className="w-3 h-3" /> High → Low
              </button>

              {isSearchActive && (
                <span className="ml-auto text-[10px] font-semibold text-amber-300">
                  Clear search to drag — number boxes still work!
                </span>
              )}
            </div>
          </div>
        )}

        {/* Draggable List Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-1.5">
          {isProductsTab ? (
            displayedProducts.length === 0 ? (
              <div className="py-12 text-center text-slate-500 text-xs">
                <Package className="w-8 h-8 mx-auto mb-2 opacity-40" />
                No products found in this view.
              </div>
            ) : (
              displayedProducts.map((p, idx) => {
                const realIdx = isSearchActive
                  ? orderedProducts.findIndex((item) => item._id === p._id)
                  : idx;
                const isDragging = dragIndex === realIdx;
                const isDropTarget = dropIndex === realIdx && dragIndex !== null && dragIndex !== realIdx;
                const isHighlighted = highlightId === p._id;

                return (
                  <div
                    key={p._id}
                    ref={(el) => {
                      if (el) rowRefs.current[p._id] = el;
                      else delete rowRefs.current[p._id];
                    }}
                    draggable={!isSearchActive}
                    onDragStart={(e) => onDragStart(e, realIdx)}
                    onDragOver={(e) => onDragOver(e, realIdx)}
                    onDrop={(e) => onDrop(e, realIdx)}
                    onDragEnd={onDragEnd}
                    className={`flex items-center gap-3 px-3 py-2 rounded-xl border select-none transition-all ${
                      isDragging
                        ? 'opacity-40 bg-sky-900/30 border-sky-500'
                        : isDropTarget
                        ? 'bg-sky-600/15 border-sky-400 ring-1 ring-sky-400'
                        : isHighlighted
                        ? 'bg-emerald-500/15 border-emerald-400 ring-1 ring-emerald-400'
                        : 'bg-slate-950/70 border-slate-800 hover:border-slate-600'
                    } ${!isSearchActive ? 'cursor-grab active:cursor-grabbing' : ''}`}
                  >
                    {/* Drag Grip */}
                    <GripVertical
                      className={`w-4 h-4 shrink-0 ${
                        isSearchActive ? 'text-slate-700' : 'text-slate-500'
                      }`}
                    />

                    {/* Editable Position Box */}
                    <PositionBox
                      position={realIdx + 1}
                      max={orderedProducts.length}
                      onCommit={(newPos) => moveItem(realIdx, newPos - 1, p._id, !isSearchActive)}
                    />

                    {/* Thumbnail */}
                    {p.imageUrl ? (
                      <img
                        src={p.imageUrl}
                        alt=""
                        className="w-9 h-9 rounded-lg object-cover bg-white border border-slate-700 shrink-0"
                        onError={(e) => {
                          e.currentTarget.style.visibility = 'hidden';
                        }}
                      />
                    ) : (
                      <div className="w-9 h-9 rounded-lg bg-slate-800 border border-slate-700 flex items-center justify-center text-xs shrink-0">
                        📦
                      </div>
                    )}

                    {/* Info */}
                    <div className="flex-1 min-w-0">
                      <div className="text-xs font-bold text-white truncate">{p.name}</div>
                      <div className="flex items-center flex-wrap gap-1.5 text-[10px] text-slate-400 mt-0.5">
                        {isCombined && p.category && (
                          <span className="px-1.5 py-0.2 rounded bg-violet-500/20 border border-violet-500/30 text-violet-300 font-bold uppercase">
                            {p.category}
                          </span>
                        )}
                        {p.brand && (
                          <span className="px-1.5 py-0.2 rounded bg-slate-800 border border-slate-700 text-slate-300 font-semibold uppercase">
                            {p.brand}
                          </span>
                        )}
                        {p.sku && <span className="font-mono">{p.sku}</span>}
                        <span className="text-emerald-400 font-bold">
                          ₹{Number(p.basePrice || 0).toLocaleString('en-IN')}
                        </span>
                      </div>
                    </div>

                    {/* Quick Move Buttons */}
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        disabled={realIdx <= 0}
                        onClick={() => moveItem(realIdx, 0)}
                        className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-30 text-slate-300 border border-slate-700"
                        title="Move to Top"
                      >
                        <ArrowUpToLine className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={realIdx <= 0}
                        onClick={() => moveItem(realIdx, realIdx - 1)}
                        className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-30 text-slate-300 border border-slate-700"
                        title="Move Up"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={realIdx >= orderedProducts.length - 1}
                        onClick={() => moveItem(realIdx, realIdx + 1)}
                        className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-30 text-slate-300 border border-slate-700"
                        title="Move Down"
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })
            )
          ) : orderedCategories.length === 0 ? (
            <div className="py-12 text-center text-slate-500 text-xs">
              <Tags className="w-8 h-8 mx-auto mb-2 opacity-40" />
              No categories found.
            </div>
          ) : (
            orderedCategories.map((cat, idx) => {
              const catKey = cat._id || cat.name;
              const isDragging = dragIndex === idx;
              const isDropTarget = dropIndex === idx && dragIndex !== null && dragIndex !== idx;
              const isHighlighted = highlightId === catKey;
              return (
                <div
                  key={catKey}
                  ref={(el) => {
                    if (el) rowRefs.current[catKey] = el;
                    else delete rowRefs.current[catKey];
                  }}
                  draggable
                  onDragStart={(e) => onDragStart(e, idx)}
                  onDragOver={(e) => onDragOver(e, idx)}
                  onDrop={(e) => onDrop(e, idx)}
                  onDragEnd={onDragEnd}
                  className={`flex items-center gap-3 px-4 py-3 rounded-xl border select-none cursor-grab active:cursor-grabbing transition-all ${
                    isDragging
                      ? 'opacity-40 bg-sky-900/30 border-sky-500'
                      : isDropTarget
                      ? 'bg-sky-600/15 border-sky-400 ring-1 ring-sky-400'
                      : isHighlighted
                      ? 'bg-emerald-500/15 border-emerald-400 ring-1 ring-emerald-400'
                      : 'bg-slate-950/70 border-slate-800 hover:border-slate-600'
                  }`}
                >
                  <GripVertical className="w-4 h-4 text-slate-500 shrink-0" />
                  <PositionBox
                    position={idx + 1}
                    max={orderedCategories.length}
                    onCommit={(newPos) => moveItem(idx, newPos - 1, catKey, true)}
                  />
                  <div className="flex-1 min-w-0">
                    <div className="text-xs font-bold text-white truncate">{cat.name}</div>
                    {cat.description && (
                      <div className="text-[10px] text-slate-400 truncate mt-0.5">{cat.description}</div>
                    )}
                  </div>
                  <span className="text-[10px] font-bold text-slate-300 bg-slate-800 border border-slate-700 px-2 py-0.5 rounded-full shrink-0">
                    {cat.productCount ?? 0} items
                  </span>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      disabled={idx <= 0}
                      onClick={() => moveItem(idx, 0)}
                      className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-30 text-slate-300 border border-slate-700"
                      title="Move to Top"
                    >
                      <ArrowUpToLine className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={idx <= 0}
                      onClick={() => moveItem(idx, idx - 1)}
                      className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-30 text-slate-300 border border-slate-700"
                      title="Move Up"
                    >
                      <ArrowUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={idx >= orderedCategories.length - 1}
                      onClick={() => moveItem(idx, idx + 1)}
                      className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-30 text-slate-300 border border-slate-700"
                      title="Move Down"
                    >
                      <ArrowDown className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 bg-slate-950 border-t border-slate-800 flex items-center justify-between gap-3 shrink-0">
          <button
            type="button"
            disabled={!activeDirty || saving}
            onClick={handleRevert}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-slate-300 border border-slate-700 text-xs font-semibold transition-all"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Revert
          </button>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              disabled={saving}
              onClick={() => {
                if ((dirtyProducts || dirtyCategories) && !window.confirm('Discard unsaved order changes?')) return;
                onClose();
              }}
              className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700 text-xs font-bold"
            >
              Close
            </button>
            <button
              type="button"
              disabled={!activeDirty || saving}
              onClick={handleSave}
              className="flex items-center gap-2 px-5 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 disabled:opacity-45 text-white text-xs font-bold shadow-lg shadow-sky-950/40 transition-all active:scale-95"
            >
              {saving ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" /> Saving...
                </>
              ) : (
                <>
                  <Save className="w-4 h-4" />{' '}
                  {isProductsTab
                    ? isCombined
                      ? 'Save Combined Order'
                      : 'Save Product Order'
                    : 'Save Category Order'}
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

// Editable position number input: type any rank (1..max) and press Enter to jump straight there
const PositionBox = ({ position, max, onCommit }) => {
  const [draft, setDraft] = useState(String(position));
  const [focused, setFocused] = useState(false);

  useEffect(() => {
    if (!focused) setDraft(String(position));
  }, [position, focused]);

  const commit = () => {
    setFocused(false);
    const parsed = parseInt(String(draft || '').trim(), 10);
    if (!Number.isFinite(parsed) || parsed <= 0) {
      setDraft(String(position));
      return;
    }
    const clamped = Math.max(1, Math.min(max, parsed));
    setDraft(String(clamped));
    if (clamped !== position) {
      onCommit(clamped);
    }
  };

  return (
    <div
      className={`flex items-center rounded-lg border px-1.5 h-7 shrink-0 transition-colors ${
        focused
          ? 'bg-slate-900 border-sky-500 ring-1 ring-sky-500/40'
          : 'bg-slate-800 border-slate-700 hover:border-sky-500/60'
      }`}
      title={`Type position (1–${max}) and press Enter`}
      onMouseDown={(e) => e.stopPropagation()}
      onDragStart={(e) => {
        e.preventDefault();
        e.stopPropagation();
      }}
    >
      <span className="text-[10px] font-mono text-slate-500 select-none mr-0.5">#</span>
      <input
        type="text"
        inputMode="numeric"
        value={draft}
        onFocus={(e) => {
          setFocused(true);
          e.target.select();
        }}
        onChange={(e) => setDraft(e.target.value.replace(/[^0-9]/g, ''))}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            e.currentTarget.blur();
          } else if (e.key === 'Escape') {
            e.preventDefault();
            e.stopPropagation();
            setDraft(String(position));
            setFocused(false);
            e.currentTarget.blur();
          }
        }}
        className="w-8 bg-transparent text-sky-400 font-mono text-[11px] font-bold text-center focus:outline-none"
        aria-label={`Position number (1 to ${max})`}
      />
    </div>
  );
};
