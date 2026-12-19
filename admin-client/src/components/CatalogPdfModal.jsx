import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  X,
  FileDown,
  Eye,
  ChevronLeft,
  ChevronRight,
  RotateCcw,
  Building2,
  Droplets,
  LayoutGrid,
  Filter,
  Upload,
  Check,
  Table2,
  Grid2x2,
  Grid3x3,
  ListTree,
  Sparkles,
} from 'lucide-react';
import {
  DEFAULT_CATALOG_SETTINGS,
  prepareCatalogProducts,
  paginateCatalog,
  groupProductsForPriceList,
  buildCatalogDocumentHtml,
  openCatalogPdfWindow,
} from '../utils/catalogPdfBuilder';

const STORAGE_KEY = 'salase_catalog_pdf_settings_v1';

const normalizeKey = (val) => String(val || '').trim().replace(/\s+/g, ' ').toLowerCase();

const loadSavedSettings = () => {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_CATALOG_SETTINGS };
    const parsed = JSON.parse(raw);
    return { ...DEFAULT_CATALOG_SETTINGS, ...parsed };
  } catch {
    return { ...DEFAULT_CATALOG_SETTINGS };
  }
};

export const CatalogPdfModal = ({
  isOpen,
  onClose,
  products = [],
  categoriesList = [],
  initialCategory = 'ALL',
  onNotify,
}) => {
  const [activeTab, setActiveTab] = useState('BRAND'); // BRAND | WATERMARK | LAYOUT | PRODUCTS
  const [settings, setSettings] = useState(loadSavedSettings);
  const [selectedCategories, setSelectedCategories] = useState(null); // null => ALL
  const [selectedBrands, setSelectedBrands] = useState(null); // null => ALL enabled
  const [brandSearch, setBrandSearch] = useState('');
  const [productSearch, setProductSearch] = useState('');
  const [previewPageIndex, setPreviewPageIndex] = useState(0);
  const [zoom, setZoom] = useState(0.62);
  const logoInputRef = useRef(null);

  // Sync initial category when modal opens
  useEffect(() => {
    if (!isOpen) return;
    if (initialCategory && initialCategory !== 'ALL') {
      setSelectedCategories([normalizeKey(initialCategory)]);
    } else {
      setSelectedCategories(null);
    }
    setPreviewPageIndex(0);
  }, [isOpen, initialCategory]);

  // Persist branding/layout/watermark preferences (exclude huge logo blobs if quota fails)
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
    } catch {
      try {
        const { logoUrl, ...withoutLogo } = settings;
        localStorage.setItem(STORAGE_KEY, JSON.stringify(withoutLogo));
      } catch {
        // Ignore storage quota errors gracefully
      }
    }
  }, [settings]);

  // Escape key closes modal
  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  const updateField = (key, value) => {
    setSettings((prev) => ({ ...prev, [key]: value }));
  };

  // Deduplicated categories combining DB list & product categories
  const allCategories = useMemo(() => {
    const map = new Map();
    categoriesList.forEach((c) => {
      const label = String(c.name || '').trim();
      if (!label) return;
      map.set(normalizeKey(label), { key: normalizeKey(label), name: label, count: 0 });
    });
    products.forEach((p) => {
      if (p.isActive === false) return;
      const label = String(p.category || 'Uncategorized').trim() || 'Uncategorized';
      const key = normalizeKey(label);
      if (!map.has(key)) map.set(key, { key, name: label, count: 0 });
      map.get(key).count += 1;
    });
    return Array.from(map.values()).sort((a, b) => a.name.localeCompare(b.name));
  }, [products, categoriesList]);

  const allBrands = useMemo(() => {
    const map = new Map();
    products.forEach((p) => {
      if (p.isActive === false) return;
      const raw = String(p.brand || '').trim();
      const key = normalizeKey(raw) || '__unbranded__';
      const label = raw || 'Unbranded';
      if (!map.has(key)) map.set(key, { key, name: label, count: 0 });
      map.get(key).count += 1;
    });
    return Array.from(map.values()).sort((a, b) => {
      if (a.key === '__unbranded__') return 1;
      if (b.key === '__unbranded__') return -1;
      return a.name.localeCompare(b.name);
    });
  }, [products]);

  const filteredBrandList = useMemo(() => {
    const q = normalizeKey(brandSearch);
    if (!q) return allBrands;
    return allBrands.filter((b) => normalizeKey(b.name).includes(q));
  }, [allBrands, brandSearch]);

  const enabledBrandCount = useMemo(() => {
    if (selectedBrands === null) return allBrands.length;
    return allBrands.filter((b) => selectedBrands.includes(b.key)).length;
  }, [allBrands, selectedBrands]);

  const catalogProducts = useMemo(
    () =>
      prepareCatalogProducts(products, settings, {
        selectedCategories,
        selectedBrands,
        searchQuery: productSearch,
      }),
    [products, settings, selectedCategories, selectedBrands, productSearch]
  );

  const pagination = useMemo(
    () => paginateCatalog(catalogProducts, settings),
    [catalogProducts, settings]
  );

  const groupedCardCount = useMemo(() => {
    if (settings.layout !== 'GROUPED_PRICE_LIST') return 0;
    return groupProductsForPriceList(catalogProducts).length;
  }, [catalogProducts, settings.layout]);

  // Single source of truth for rendered page count
  const effectiveTotalPages = pagination.totalPages;

  useEffect(() => {
    if (previewPageIndex >= effectiveTotalPages) {
      setPreviewPageIndex(Math.max(0, effectiveTotalPages - 1));
    }
  }, [effectiveTotalPages, previewPageIndex]);

  const previewHtml = useMemo(() => {
    if (!isOpen) return '';
    return buildCatalogDocumentHtml(catalogProducts, settings, {
      showToolbar: false,
      autoPrint: false,
      previewPageIndex,
    });
  }, [isOpen, catalogProducts, settings, previewPageIndex]);

  if (!isOpen) return null;

  const toggleCategory = (catKey) => {
    if (selectedCategories === null) {
      // Switching from ALL to everything except clicked
      setSelectedCategories(allCategories.map((c) => c.key).filter((k) => k !== catKey));
      return;
    }
    if (selectedCategories.includes(catKey)) {
      setSelectedCategories(selectedCategories.filter((k) => k !== catKey));
    } else {
      const next = [...selectedCategories, catKey];
      if (next.length >= allCategories.length) {
        setSelectedCategories(null);
      } else {
        setSelectedCategories(next);
      }
    }
  };

  const toggleBrand = (brandKey) => {
    if (selectedBrands === null) {
      // Switching from ALL enabled to all except clicked
      setSelectedBrands(allBrands.map((b) => b.key).filter((k) => k !== brandKey));
      return;
    }
    if (selectedBrands.includes(brandKey)) {
      setSelectedBrands(selectedBrands.filter((k) => k !== brandKey));
    } else {
      const next = [...selectedBrands, brandKey];
      if (next.length >= allBrands.length) {
        setSelectedBrands(null);
      } else {
        setSelectedBrands(next);
      }
    }
  };

  const handleLogoUpload = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      onNotify?.('error', 'Please select a PNG, JPG, or SVG image file.', 'Invalid Logo');
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      onNotify?.('warning', 'Logo image should be smaller than 2 MB.', 'File Too Large');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      updateField('logoUrl', String(reader.result || ''));
      onNotify?.('success', 'Custom logo applied to header, cover & watermark.', 'Logo Updated');
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleReset = () => {
    setSettings({ ...DEFAULT_CATALOG_SETTINGS });
    setSelectedCategories(null);
    setSelectedBrands(null);
    setBrandSearch('');
    setProductSearch('');
    setPreviewPageIndex(0);
    onNotify?.('info', 'Catalog settings reset to company defaults.', 'Defaults Restored');
  };

  const handleExport = (autoPrint) => {
    if (catalogProducts.length === 0) {
      onNotify?.('warning', 'Select at least 1 product before generating the PDF.', 'No Products');
      return;
    }
    const result = openCatalogPdfWindow(catalogProducts, settings, { autoPrint });
    if (result.mode === 'iframe') {
      onNotify?.(
        'info',
        'Popup was blocked — opened print dialog directly. Select "Save as PDF".',
        'PDF Ready'
      );
    } else if (autoPrint) {
      onNotify?.(
        'success',
        `Opened ${effectiveTotalPages}-page catalog! Select "Save as PDF" and enable Background Graphics.`,
        'Catalog Ready'
      );
    }
  };

  const getPageLabel = (idx) => {
    const coverCount = settings.includeCoverPage ? 1 : 0;
    const indexCount = pagination.indexPageCount || 0;
    if (settings.includeCoverPage && idx === 0) return 'Cover Page';
    if (indexCount > 0 && idx >= coverCount && idx < coverCount + indexCount) {
      const part = idx - coverCount + 1;
      return indexCount > 1 ? `Index Page (${part}/${indexCount})` : 'Index Page';
    }
    if (settings.includeBackPage && idx === effectiveTotalPages - 1) return 'Contact & Terms';
    const contentIdx = idx - coverCount - indexCount;
    const cat = pagination.contentPages[contentIdx]?.primaryCategory;
    return cat ? `Page ${idx + 1} · ${cat}` : `Page ${idx + 1}`;
  };

  const tabs = [
    { id: 'BRAND', label: 'Brand', icon: Building2 },
    { id: 'WATERMARK', label: 'Watermark', icon: Droplets },
    { id: 'LAYOUT', label: 'Layout', icon: LayoutGrid },
    { id: 'PRODUCTS', label: 'Products', icon: Filter },
  ];

  // A4 in px at 96dpi is ~794x1123
  const scaledWidth = Math.round(794 * zoom);
  const scaledHeight = Math.round(1123 * zoom);

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4">
      <div className="w-full max-w-[1440px] h-[94vh] bg-slate-900 border border-slate-700/80 rounded-2xl shadow-2xl flex flex-col overflow-hidden">
        {/* Top Modal Header */}
        <div className="px-4 sm:px-6 py-3.5 bg-slate-950 border-b border-slate-800 flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-white p-1 border border-slate-700 flex items-center justify-center shrink-0">
              <img
                src={settings.logoUrl || '/logo.png'}
                alt="Logo"
                className="w-full h-full object-contain"
              />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-bold text-white flex items-center gap-2 truncate">
                <span>Company Catalog PDF Studio</span>
                <span className="hidden sm:inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-500/15 text-rose-300 border border-rose-500/30">
                  <Sparkles className="w-3 h-3" /> A4 Branded PDF
                </span>
              </h2>
              <p className="text-[11px] text-slate-400 truncate">
                Showing <strong className="text-white">{catalogProducts.length}</strong> of{' '}
                {products.filter((p) => p.isActive !== false).length} products ·{' '}
                <strong className="text-sky-400">{effectiveTotalPages}</strong> A4{' '}
                {effectiveTotalPages === 1 ? 'page' : 'pages'}
                {selectedBrands !== null && enabledBrandCount < allBrands.length && (
                  <span className="ml-1.5 text-amber-300 font-semibold">
                    · {enabledBrandCount}/{allBrands.length} brands enabled
                  </span>
                )}
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white transition-colors"
            title="Close Catalog Studio"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Main Split Body */}
        <div className="flex-1 flex flex-col lg:flex-row min-h-0 overflow-hidden">
          {/* LEFT: Settings Control Panel */}
          <div className="w-full lg:w-[390px] xl:w-[410px] shrink-0 bg-slate-900 border-b lg:border-b-0 lg:border-r border-slate-800 flex flex-col max-h-[42vh] lg:max-h-none">
            {/* Tab Strip */}
            <div className="grid grid-cols-4 gap-1 p-2 bg-slate-950/60 border-b border-slate-800 shrink-0">
              {tabs.map((tab) => {
                const Icon = tab.icon;
                const active = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    onClick={() => setActiveTab(tab.id)}
                    className={`flex items-center justify-center gap-1.5 py-2 px-2 rounded-xl text-[11px] font-bold transition-all ${
                      active
                        ? 'bg-sky-600 text-white shadow'
                        : 'text-slate-400 hover:text-white hover:bg-slate-800/70'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5 shrink-0" />
                    <span>{tab.label}</span>
                  </button>
                );
              })}
            </div>

            {/* Tab Content */}
            <div className="flex-1 overflow-y-auto p-4 space-y-4 text-xs">
              {activeTab === 'BRAND' && (
                <>
                  {/* Logo Upload / Preview */}
                  <div className="p-3 rounded-xl bg-slate-950/70 border border-slate-800 flex items-center gap-3">
                    <div className="w-14 h-14 rounded-xl bg-white p-1.5 border border-slate-700 flex items-center justify-center shrink-0">
                      <img
                        src={settings.logoUrl || '/logo.png'}
                        alt="Company Logo"
                        className="w-full h-full object-contain"
                      />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="font-bold text-white text-xs">Company Logo</p>
                      <p className="text-[10px] text-slate-400 mt-0.5">
                        Used on Cover, Header & Watermark
                      </p>
                      <div className="flex items-center gap-2 mt-2">
                        <input
                          ref={logoInputRef}
                          type="file"
                          accept="image/png,image/jpeg,image/webp,image/svg+xml"
                          onChange={handleLogoUpload}
                          className="hidden"
                        />
                        <button
                          type="button"
                          onClick={() => logoInputRef.current?.click()}
                          className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 text-[10px] font-bold flex items-center gap-1"
                        >
                          <Upload className="w-3 h-3" /> Change
                        </button>
                        {settings.logoUrl && (
                          <button
                            type="button"
                            onClick={() => updateField('logoUrl', '')}
                            className="px-2 py-1 rounded-lg text-rose-400 hover:bg-rose-500/10 text-[10px] font-semibold"
                          >
                            Use Default
                          </button>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="space-y-3">
                    <Field label="Company Name">
                      <input
                        type="text"
                        value={settings.companyName}
                        onChange={(e) => updateField('companyName', e.target.value)}
                        className={inputCls}
                      />
                    </Field>
                    <Field label="Company Tagline / Subtitle">
                      <input
                        type="text"
                        value={settings.companyTagline}
                        onChange={(e) => updateField('companyTagline', e.target.value)}
                        className={inputCls}
                      />
                    </Field>
                    <div className="grid grid-cols-2 gap-2.5">
                      <Field label="Catalog Title">
                        <input
                          type="text"
                          value={settings.catalogTitle}
                          onChange={(e) => updateField('catalogTitle', e.target.value)}
                          className={inputCls}
                        />
                      </Field>
                      <Field label="Edition / Year">
                        <input
                          type="text"
                          value={settings.catalogEdition}
                          onChange={(e) => updateField('catalogEdition', e.target.value)}
                          placeholder="e.g. Edition 2026"
                          className={inputCls}
                        />
                      </Field>
                    </div>
                    <div className="grid grid-cols-2 gap-2.5">
                      <Field label="Phone / WhatsApp">
                        <input
                          type="text"
                          value={settings.phone}
                          onChange={(e) => updateField('phone', e.target.value)}
                          placeholder="+91 98XXX XXXXX"
                          className={inputCls}
                        />
                      </Field>
                      <Field label="GSTIN (Optional)">
                        <input
                          type="text"
                          value={settings.gstin}
                          onChange={(e) => updateField('gstin', e.target.value)}
                          placeholder="24XXXXX..."
                          className={inputCls}
                        />
                      </Field>
                    </div>
                    <div className="grid grid-cols-2 gap-2.5">
                      <Field label="Email">
                        <input
                          type="email"
                          value={settings.email}
                          onChange={(e) => updateField('email', e.target.value)}
                          placeholder="sales@company.com"
                          className={inputCls}
                        />
                      </Field>
                      <Field label="Website">
                        <input
                          type="text"
                          value={settings.website}
                          onChange={(e) => updateField('website', e.target.value)}
                          placeholder="www.company.com"
                          className={inputCls}
                        />
                      </Field>
                    </div>
                    <Field label="Office / Warehouse Address">
                      <textarea
                        rows={2}
                        value={settings.address}
                        onChange={(e) => updateField('address', e.target.value)}
                        placeholder="Shop/Plot No., Area, City, State - PIN"
                        className={`${inputCls} resize-none`}
                      />
                    </Field>
                    <div className="grid grid-cols-2 gap-2.5">
                      <Field label="Primary Brand Color">
                        <div className="flex items-center gap-2 bg-slate-950 border border-slate-800 rounded-xl px-2.5 py-1.5">
                          <input
                            type="color"
                            value={settings.primaryColor}
                            onChange={(e) => updateField('primaryColor', e.target.value)}
                            className="w-6 h-6 rounded border-0 bg-transparent cursor-pointer"
                          />
                          <span className="font-mono text-[11px] text-slate-300 uppercase">
                            {settings.primaryColor}
                          </span>
                        </div>
                      </Field>
                      <Field label="Header Dark Color">
                        <div className="flex items-center gap-2 bg-slate-950 border border-slate-800 rounded-xl px-2.5 py-1.5">
                          <input
                            type="color"
                            value={settings.secondaryColor}
                            onChange={(e) => updateField('secondaryColor', e.target.value)}
                            className="w-6 h-6 rounded border-0 bg-transparent cursor-pointer"
                          />
                          <span className="font-mono text-[11px] text-slate-300 uppercase">
                            {settings.secondaryColor}
                          </span>
                        </div>
                      </Field>
                    </div>
                  </div>
                </>
              )}

              {activeTab === 'WATERMARK' && (
                <div className="space-y-4">
                  <ToggleRow
                    label="Show Watermark on Every Page"
                    desc="Subtle company branding behind product items"
                    checked={settings.watermarkEnabled}
                    onChange={(v) => updateField('watermarkEnabled', v)}
                  />

                  {settings.watermarkEnabled && (
                    <div className="space-y-3 p-3 rounded-xl bg-slate-950/60 border border-slate-800">
                      <Field label="Watermark Style">
                        <div className="grid grid-cols-3 gap-1.5">
                          {[
                            { id: 'LOGO_AND_TEXT', label: 'Logo + Text' },
                            { id: 'LOGO_ONLY', label: 'Logo Only' },
                            { id: 'TEXT_ONLY', label: 'Text Only' },
                          ].map((opt) => (
                            <button
                              key={opt.id}
                              type="button"
                              onClick={() => updateField('watermarkStyle', opt.id)}
                              className={`py-2 px-1.5 rounded-lg text-[10px] font-bold border transition-all ${
                                settings.watermarkStyle === opt.id
                                  ? 'bg-sky-600/20 border-sky-500 text-sky-300'
                                  : 'bg-slate-900 border-slate-700 text-slate-400 hover:text-white'
                              }`}
                            >
                              {opt.label}
                            </button>
                          ))}
                        </div>
                      </Field>

                      {settings.watermarkStyle !== 'LOGO_ONLY' && (
                        <Field label="Watermark Text">
                          <input
                            type="text"
                            value={settings.watermarkText}
                            onChange={(e) => updateField('watermarkText', e.target.value)}
                            placeholder="SHIVAM MARKETING"
                            className={inputCls}
                          />
                        </Field>
                      )}

                      <Field
                        label={`Watermark Darkness: ${Math.round(settings.watermarkOpacity * 100)}%`}
                      >
                        <input
                          type="range"
                          min="0.03"
                          max="0.22"
                          step="0.01"
                          value={settings.watermarkOpacity}
                          onChange={(e) => updateField('watermarkOpacity', parseFloat(e.target.value))}
                          className="w-full accent-sky-500"
                        />
                        <div className="flex justify-between text-[10px] text-slate-500 mt-0.5">
                          <span>Subtle (3%)</span>
                          <span>Recommended (7%)</span>
                          <span>Bold (22%)</span>
                        </div>
                      </Field>

                      <Field label="Watermark Angle">
                        <div className="grid grid-cols-2 gap-1.5">
                          {[
                            { val: -30, label: 'Diagonal (-30°)' },
                            { val: 0, label: 'Horizontal (0°)' },
                          ].map((opt) => (
                            <button
                              key={opt.val}
                              type="button"
                              onClick={() => updateField('watermarkAngle', opt.val)}
                              className={`py-2 rounded-lg text-[10px] font-bold border transition-all ${
                                Number(settings.watermarkAngle) === opt.val
                                  ? 'bg-sky-600/20 border-sky-500 text-sky-300'
                                  : 'bg-slate-900 border-slate-700 text-slate-400 hover:text-white'
                              }`}
                            >
                              {opt.label}
                            </button>
                          ))}
                        </div>
                      </Field>
                    </div>
                  )}

                  <div className="border-t border-slate-800 pt-3 space-y-2.5">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                      Company Brochure Pages
                    </div>
                    <ToggleRow
                      label="Include Cover Page"
                      desc="Full branded front page with logo & summary"
                      checked={settings.includeCoverPage}
                      onChange={(v) => {
                        updateField('includeCoverPage', v);
                        setPreviewPageIndex(0);
                      }}
                    />
                    <ToggleRow
                      label="Include Index Page (Table of Contents)"
                      desc="Dedicated page(s) listing all categories, brands & page numbers"
                      checked={settings.includeIndexPage}
                      onChange={(v) => {
                        updateField('includeIndexPage', v);
                        setPreviewPageIndex(v && settings.includeCoverPage ? 1 : 0);
                      }}
                    />
                    <ToggleRow
                      label="Include Contact & Terms Page"
                      desc="Closing page with contact cards & signature"
                      checked={settings.includeBackPage}
                      onChange={(v) => updateField('includeBackPage', v)}
                    />
                    {settings.includeBackPage && (
                      <Field label="Terms & Conditions (one per line)">
                        <textarea
                          rows={4}
                          value={settings.termsText}
                          onChange={(e) => updateField('termsText', e.target.value)}
                          className={`${inputCls} resize-none text-[11px] leading-relaxed`}
                        />
                      </Field>
                    )}
                  </div>
                </div>
              )}

              {activeTab === 'LAYOUT' && (
                <div className="space-y-4">
                  <Field label="Catalog Style">
                    <div className="grid grid-cols-2 gap-2">
                      {[
                        { id: 'GRID_2', label: '2-Col Showcase', sub: 'Detailed cards', icon: Grid2x2 },
                        { id: 'GRID_3', label: '3-Col Brochure', sub: 'Compact grid', icon: Grid3x3 },
                        { id: 'TABLE', label: 'Price List', sub: '1 row per item', icon: Table2 },
                        {
                          id: 'GROUPED_PRICE_LIST',
                          label: 'Size Price List',
                          sub: '1 photo + all sizes',
                          icon: ListTree,
                          badge: 'Compact',
                        },
                      ].map((opt) => {
                        const Icon = opt.icon;
                        const active = settings.layout === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => updateField('layout', opt.id)}
                            className={`relative p-2.5 rounded-xl border text-center transition-all flex flex-col items-center gap-1 ${
                              active
                                ? 'bg-sky-600/20 border-sky-500 text-white'
                                : 'bg-slate-950/60 border-slate-800 text-slate-400 hover:border-slate-600'
                            }`}
                          >
                            {opt.badge && (
                              <span className="absolute top-1.5 right-1.5 text-[8px] font-extrabold uppercase tracking-wider px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                                {opt.badge}
                              </span>
                            )}
                            <Icon className={`w-5 h-5 ${active ? 'text-sky-400' : 'text-slate-500'}`} />
                            <span className="text-[10px] font-bold leading-tight">{opt.label}</span>
                            <span className="text-[9px] text-slate-500">{opt.sub}</span>
                          </button>
                        );
                      })}
                    </div>

                    {settings.layout === 'GROUPED_PRICE_LIST' && (
                      <div className="mt-2.5 p-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-[10px] text-emerald-200 leading-relaxed">
                        <strong className="text-emerald-300">Auto-Grouped Mode:</strong> Combined{' '}
                        <strong>{catalogProducts.length}</strong> products into{' '}
                        <strong>{groupedCardCount}</strong> common-photo groups across{' '}
                        <strong>{pagination.contentPages.length}</strong> content{' '}
                        {pagination.contentPages.length === 1 ? 'page' : 'pages'}. Tip: turn off{' '}
                        <em>Box Qty</em> &amp; <em>SKU</em> for the tightest 3-column size sheet.
                      </div>
                    )}
                  </Field>

                  <div className="space-y-2 border-t border-slate-800 pt-3">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                      Organization
                    </div>
                    <ToggleRow
                      label="Group by Category"
                      desc="Adds bold category headers & sorts products"
                      checked={settings.groupByCategory}
                      onChange={(v) => updateField('groupByCategory', v)}
                    />
                    {settings.groupByCategory && (
                      <ToggleRow
                        label="Start Each Category on New Page"
                        desc="Clean section breaks for large catalogs"
                        checked={settings.pageBreakPerCategory}
                        onChange={(v) => updateField('pageBreakPerCategory', v)}
                      />
                    )}
                  </div>

                  <div className="space-y-2 border-t border-slate-800 pt-3">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                      Product Fields to Display
                    </div>
                    <div className="grid grid-cols-1 gap-1.5">
                      <ToggleRow
                        label="Show Wholesale Prices (₹)"
                        desc="Turn off for photo-only inquiry catalog"
                        checked={settings.showPrices}
                        onChange={(v) => updateField('showPrices', v)}
                        compact
                      />
                      <ToggleRow
                        label="Show Size / Variant Table"
                        checked={settings.showVariants}
                        onChange={(v) => updateField('showVariants', v)}
                        compact
                      />
                      <ToggleRow
                        label="Show GST %"
                        checked={settings.showGst}
                        onChange={(v) => updateField('showGst', v)}
                        compact
                      />
                      <ToggleRow
                        label="Show Box Packing Qty"
                        checked={settings.showBoxQty}
                        onChange={(v) => updateField('showBoxQty', v)}
                        compact
                      />
                      <ToggleRow
                        label="Show Brand Badge"
                        checked={settings.showBrand}
                        onChange={(v) => updateField('showBrand', v)}
                        compact
                      />
                      <ToggleRow
                        label="Show SKU Code"
                        checked={settings.showSku}
                        onChange={(v) => updateField('showSku', v)}
                        compact
                      />
                      <ToggleRow
                        label="Show Description"
                        checked={settings.showDescription}
                        onChange={(v) => updateField('showDescription', v)}
                        compact
                      />
                      <ToggleRow
                        label="Show Stock Status Badge"
                        checked={settings.showStockStatus}
                        onChange={(v) => updateField('showStockStatus', v)}
                        compact
                      />
                    </div>
                  </div>
                </div>
              )}

              {activeTab === 'PRODUCTS' && (
                <div className="space-y-3.5">
                  <ToggleRow
                    label="Hide Out-of-Stock Products"
                    desc="Only include currently available items"
                    checked={settings.excludeOutOfStock}
                    onChange={(v) => updateField('excludeOutOfStock', v)}
                    compact
                  />

                  {/* Brands Enabled / Disabled Toggle Filter */}
                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-[11px] font-bold text-slate-300">
                        Brands Filter ({enabledBrandCount}/{allBrands.length} Enabled)
                      </span>
                      <div className="flex items-center gap-2 text-[10px]">
                        <button
                          type="button"
                          onClick={() => setSelectedBrands(null)}
                          className="text-emerald-400 hover:text-emerald-300 font-bold"
                        >
                          Enable All
                        </button>
                        <span className="text-slate-600">|</span>
                        <button
                          type="button"
                          onClick={() => setSelectedBrands([])}
                          className="text-rose-400 hover:text-rose-300 font-semibold"
                        >
                          Disable All
                        </button>
                      </div>
                    </div>

                    {allBrands.length > 6 && (
                      <input
                        type="text"
                        value={brandSearch}
                        onChange={(e) => setBrandSearch(e.target.value)}
                        placeholder="Search brand..."
                        className={`${inputCls} mb-2 py-1.5`}
                      />
                    )}

                    <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
                      {filteredBrandList.length === 0 ? (
                        <div className="text-[11px] text-slate-500 text-center py-3 bg-slate-950/50 rounded-xl border border-slate-800">
                          No brands match "{brandSearch}"
                        </div>
                      ) : (
                        filteredBrandList.map((brand) => {
                          const enabled =
                            selectedBrands === null || selectedBrands.includes(brand.key);
                          return (
                            <button
                              key={brand.key}
                              type="button"
                              onClick={() => toggleBrand(brand.key)}
                              className={`w-full flex items-center justify-between px-3 py-2 rounded-xl border text-left transition-all ${
                                enabled
                                  ? 'bg-emerald-500/10 border-emerald-500/40 text-white'
                                  : 'bg-slate-950/60 border-slate-800 text-slate-500 hover:border-slate-700'
                              }`}
                            >
                              <div className="flex items-center gap-2 min-w-0">
                                <span
                                  className={`truncate font-semibold text-[11px] ${
                                    enabled ? 'text-white' : 'line-through text-slate-500'
                                  }`}
                                >
                                  {brand.name}
                                </span>
                                <span className="text-[10px] font-bold text-slate-400 bg-slate-800 px-1.5 py-0.5 rounded-full shrink-0">
                                  {brand.count}
                                </span>
                              </div>
                              <div className="flex items-center gap-1.5 shrink-0">
                                <span
                                  className={`text-[9px] font-extrabold uppercase tracking-wider ${
                                    enabled ? 'text-emerald-400' : 'text-slate-500'
                                  }`}
                                >
                                  {enabled ? 'ON' : 'OFF'}
                                </span>
                                <span
                                  className={`w-8 h-4 rounded-full p-0.5 transition-colors flex items-center ${
                                    enabled ? 'bg-emerald-500 justify-end' : 'bg-slate-700 justify-start'
                                  }`}
                                >
                                  <span className="w-3 h-3 rounded-full bg-white shadow" />
                                </span>
                              </div>
                            </button>
                          );
                        })
                      )}
                    </div>
                  </div>

                  <Field label="Search Within Catalog">
                    <input
                      type="text"
                      value={productSearch}
                      onChange={(e) => setProductSearch(e.target.value)}
                      placeholder="Filter by name, SKU, brand..."
                      className={inputCls}
                    />
                  </Field>

                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-[11px] font-bold text-slate-300">
                        Categories Included
                      </span>
                      <div className="flex items-center gap-2 text-[10px]">
                        <button
                          type="button"
                          onClick={() => setSelectedCategories(null)}
                          className="text-sky-400 hover:text-sky-300 font-bold"
                        >
                          Select All
                        </button>
                        <span className="text-slate-600">|</span>
                        <button
                          type="button"
                          onClick={() => setSelectedCategories([])}
                          className="text-slate-400 hover:text-white font-semibold"
                        >
                          Clear
                        </button>
                      </div>
                    </div>

                    <div className="space-y-1.5 max-h-64 overflow-y-auto pr-1">
                      {allCategories.map((cat) => {
                        const checked =
                          selectedCategories === null || selectedCategories.includes(cat.key);
                        return (
                          <button
                            key={cat.key}
                            type="button"
                            onClick={() => toggleCategory(cat.key)}
                            className={`w-full flex items-center justify-between px-3 py-2 rounded-xl border text-left transition-all ${
                              checked
                                ? 'bg-sky-600/15 border-sky-500/40 text-white'
                                : 'bg-slate-950/60 border-slate-800 text-slate-400 hover:border-slate-700'
                            }`}
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <span
                                className={`w-4 h-4 rounded flex items-center justify-center border shrink-0 ${
                                  checked
                                    ? 'bg-sky-500 border-sky-500 text-white'
                                    : 'border-slate-600 bg-slate-900'
                                }`}
                              >
                                {checked && <Check className="w-3 h-3" />}
                              </span>
                              <span className="truncate font-semibold text-[11px]">{cat.name}</span>
                            </div>
                            <span className="text-[10px] font-bold text-slate-400 bg-slate-800 px-1.5 py-0.5 rounded-full shrink-0">
                              {cat.count}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* RIGHT: Live A4 Page Preview */}
          <div className="flex-1 flex flex-col bg-slate-950/90 min-w-0 min-h-0">
            {/* Preview Controls Bar */}
            <div className="px-4 py-2.5 bg-slate-900/90 border-b border-slate-800 flex flex-wrap items-center justify-between gap-2 shrink-0">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={previewPageIndex <= 0}
                  onClick={() => setPreviewPageIndex((i) => Math.max(0, i - 1))}
                  className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-slate-200 border border-slate-700"
                  title="Previous Page"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <span className="text-xs font-bold text-white min-w-[140px] text-center truncate">
                  {getPageLabel(previewPageIndex)}
                </span>
                <button
                  type="button"
                  disabled={previewPageIndex >= effectiveTotalPages - 1}
                  onClick={() =>
                    setPreviewPageIndex((i) => Math.min(effectiveTotalPages - 1, i + 1))
                  }
                  className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-slate-200 border border-slate-700"
                  title="Next Page"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
                <span className="text-[11px] text-slate-400 font-semibold hidden sm:inline">
                  ({previewPageIndex + 1} / {effectiveTotalPages})
                </span>
              </div>

              <div className="flex items-center gap-1.5">
                <span className="text-[10px] text-slate-500 uppercase font-bold mr-1">Zoom</span>
                {[0.5, 0.62, 0.78, 0.95].map((z) => (
                  <button
                    key={z}
                    type="button"
                    onClick={() => setZoom(z)}
                    className={`px-2 py-1 rounded-lg text-[10px] font-bold border transition-all ${
                      zoom === z
                        ? 'bg-sky-600 border-sky-500 text-white'
                        : 'bg-slate-800 border-slate-700 text-slate-400 hover:text-white'
                    }`}
                  >
                    {Math.round(z * 100)}%
                  </button>
                ))}
              </div>
            </div>

            {/* Scaled Live Preview Canvas */}
            <div className="flex-1 overflow-auto p-4 sm:p-6 flex justify-center items-start bg-[radial-gradient(#1e293b_1px,transparent_1px)] [background-size:18px_18px]">
              <div
                className="relative shrink-0 rounded-sm overflow-hidden shadow-2xl shadow-black/70 ring-1 ring-slate-700/80"
                style={{ width: scaledWidth, height: scaledHeight }}
              >
                <iframe
                  title="Catalog A4 Preview"
                  srcDoc={previewHtml}
                  scrolling="no"
                  style={{
                    width: '794px',
                    height: '1123px',
                    border: 'none',
                    transform: `scale(${zoom})`,
                    transformOrigin: 'top left',
                    background: '#ffffff',
                  }}
                />
              </div>
            </div>
          </div>
        </div>

        {/* Bottom Action Footer */}
        <div className="px-4 sm:px-6 py-3 bg-slate-950 border-t border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={handleReset}
              className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700 text-xs font-semibold transition-all"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reset
            </button>
            <p className="text-[11px] text-slate-400 hidden md:block">
              In the Print dialog: select <strong className="text-slate-200">Save as PDF</strong>, Paper{' '}
              <strong className="text-slate-200">A4</strong>, Margins{' '}
              <strong className="text-slate-200">None</strong> &amp; enable{' '}
              <strong className="text-slate-200">Background graphics</strong>.
            </p>
          </div>

          <div className="flex items-center gap-2.5 justify-end">
            <button
              type="button"
              onClick={() => handleExport(false)}
              className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-white border border-slate-700 text-xs font-bold transition-all active:scale-95"
            >
              <Eye className="w-4 h-4 text-sky-400" />
              Open Full Preview
            </button>
            <button
              type="button"
              onClick={() => handleExport(true)}
              className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold shadow-lg shadow-rose-950/40 transition-all active:scale-95"
            >
              <FileDown className="w-4 h-4" />
              Download / Print PDF
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

const inputCls =
  'w-full bg-slate-950 border border-slate-800 text-white rounded-xl px-3 py-2 text-xs focus:outline-none focus:border-sky-500 placeholder:text-slate-600';

const Field = ({ label, children }) => (
  <div>
    <label className="block text-[11px] font-semibold text-slate-300 mb-1">{label}</label>
    {children}
  </div>
);

const ToggleRow = ({ label, desc, checked, onChange, compact = false }) => (
  <button
    type="button"
    onClick={() => onChange(!checked)}
    className={`w-full flex items-center justify-between gap-3 rounded-xl border text-left transition-all ${
      compact ? 'px-3 py-2' : 'px-3.5 py-2.5'
    } ${
      checked
        ? 'bg-sky-600/10 border-sky-500/40'
        : 'bg-slate-950/60 border-slate-800 hover:border-slate-700'
    }`}
  >
    <div className="min-w-0">
      <div className="text-[11px] font-bold text-white leading-tight">{label}</div>
      {desc && <div className="text-[10px] text-slate-400 mt-0.5 leading-snug">{desc}</div>}
    </div>
    <span
      className={`w-9 h-5 rounded-full p-0.5 transition-colors shrink-0 flex items-center ${
        checked ? 'bg-sky-500 justify-end' : 'bg-slate-700 justify-start'
      }`}
    >
      <span className="w-4 h-4 rounded-full bg-white shadow" />
    </span>
  </button>
);
