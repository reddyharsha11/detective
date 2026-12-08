import express from 'express';
import {
  reportFoundItem,
  reportLostItem,
  listItems,
  getItemById,
  getItemMatches,
  createFoundItemSchema,
  createLostItemSchema,
  listItemsSchema,
  itemIdParamSchema,
  getMatchesSchema
} from '../controllers/itemController.js';
import { authenticateJWT } from '../middleware/auth.js';
import { validateRequest } from '../middleware/zodValidation.js';
import { upload } from '../middleware/upload.js';

const router = express.Router();

router.get('/', validateRequest(listItemsSchema), listItems);
router.get('/:id', validateRequest(itemIdParamSchema), getItemById);
router.get('/:id/matches', authenticateJWT, validateRequest(getMatchesSchema), getItemMatches);

router.post(
  '/found',
  authenticateJWT,
  upload.single('image'),
  validateRequest(createFoundItemSchema),
  reportFoundItem
);

router.post(
  '/lost',
  authenticateJWT,
  upload.single('image'),
  validateRequest(createLostItemSchema),
  reportLostItem
);

export default router;
