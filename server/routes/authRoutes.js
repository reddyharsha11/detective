import express from 'express';
import {
  register,
  login,
  getMe,
  getMyActivity,
  registerSchema,
  loginSchema
} from '../controllers/authController.js';
import { validateRequest } from '../middleware/zodValidation.js';
import { authenticateJWT } from '../middleware/auth.js';

const router = express.Router();

router.post('/register', validateRequest(registerSchema), register);
router.post('/login', validateRequest(loginSchema), login);
router.get('/me', authenticateJWT, getMe);
router.get('/activity', authenticateJWT, getMyActivity);

export default router;
