import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { OAuth2Client } from 'google-auth-library';
import { z } from 'zod';
import { User } from '../models/User.js';
import { Item } from '../models/Item.js';
import { ClaimVerification } from '../models/ClaimVerification.js';
import { sanitizeItemPublic } from '../utils/sanitize.js';
import { env } from '../config/env.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const googleClient = new OAuth2Client();

const resolveGoogleClientId = () => {
  if (env.GOOGLE_CLIENT_ID) return env.GOOGLE_CLIENT_ID;
  if (process.env.GOOGLE_CLIENT_ID) return process.env.GOOGLE_CLIENT_ID;
  if (env.NODE_ENV !== 'test') {
    dotenv.config({ path: path.resolve(__dirname, '../.env'), override: false });
  }
  return process.env.GOOGLE_CLIENT_ID || '';
};

export const registerSchema = z.object({
  body: z.object({
    name: z.string().trim().min(2, 'Name must be at least 2 characters').max(80),
    email: z.string().trim().email('Valid email is required').toLowerCase(),
    password: z.string().min(8, 'Password must be at least 8 characters').max(128)
  }),
  query: z.object({}).optional(),
  params: z.object({}).optional()
});

export const loginSchema = z.object({
  body: z.object({
    email: z.string().trim().email('Valid email is required').toLowerCase(),
    password: z.string().min(1, 'Password is required')
  }),
  query: z.object({}).optional(),
  params: z.object({}).optional()
});

export const googleAuthSchema = z.object({
  body: z.object({
    credential: z.string().min(10, 'Google credential is required')
  }),
  query: z.object({}).optional(),
  params: z.object({}).optional()
});

const signUserToken = (user) =>
  jwt.sign(
    {
      id: user._id.toString(),
      email: user.email,
      name: user.name,
      role: user.role
    },
    env.JWT_SECRET,
    { expiresIn: '7d' }
  );

export const register = async (req, res, next) => {
  try {
    const { name, email, password } = req.body;

    const existing = await User.findOne({ email });
    if (existing) {
      return res.status(409).json({
        success: false,
        error: {
          code: 'EMAIL_EXISTS',
          message: 'An account with this email already exists'
        }
      });
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const user = await User.create({ name, email, passwordHash });
    const token = signUserToken(user);

    return res.status(201).json({
      success: true,
      data: {
        token,
        user: {
          id: user._id,
          name: user.name,
          email: user.email,
          role: user.role
        }
      }
    });
  } catch (err) {
    return next(err);
  }
};

export const login = async (req, res, next) => {
  try {
    const { email, password } = req.body;

    const user = await User.findOne({ email });
    if (!user) {
      return res.status(401).json({
        success: false,
        error: {
          code: 'INVALID_CREDENTIALS',
          message: 'Invalid email or password'
        }
      });
    }

    if (!user.passwordHash) {
      return res.status(400).json({
        success: false,
        error: {
          code: 'USE_GOOGLE_SIGN_IN',
          message: 'This account uses Google Sign-In. Click Continue with Google.'
        }
      });
    }

    const isMatch = await bcrypt.compare(password, user.passwordHash);
    if (!isMatch) {
      return res.status(401).json({
        success: false,
        error: {
          code: 'INVALID_CREDENTIALS',
          message: 'Invalid email or password'
        }
      });
    }

    const token = signUserToken(user);

    return res.status(200).json({
      success: true,
      data: {
        token,
        user: {
          id: user._id,
          name: user.name,
          email: user.email,
          role: user.role
        }
      }
    });
  } catch (err) {
    return next(err);
  }
};

export const getAuthConfig = async (req, res, next) => {
  try {
    const googleClientId = resolveGoogleClientId();
    return res.status(200).json({
      success: true,
      data: {
        googleClientId: googleClientId || null
      }
    });
  } catch (err) {
    return next(err);
  }
};

export const googleLogin = async (req, res, next) => {
  try {
    const googleClientId = resolveGoogleClientId();
    if (!googleClientId) {
      return res.status(503).json({
        success: false,
        error: {
          code: 'GOOGLE_AUTH_NOT_CONFIGURED',
          message: 'Google Sign-In is not configured on the server yet (missing GOOGLE_CLIENT_ID).'
        }
      });
    }

    const { credential } = req.body;
    let payload;
    try {
      const ticket = await googleClient.verifyIdToken({
        idToken: credential,
        audience: googleClientId
      });
      payload = ticket.getPayload();
    } catch {
      return res.status(401).json({
        success: false,
        error: {
          code: 'INVALID_GOOGLE_TOKEN',
          message: 'Google sign-in token is invalid or expired. Please try again.'
        }
      });
    }

    if (!payload?.email || payload.email_verified === false) {
      return res.status(401).json({
        success: false,
        error: {
          code: 'UNVERIFIED_GOOGLE_EMAIL',
          message: 'Your Google account email must be verified to sign in.'
        }
      });
    }

    const email = payload.email.toLowerCase();
    let user = await User.findOne({ $or: [{ googleId: payload.sub }, { email }] });

    if (!user) {
      user = await User.create({
        name: payload.name || email.split('@')[0],
        email,
        googleId: payload.sub,
        authProvider: 'google',
        avatar: payload.picture || ''
      });
    } else if (!user.googleId || (!user.avatar && payload.picture)) {
      user.googleId = user.googleId || payload.sub;
      user.avatar = user.avatar || payload.picture || '';
      await user.save();
    }

    const token = signUserToken(user);

    return res.status(200).json({
      success: true,
      data: {
        token,
        user: {
          id: user._id,
          name: user.name,
          email: user.email,
          role: user.role,
          avatar: user.avatar || ''
        }
      }
    });
  } catch (err) {
    return next(err);
  }
};

export const getMe = async (req, res, next) => {
  try {
    return res.status(200).json({
      success: true,
      data: {
        user: {
          id: req.user.id,
          name: req.user.name,
          email: req.user.email,
          role: req.user.role
        }
      }
    });
  } catch (err) {
    return next(err);
  }
};

export const getMyActivity = async (req, res, next) => {
  try {
    const userId = req.user.id;

    const [submissions, claims] = await Promise.all([
      Item.find({ reporter: userId })
        .select('-visualData.hiddenFeatures')
        .sort({ createdAt: -1 })
        .lean(),
      ClaimVerification.find({ claimerId: userId })
        .select('-expectedVectors')
        .populate('itemId', 'title category publicDescription location status imageUrl eventTime')
        .sort({ createdAt: -1 })
        .lean()
    ]);

    return res.status(200).json({
      success: true,
      data: {
        user: {
          id: req.user.id,
          name: req.user.name,
          email: req.user.email,
          role: req.user.role
        },
        submissions: submissions.map(sanitizeItemPublic),
        claims: claims.map((c) => ({
          id: c._id,
          status: c.status,
          attempts: c.attempts,
          handoffCode: c.status === 'PASSED' ? c.handoffCode : null,
          codeExpiresAt: c.status === 'PASSED' ? c.codeExpiresAt : null,
          usedAt: c.usedAt,
          lockedUntil: c.lockedUntil,
          createdAt: c.createdAt,
          item: c.itemId ? sanitizeItemPublic(c.itemId) : null
        }))
      }
    });
  } catch (err) {
    return next(err);
  }
};
