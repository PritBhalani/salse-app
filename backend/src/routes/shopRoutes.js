import express from 'express';
import {
  getShops,
  getShopById,
  createShop,
  updateShop,
  deleteShop,
  restoreShop,
  updateSalesmanAssignment,
  addShopPartner,
  removeShopPartner,
} from '../controllers/shopController.js';
import { protect, authorize } from '../middleware/auth.js';

const router = express.Router();

router
  .route('/')
  .get(protect, getShops)
  .post(protect, authorize('ADMIN', 'SALESMAN', 'WAREHOUSE'), createShop);

router
  .route('/:id')
  .get(protect, getShopById)
  .put(protect, authorize('ADMIN', 'WAREHOUSE', 'SALESMAN'), updateShop)
  .delete(protect, authorize('ADMIN', 'WAREHOUSE'), deleteShop);

router.patch('/:id/restore', protect, authorize('ADMIN', 'WAREHOUSE'), restoreShop);
router.patch('/:id/salesman-assignment', protect, authorize('ADMIN', 'WAREHOUSE'), updateSalesmanAssignment);
router.post('/:id/partners', protect, authorize('ADMIN', 'WAREHOUSE', 'SALESMAN'), addShopPartner);
router.delete('/:id/partners/:userId', protect, authorize('ADMIN', 'WAREHOUSE'), removeShopPartner);

export default router;
