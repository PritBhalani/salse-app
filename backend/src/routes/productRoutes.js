import express from 'express';
import {
  getProducts,
  getProductById,
  createProduct,
  updateProduct,
  toggleStockStatus,
  addStockToProduct,
  deleteProduct,
  restoreProduct,
  reorderProducts,
  autoTranslateProducts,
} from '../controllers/productController.js';
import { protect, authorize } from '../middleware/auth.js';

const router = express.Router();

// Must come before /:id so Express doesn't treat them as product IDs
router.put('/reorder', protect, authorize('ADMIN', 'WAREHOUSE'), reorderProducts);
router.post('/auto-translate', protect, authorize('ADMIN', 'WAREHOUSE'), autoTranslateProducts);

router
  .route('/')
  .get(protect, getProducts)
  .post(protect, authorize('ADMIN', 'WAREHOUSE'), createProduct);

router.patch('/:id/toggle-stock', protect, authorize('ADMIN', 'WAREHOUSE'), toggleStockStatus);
router.post('/:id/add-stock', protect, authorize('ADMIN', 'WAREHOUSE'), addStockToProduct);
router.patch('/:id/add-stock', protect, authorize('ADMIN', 'WAREHOUSE'), addStockToProduct);
router.patch('/:id/restore', protect, authorize('ADMIN', 'WAREHOUSE'), restoreProduct);

router
  .route('/:id')
  .get(protect, getProductById)
  .put(protect, authorize('ADMIN', 'WAREHOUSE'), updateProduct)
  .delete(protect, authorize('ADMIN', 'WAREHOUSE'), deleteProduct);

export default router;
