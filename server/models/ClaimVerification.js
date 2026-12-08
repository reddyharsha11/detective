import mongoose from 'mongoose';

const claimVerificationSchema = new mongoose.Schema(
  {
    itemId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Item',
      required: true
    },
    claimerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true
    },
    questions: [
      {
        questionId: { type: String, required: true },
        questionText: { type: String, required: true }
      }
    ],
    expectedVectors: {
      type: [
        {
          questionId: { type: String, required: true },
          expectedAnswerKey: { type: String, required: true }
        }
      ],
      select: false // Hidden server-side only
    },
    attempts: {
      type: Number,
      default: 0
    },
    status: {
      type: String,
      enum: ['PENDING', 'PASSED', 'FAILED', 'LOCKED'],
      default: 'PENDING'
    },
    tokenJti: {
      type: String,
      default: null
    },
    handoffCode: {
      type: String,
      default: null,
      index: true
    },
    codeExpiresAt: {
      type: Date,
      default: null
    },
    usedAt: {
      type: Date,
      default: null
    },
    lockedUntil: {
      type: Date,
      default: null
    }
  },
  { timestamps: true }
);

claimVerificationSchema.index({ itemId: 1, claimerId: 1 });

/**
 * toJSON transform: strips expectedVectors as a second defense layer.
 */
claimVerificationSchema.set('toJSON', {
  transform: (doc, ret) => {
    if (ret.expectedVectors) {
      delete ret.expectedVectors;
    }
    return ret;
  }
});

/**
 * toObject transform: same protection for lean() queries.
 */
claimVerificationSchema.set('toObject', {
  transform: (doc, ret) => {
    if (ret.expectedVectors) {
      delete ret.expectedVectors;
    }
    return ret;
  }
});

export const ClaimVerification = mongoose.model('ClaimVerification', claimVerificationSchema);