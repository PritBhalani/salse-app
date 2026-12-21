import mongoose from 'mongoose';
import { Product } from '../models/Product.js';
import { Category } from '../models/Category.js';
import { sendShopOwnerNotification } from '../services/notificationService.js';
import { translateProductName } from '../utils/translator.js';

// Format image URL so mobile apps (React Native) always receive absolute URLs
const formatImageUrl = (req, url) => {
  if (!url || typeof url !== 'string') return '';
  if (url.startsWith('http://') || url.startsWith('https://')) return url;
  const protocol = req.headers['x-forwarded-proto'] || req.protocol || 'https';
  const host = req.get('host') || 'salse-app.onrender.com';
  return `${protocol}://${host}${url.startsWith('/') ? '' : '/'}${url}`;
};

const normalizeLabel = (val) => String(val || '').trim().replace(/\s+/g, ' ');
const escapeRegex = (val) => val.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const buildInsensitiveExactRegex = (val) => {
  const cleaned = normalizeLabel(val);
  if (!cleaned) return null;
  const pattern = cleaned.split(' ').map(escapeRegex).join('\\s+');
  return new RegExp(`^${pattern}$`, 'i');
};

/**
 * Reuses the canonical casing of an existing active brand/category so inputs
 * like "n star" or "N star" automatically match "N STAR".
 */
const resolveCanonicalLabel = async (field, rawValue, excludeId = null) => {
  const cleaned = normalizeLabel(rawValue);
  if (!cleaned) return '';
  const regex = buildInsensitiveExactRegex(cleaned);
  if (!regex) return '';

  const filter = { [field]: regex, isActive: { $ne: false } };
  if (excludeId) filter._id = { $ne: excludeId };

  const matches = await Product.find(filter);
  if (!matches || matches.length === 0) return cleaned;

  const counts = new Map();
  for (const doc of matches) {
    const label = normalizeLabel(doc[field]);
    if (!label) continue;
    counts.set(label, (counts.get(label) || 0) + 1);
  }

  let best = cleaned;
  let bestCount = -1;
  for (const [label, count] of counts.entries()) {
    if (count > bestCount) {
      best = label;
      bestCount = count;
    }
  }
  return best;
};

const formatProductDoc = (req, p) => {
  if (!p) return p;
  const doc = p.toObject ? p.toObject() : { ...p };
  if (doc.imageUrl) {
    doc.imageUrl = formatImageUrl(req, doc.imageUrl);
  }
  return doc;
};

