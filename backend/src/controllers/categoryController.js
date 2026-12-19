import mongoose from 'mongoose';
import { Category } from '../models/Category.js';
import { Product } from '../models/Product.js';

const DEFAULT_CATEGORIES = [
  'Pipes & Fittings',
  'Brass C.P. Fittings',
  'Valves & Diverters',
  'Sanitaryware',
  'Bath Accessories',
];

// @desc    Get all product categories with product counts
// @route   GET /api/categories
export const getCategories = async (req, res) => {
  try {
    const includeInactive = req.query.includeInactive === 'true';
    const filter = includeInactive ? {} : { isActive: { $ne: false } };

    // Auto-seed default categories only if the collection has never been populated
    const totalCount = await Category.countDocuments();
    if (totalCount === 0) {
      const existingProdCats = await Product.distinct('category', { isActive: { $ne: false } });
      const combined = Array.from(new Set([...DEFAULT_CATEGORIES, ...existingProdCats.filter(Boolean)]));

      const seedDocs = combined.map((name, idx) => ({
        name,
        order: idx,
        isActive: true,
      }));

      await Category.insertMany(seedDocs, { ordered: false }).catch(() => {});
    }

    const categories = await Category.find(filter).sort({ order: 1, name: 1 });

    // Get active product counts for each category
    const productCounts = await Product.aggregate([
      { $match: { isActive: { $ne: false } } },
      { $group: { _id: '$category', count: { $sum: 1 } } }
    ]);

    const countMap = {};
    productCounts.forEach(pc => {
      if (pc._id) countMap[pc._id] = pc.count;
    });

    const categoriesWithCount = categories.map(cat => ({
      _id: cat._id,
      name: cat.name,
      description: cat.description,
      order: cat.order,
      productCount: countMap[cat.name] || 0,
      createdAt: cat.createdAt,
    }));

    res.json({
      success: true,
      count: categoriesWithCount.length,
      categories: categoriesWithCount,
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Create new product category
// @route   POST /api/categories
export const createCategory = async (req, res) => {
  try {
    const { name, description } = req.body;

    if (!name || !name.trim()) {
      return res.status(400).json({ success: false, message: 'Category name is required' });
    }

    const trimmedName = name.trim();

    // Check if category already exists (case-insensitive)
    const existing = await Category.findOne({
      name: { $regex: new RegExp(`^${trimmedName.replace(/[-\/\\^$*+?.()|[\]{}]/g, '\\$&')}$`, 'i') }
    });

    if (existing) {
      if (existing.isActive !== false) {
        return res.status(400).json({ success: false, message: 'Category already exists' });
      }
      // Reactivate previously soft-deleted category
      existing.isActive = true;
      existing.deletedAt = null;
      existing.deletedBy = null;
      if (description !== undefined) existing.description = description.trim();
      await existing.save();

      return res.status(201).json({
        success: true,
        category: {
          _id: existing._id,
          name: existing.name,
          description: existing.description,
          productCount: 0,
        },
        message: `Category "${existing.name}" restored and activated successfully`,
      });
    }

    const category = await Category.create({
      name: trimmedName,
      description: description ? description.trim() : '',
      createdBy: req.user?._id,
    });

    res.status(201).json({
      success: true,
      category: {
        _id: category._id,
        name: category.name,
        description: category.description,
        productCount: 0,
      },
      message: `Category "${category.name}" created successfully`,
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Soft delete category
// @route   DELETE /api/categories/:id
export const deleteCategory = async (req, res) => {
  try {
    const { id } = req.params;

    const category = await Category.findByIdAndUpdate(
      id,
      {
        isActive: false,
        deletedAt: new Date(),
        deletedBy: req.user?._id || null,
      },
      { new: true }
    );
    if (!category) {
      return res.status(404).json({ success: false, message: 'Category not found' });
    }

    res.json({
      success: true,
      message: `Category "${category.name}" archived (soft deleted) successfully`,
      category,
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Bulk update manual order for categories (drag-and-drop)
// @route   PUT /api/categories/reorder
export const reorderCategories = async (req, res) => {
  try {
    const { items } = req.body;
    if (!Array.isArray(items) || items.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'Please provide a non-empty array of { id, order } items.',
      });
    }

    const validUpdates = items
      .map((entry, idx) => {
        const id = entry?.id || entry?._id;
        const parsedOrder = Number(entry?.order);
        return {
          id: id ? String(id).trim() : '',
          order: Number.isFinite(parsedOrder) ? Math.round(parsedOrder) : idx,
        };
      })
      .filter((u) => u.id && mongoose.isValidObjectId(u.id));

    if (validUpdates.length === 0) {
      return res.status(400).json({ success: false, message: 'No valid category IDs found.' });
    }

    const ops = validUpdates.map((u) => ({
      updateOne: {
        filter: { _id: u.id },
        update: { $set: { order: u.order } },
      },
    }));
    await Category.bulkWrite(ops, { ordered: false });

    const io = req.app.get('io');
    if (io) {
      io.emit('catalog:reordered', { categories: true, updatedAt: new Date().toISOString() });
    }

    res.json({
      success: true,
      updatedCount: validUpdates.length,
      message: `Saved manual order for ${validUpdates.length} category(ies).`,
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Restore soft-deleted category
// @route   PATCH /api/categories/:id/restore
export const restoreCategory = async (req, res) => {
  try {
    const category = await Category.findByIdAndUpdate(
      req.params.id,
      { isActive: true, deletedAt: null, deletedBy: null },
      { new: true }
    );
    if (!category) {
      return res.status(404).json({ success: false, message: 'Category not found' });
    }
    res.json({
      success: true,
      message: `Category "${category.name}" restored successfully`,
      category,
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};
