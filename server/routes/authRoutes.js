import express from 'express';
import {
  register,
  login,
  googleLogin,
  getAuthConfig,
  getMe,
  getMyActivity,
  registerSchema,
  loginSchema,
  googleAuthSchema
} from '../controllers/authController.js';
import { validateRequest } from '../middleware/zodValidation.js';
import { authenticateJWT } from '../middleware/auth.js';

const router = express.Router();

router.get('/config', getAuthConfig);
router.post('/register', validateRequest(registerSchema), register);
router.post('/login', validateRequest(loginSchema), login);
router.post('/google', validateRequest(googleAuthSchema), googleLogin);
router.get('/me', authenticateJWT, getMe);
router.get('/activity', authenticateJWT, getMyActivity);

export default router;