// @desc    Get all products with category, brand and search filters (supports lean & pagination)
// @route   GET /api/products
export const getProducts = async (req, res) => {
  try {
    const { category, brand, search, inStockOnly, includeInactive, inactiveOnly, page, limit } = req.query;
    const filter = {};

    if (inactiveOnly === 'true') {
      filter.isActive = false;
    } else if (includeInactive !== 'true') {
      filter.isActive = { $ne: false };
    }

    if (category && category !== 'ALL') {
      const catRegex = buildInsensitiveExactRegex(category);
      if (catRegex) filter.category = catRegex;
    }
    if (brand && brand !== 'ALL') {
      const brandRegex = buildInsensitiveExactRegex(brand);
      if (brandRegex) filter.brand = brandRegex;
    }
    if (inStockOnly === 'true') {
      filter.isOutOfStock = false;
    }
    if (search && search.trim()) {
      const safeSearch = search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      filter.$or = [
        { name: { $regex: safeSearch, $options: 'i' } },
        { nameGu: { $regex: safeSearch, $options: 'i' } },
        { nameHi: { $regex: safeSearch, $options: 'i' } },
        { sku: { $regex: safeSearch, $options: 'i' } },
        { brand: { $regex: safeSearch, $options: 'i' } },
        { category: { $regex: safeSearch, $options: 'i' } },
      ];
    }

    let query = Product.find(filter).sort({ category: 1, displayOrder: 1, name: 1 });

    if (typeof query.lean === 'function') {
      query = query.lean();
    }

    const products = await query;

    // Fetch manual category ordering (safe fallback if categories collection is unavailable)
    const categoryOrderMap = new Map();
    try {
      if (Category && typeof Category.find === 'function') {
        let catQuery = Category.find({ isActive: { $ne: false } });
        if (typeof catQuery.select === 'function') catQuery = catQuery.select('name order');
        if (typeof catQuery.lean === 'function') catQuery = catQuery.lean();
        const cats = await catQuery;
        if (Array.isArray(cats)) {
          for (const c of cats) {
            const key = normalizeLabel(c.name).toLowerCase();
            if (key) {
              const ord = Number(c.order);
              categoryOrderMap.set(key, Number.isFinite(ord) ? ord : 999999);
            }
          }
        }
      }
    } catch {
      // Ignore category lookup errors and fall back to alphabetical category sorting
    }

    const getDisplayOrder = (doc) => {
      const n = Number(doc?.displayOrder);
      return Number.isFinite(n) && doc?.displayOrder !== null && doc?.displayOrder !== undefined
        ? n
        : 999999;
    };
    const getCatOrder = (doc) => {
      const key = normalizeLabel(doc?.category).toLowerCase();
      return categoryOrderMap.has(key) ? categoryOrderMap.get(key) : 999999;
    };

    const getMixGroup = (doc) => {
      const n = Number(doc?.mixOrderGroup);
      return doc?.mixOrderGroup !== null && doc?.mixOrderGroup !== undefined && Number.isFinite(n)
        ? n
        : null;
    };
    const getEffectiveCatOrder = (doc) => {
      const mg = getMixGroup(doc);
      return mg !== null ? mg : getCatOrder(doc);
    };

    // Deterministic strict-weak-order sort (always transitive, zero collisions):
    // Tuple for mixed items   : [mixOrderGroup, 0, displayOrder, name]
    // Tuple for unmixed items : [categoryOrder, 1, categoryName, displayOrder, name]
    let sorted = [...products].sort((a, b) => {
      const effDiff = getEffectiveCatOrder(a) - getEffectiveCatOrder(b);
      if (effDiff !== 0) return effDiff;

      const mixA = getMixGroup(a);
      const mixB = getMixGroup(b);
      const isMixA = mixA !== null ? 0 : 1;
      const isMixB = mixB !== null ? 0 : 1;
      if (isMixA !== isMixB) return isMixA - isMixB;

      if (mixA !== null && mixB !== null) {
        const prodOrdDiff = getDisplayOrder(a) - getDisplayOrder(b);
        if (prodOrdDiff !== 0) return prodOrdDiff;
        return String(a.name || '').localeCompare(String(b.name || ''));
      }

      const catCmp = String(a.category || '').localeCompare(String(b.category || ''));
      if (catCmp !== 0) return catCmp;
      const prodOrdDiff = getDisplayOrder(a) - getDisplayOrder(b);
      if (prodOrdDiff !== 0) return prodOrdDiff;
      return String(a.name || '').localeCompare(String(b.name || ''));
    });

    if (page && limit) {
      const p = Math.max(1, parseInt(page, 10) || 1);
      const l = Math.max(1, parseInt(limit, 10) || 50);
      const skip = (p - 1) * l;
      sorted = sorted.slice(skip, skip + l);
    }

    const formatted = sorted.map((p) => formatProductDoc(req, p));
    res.json({ success: true, count: formatted.length, products: formatted });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Get single product
// @route   GET /api/products/:id
export const getProductById = async (req, res) => {
  try {
    const product = await Product.findById(req.params.id);
    if (!product) {
      return res.status(404).json({ success: false, message: 'Product not found' });
    }
    res.json({ success: true, product: formatProductDoc(req, product) });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Create product (Warehouse / Admin)
// @route   POST /api/products
export const createProduct = async (req, res) => {
  try {
    const {
      name,
      nameGu,
      nameHi,
      sku,
      category,
      brand,
      uom,
      boxQuantity,
      basePrice,
      gstPercentage,
      stockQuantity,
      imageUrl,
      description,
      hasVariants,
      variants,
      notifyShopOwners = true,
    } = req.body;

    const trimmedName = name?.trim();
    if (!trimmedName) {
      return res.status(400).json({ success: false, message: 'Product name is required' });
    }

    // Prevent duplicate active product names (case-insensitive exact match)
    const escapedName = trimmedName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const existingProduct = await Product.findOne({
      name: { $regex: `^${escapedName}$`, $options: 'i' },
      isActive: { $ne: false },
    });

    if (existingProduct) {
      return res.status(400).json({
        success: false,
        message: `A product with the name "${existingProduct.name}" already exists in the catalog!`,
      });
    }

    const parsedVariants = Array.isArray(variants) ? variants : [];
    const isVarMode = Boolean(hasVariants && parsedVariants.length > 0);

    let finalBasePrice = parseFloat(basePrice) || 0;
    let finalStockQty = stockQuantity !== undefined && stockQuantity !== '' && stockQuantity !== null
      ? parseInt(stockQuantity, 10) || 0
      : 0;
    let finalBoxQty = boxQuantity !== undefined && boxQuantity !== '' && boxQuantity !== null
      ? parseInt(boxQuantity, 10) || 1
      : 1;

    if (isVarMode && parsedVariants.length > 0) {
      finalBasePrice = parsedVariants[0].basePrice || finalBasePrice;
      finalBoxQty = parsedVariants[0].boxQuantity || finalBoxQty;
      finalStockQty = parsedVariants.reduce((sum, v) => sum + (parseInt(v.stockQuantity, 10) || 0), 0);
    }

    const resolvedCategory = await resolveCanonicalLabel('category', category);
    const resolvedBrand = await resolveCanonicalLabel('brand', brand);

    const product = await Product.create({
      name: trimmedName,
      nameGu: typeof nameGu === 'string' ? nameGu.trim() : '',
      nameHi: typeof nameHi === 'string' ? nameHi.trim() : '',
      sku: sku || `SKU-${Date.now().toString().slice(-6)}`,
      category: resolvedCategory,
      brand: resolvedBrand,
      uom: uom || 'Pcs',
      boxQuantity: finalBoxQty,
      basePrice: finalBasePrice,
      gstPercentage: gstPercentage !== undefined ? parseFloat(gstPercentage) : 18,
      stockQuantity: finalStockQty,
      isOutOfStock: finalStockQty <= 0,
      imageUrl,
      description,
      hasVariants: isVarMode,
      variants: parsedVariants,
    });

    const formattedProduct = formatProductDoc(req, product);

    // Notify all Shop Owners when a new product is added (non-blocking)
    if (notifyShopOwners !== false) {
      const io = req.app.get('io');
      sendShopOwnerNotification({
        title: '🆕 New Product Added!',
        body: `${product.name}${product.brand ? ` (${product.brand})` : ''} — ₹${product.basePrice}/${product.uom || 'Pc'} is now available in our catalog.`,
        type: 'NEW_PRODUCT',
        productId: product._id,
        imageUrl: formattedProduct.imageUrl || '',
        data: {
          productName: product.name,
          brand: product.brand || '',
          category: product.category || '',
          basePrice: product.basePrice,
        },
        sentBy: req.user?._id || null,
        io,
      }).catch((notifErr) => {
        console.warn('New product notification error:', notifErr.message);
      });
    }

    res.status(201).json({ success: true, product: formattedProduct });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Update product (Warehouse / Admin)
// @route   PUT /api/products/:id
export const updateProduct = async (req, res) => {
  try {
    const updateData = { ...req.body };

    // Prevent duplicate product names (case-insensitive)
    if (updateData.name) {
      const trimmedName = updateData.name.trim();
      if (!trimmedName) {
        return res.status(400).json({ success: false, message: 'Product name cannot be empty' });
      }

      const escapedName = trimmedName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const existingProduct = await Product.findOne({
        _id: { $ne: req.params.id },
        name: { $regex: `^${escapedName}$`, $options: 'i' },
        isActive: { $ne: false },
      });

      if (existingProduct) {
        return res.status(400).json({
          success: false,
          message: `Another product with the name "${existingProduct.name}" already exists in the catalog!`,
        });
      }

      updateData.name = trimmedName;
    }

    if (updateData.category !== undefined) {
      updateData.category = await resolveCanonicalLabel('category', updateData.category, req.params.id);
    }
    if (updateData.brand !== undefined) {
      updateData.brand = await resolveCanonicalLabel('brand', updateData.brand, req.params.id);
    }

    if (updateData.hasVariants && Array.isArray(updateData.variants) && updateData.variants.length > 0) {
      updateData.stockQuantity = updateData.variants.reduce((sum, v) => sum + (parseInt(v.stockQuantity, 10) || 0), 0);
      updateData.basePrice = updateData.variants[0].basePrice || updateData.basePrice;
    }

    if (updateData.stockQuantity !== undefined) {
      updateData.stockQuantity = updateData.stockQuantity === '' || updateData.stockQuantity === null
        ? 0
        : parseInt(updateData.stockQuantity, 10) || 0;
      updateData.isOutOfStock = updateData.stockQuantity <= 0;
    }

    if (updateData.boxQuantity !== undefined) {
      updateData.boxQuantity = updateData.boxQuantity === '' || updateData.boxQuantity === null
        ? 1
        : parseInt(updateData.boxQuantity, 10) || 1;
    }

    const product = await Product.findByIdAndUpdate(req.params.id, updateData, {
      new: true,
      runValidators: true,
    });

    if (!product) {
      return res.status(404).json({ success: false, message: 'Product not found' });
    }

    res.json({ success: true, product });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Quick toggle Out-of-Stock status (Warehouse Department)
// @route   PATCH /api/products/:id/toggle-stock
export const toggleStockStatus = async (req, res) => {
  try {
    const product = await Product.findById(req.params.id);
    if (!product) {
      return res.status(404).json({ success: false, message: 'Product not found' });
    }

    product.isOutOfStock = !product.isOutOfStock;
    await product.save();

    res.json({
      success: true,
      product,
      message: `Product is now ${product.isOutOfStock ? 'OUT OF STOCK' : 'IN STOCK'}`,
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Add / Restock quantity when new inventory arrives at warehouse
// @route   POST /api/products/:id/add-stock
export const addStockToProduct = async (req, res) => {
  try {
    const product = await Product.findById(req.params.id);
    if (!product) {
      return res.status(404).json({ success: false, message: 'Product not found' });
    }

    const { addedQuantity, addedBoxes, variantAdditions, autoInStock = true } = req.body;

    if (product.hasVariants && Array.isArray(product.variants) && product.variants.length > 0) {
      // If variant additions provided
      if (Array.isArray(variantAdditions) && variantAdditions.length > 0) {
        variantAdditions.forEach((addition) => {
          let v = null;
          if (addition.variantId) {
            v = product.variants.id ? product.variants.id(addition.variantId) : null;
          }
          if (!v && addition._id) {
            v = product.variants.find((item) => item._id && item._id.toString() === addition._id.toString());
          }
          if (!v && addition.size) {
            v = product.variants.find((item) => item.size === addition.size);
          }

          if (v) {
            const qtyToAdd =
              (parseInt(addition.addedQuantity, 10) || 0) +
              (parseInt(addition.addedBoxes, 10) || 0) * (v.boxQuantity || 1);
            if (qtyToAdd !== 0) {
              v.stockQuantity = Math.max(0, (v.stockQuantity || 0) + qtyToAdd);
              if (v.stockQuantity > 0 && autoInStock) {
                v.isOutOfStock = false;
              }
            }
          }
        });
      } else if (addedQuantity || addedBoxes) {
        const qtyToAdd =
          (parseInt(addedQuantity, 10) || 0) +
          (parseInt(addedBoxes, 10) || 0) * (product.boxQuantity || 1);
        if (qtyToAdd !== 0 && product.variants.length > 0) {
          product.variants[0].stockQuantity = Math.max(0, (product.variants[0].stockQuantity || 0) + qtyToAdd);
          if (product.variants[0].stockQuantity > 0 && autoInStock) {
            product.variants[0].isOutOfStock = false;
          }
        }
      }

      // Recompute total stock
      product.stockQuantity = product.variants.reduce((sum, v) => sum + (v.stockQuantity || 0), 0);
      if (product.stockQuantity > 0 && autoInStock) {
        product.isOutOfStock = false;
      }
    } else {
      // Standard product without variants
      const boxQty = product.boxQuantity || 1;
      const qtyToAdd =
        (parseInt(addedQuantity, 10) || 0) +
        (parseInt(addedBoxes, 10) || 0) * boxQty;

      if (qtyToAdd !== 0) {
        product.stockQuantity = Math.max(0, (product.stockQuantity || 0) + qtyToAdd);
        if (product.stockQuantity > 0 && autoInStock) {
          product.isOutOfStock = false;
        }
      }
    }

    await product.save();

    res.json({
      success: true,
      product,
      message: `Stock updated successfully. Live warehouse stock: ${product.stockQuantity} Pcs`,
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Soft delete product (preserves historical order & ledger references)
// @route   DELETE /api/products/:id
export const deleteProduct = async (req, res) => {
  try {
    const product = await Product.findByIdAndUpdate(
      req.params.id,
      {
        isActive: false,
        isOutOfStock: true,
        deletedAt: new Date(),
        deletedBy: req.user?._id || null,
      },
      { new: true }
    );
    if (!product) {
      return res.status(404).json({ success: false, message: 'Product not found' });
    }
    res.json({
      success: true,
      message: `Product "${product.name}" archived (soft deleted) successfully`,
      product,
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Bulk update manual display order for products (single or combined categories)
// @route   PUT /api/products/reorder
export const reorderProducts = async (req, res) => {
  try {
    const { items, mixOrderGroup = null, clearMix = false } = req.body;
    if (!Array.isArray(items) || items.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'Please provide a non-empty array of { id, displayOrder } items.',
      });
    }

    const parsedMixGroup =
      mixOrderGroup !== null && mixOrderGroup !== undefined && Number.isFinite(Number(mixOrderGroup))
        ? Math.round(Number(mixOrderGroup))
        : null;

    const validUpdates = items
      .map((entry, idx) => {
        const id = entry?.id || entry?._id;
        const parsedOrder = Number(entry?.displayOrder);
        const setDoc = {
          displayOrder: Number.isFinite(parsedOrder) ? Math.round(parsedOrder) : idx + 1,
        };
        if (parsedMixGroup !== null) {
          setDoc.mixOrderGroup = parsedMixGroup;
        } else if (clearMix) {
          setDoc.mixOrderGroup = null;
        }
        return {
          id: id ? String(id).trim() : '',
          setDoc,
        };
      })
      .filter((u) => {
        if (!u.id) return false;
        if (process.env.MONGODB_URI && !mongoose.isValidObjectId(u.id)) return false;
        return true;
      });

    if (validUpdates.length === 0) {
      return res.status(400).json({ success: false, message: 'No valid product IDs found.' });
    }

    if (typeof Product.bulkWrite === 'function') {
      const ops = validUpdates.map((u) => ({
        updateOne: {
          filter: { _id: u.id },
          update: { $set: u.setDoc },
        },
      }));
      await Product.bulkWrite(ops, { ordered: false });
    } else {
      await Promise.all(
        validUpdates.map((u) => Product.findByIdAndUpdate(u.id, u.setDoc, { new: true }))
      );
    }

    // Notify connected clients that catalog order changed (optional real-time refresh)
    const io = req.app.get('io');
    if (io) {
      io.emit('catalog:reordered', {
        count: validUpdates.length,
        combined: parsedMixGroup !== null,
        updatedAt: new Date().toISOString(),
      });
    }

    res.json({
      success: true,
      updatedCount: validUpdates.length,
      message:
        parsedMixGroup !== null
          ? `Saved combined manual order for ${validUpdates.length} product(s).`
          : `Saved manual order for ${validUpdates.length} product(s).`,
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Auto-translate product name(s) into Gujarati and/or Hindi
// @route   POST /api/products/auto-translate
export const autoTranslateProducts = async (req, res) => {
  try {
    const { mode = 'single', text = '', overwrite = false, langs = ['gu', 'hi'] } = req.body || {};
    const wantGu = Array.isArray(langs) ? langs.includes('gu') : true;
    const wantHi = Array.isArray(langs) ? langs.includes('hi') : true;

    // 1. Single-product preview mode (used in Add/Edit Product modal)
    if (mode !== 'bulk') {
      const cleaned = String(text || '').trim();
      if (!cleaned) {
        return res.status(400).json({ success: false, message: 'Product name text is required.' });
      }
      const [guRes, hiRes] = await Promise.all([
        wantGu ? translateProductName(cleaned, 'gu') : Promise.resolve({ text: '', source: 'skip' }),
        wantHi ? translateProductName(cleaned, 'hi') : Promise.resolve({ text: '', source: 'skip' }),
      ]);
      return res.json({
        success: true,
        nameGu: guRes.text,
        nameHi: hiRes.text,
        sources: { gu: guRes.source, hi: hiRes.source },
      });
    }

    // 2. Bulk-fill mode for all existing active products
    const allProducts = await Product.find({ isActive: { $ne: false } });
    const targets = allProducts.filter((p) => {
      const needsGu = wantGu && (overwrite || !String(p.nameGu || '').trim());
      const needsHi = wantHi && (overwrite || !String(p.nameHi || '').trim());
      return needsGu || needsHi;
    });

    if (targets.length === 0) {
      return res.json({
        success: true,
        updatedCount: 0,
        onlineCount: 0,
        glossaryCount: 0,
        message: 'All products already have Gujarati/Hindi names.',
      });
    }

    const CONCURRENCY = 5;
    let updatedCount = 0;
    let onlineCount = 0;
    let glossaryCount = 0;
    const bulkOps = [];

    for (let i = 0; i < targets.length; i += CONCURRENCY) {
      const batch = targets.slice(i, i + CONCURRENCY);
      const results = await Promise.all(
        batch.map(async (p) => {
          const setDoc = {};
          let usedOnline = false;
          let usedGlossary = false;

          if (wantGu && (overwrite || !String(p.nameGu || '').trim())) {
            const gu = await translateProductName(p.name, 'gu');
            if (gu.text) {
              setDoc.nameGu = gu.text;
              if (gu.source === 'online') usedOnline = true;
              if (gu.source === 'glossary') usedGlossary = true;
            }
          }
          if (wantHi && (overwrite || !String(p.nameHi || '').trim())) {
            const hi = await translateProductName(p.name, 'hi');
            if (hi.text) {
              setDoc.nameHi = hi.text;
              if (hi.source === 'online') usedOnline = true;
              if (hi.source === 'glossary') usedGlossary = true;
            }
          }
          return { id: p._id, setDoc, usedOnline, usedGlossary };
        })
      );

      for (const r of results) {
        if (Object.keys(r.setDoc).length === 0) continue;
        updatedCount += 1;
        if (r.usedOnline) onlineCount += 1;
        if (r.usedGlossary) glossaryCount += 1;
        bulkOps.push({
          updateOne: {
            filter: { _id: r.id },
            update: { $set: r.setDoc },
          },
        });
      }
    }

    if (bulkOps.length > 0) {
      if (typeof Product.bulkWrite === 'function') {
        await Product.bulkWrite(bulkOps, { ordered: false });
      } else {
        await Promise.all(
          bulkOps.map((op) =>
            Product.findByIdAndUpdate(op.updateOne.filter._id, op.updateOne.update.$set, { new: true })
          )
        );
      }
    }

    const io = req.app.get('io');
    if (io && updatedCount > 0) {
      io.emit('catalog:reordered', { translated: true, updatedCount, updatedAt: new Date().toISOString() });
    }

    res.json({
      success: true,
      updatedCount,
      totalChecked: allProducts.length,
      onlineCount,
      glossaryCount,
      message: `Translated ${updatedCount} product(s) successfully.`,
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Restore a soft-deleted product
// @route   PATCH /api/products/:id/restore
export const restoreProduct = async (req, res) => {
  try {
    const existing = await Product.findById(req.params.id);
    if (!existing) {
      return res.status(404).json({ success: false, message: 'Product not found' });
    }

    const escapedName = existing.name.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const conflict = await Product.findOne({
      _id: { $ne: existing._id },
      name: { $regex: `^${escapedName}$`, $options: 'i' },
      isActive: { $ne: false },
    });
    if (conflict) {
      return res.status(400).json({
        success: false,
        message: `Cannot restore: another active product named "${conflict.name}" already exists`,
      });
    }

    const product = await Product.findByIdAndUpdate(
      req.params.id,
      {
        isActive: true,
        isOutOfStock: (existing.stockQuantity || 0) <= 0,
        deletedAt: null,
        deletedBy: null,
      },
      { new: true }
    );

    res.json({
      success: true,
      message: `Product "${product.name}" restored successfully`,
      product,
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};
