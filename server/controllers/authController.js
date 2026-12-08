import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { z } from 'zod';
import { User } from '../models/User.js';
import { Item } from '../models/Item.js';
import { ClaimVerification } from '../models/ClaimVerification.js';
import { sanitizeItemPublic } from './itemController.js';
import { env } from '../config/env.js';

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

export const getMe = async (req, res) => {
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
