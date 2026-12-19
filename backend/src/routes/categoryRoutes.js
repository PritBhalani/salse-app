import express from 'express';
import {
  getCategories,
  createCategory,
  deleteCategory,
  restoreCategory,
  reorderCategories,
} from '../controllers/categoryController.js';
import { protect, authorize } from '../middleware/auth.js';

const router = express.Router();

// Must come before /:id
router.put('/reorder', protect, authorize('ADMIN', 'WAREHOUSE'), reorderCategories);

router
  .route('/')
  .get(protect, getCategories)
  .post(protect, authorize('ADMIN', 'WAREHOUSE'), createCategory);

router
  .route('/:id')
  .delete(protect, authorize('ADMIN', 'WAREHOUSE'), deleteCategory);

router.patch('/:id/restore', protect, authorize('ADMIN', 'WAREHOUSE'), restoreCategory);

export default router;
