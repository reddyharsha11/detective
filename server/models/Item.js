import mongoose from 'mongoose';
import { OBJECT_ID_REGEX } from '../config/constants.js';

const itemSchema = new mongoose.Schema(
  {
    type: {
      type: String,
      enum: ['LOST', 'FOUND'],
      required: true
    },
    title: {
      type: String,
      required: true,
      trim: true
    },
    publicDescription: {
      type: String,
      required: true
    },
    category: {
      type: String,
      enum: ['ELECTRONICS', 'CARDS_KEYS', 'BAGS_WALLETS', 'CLOTHING', 'BOOKS', 'OTHERS'],
      required: true
    },
    imageUrl: {
      type: String,
      default: null
    },
    visualData: {
      colors: [{ type: String }],
      brand: { type: String, default: '' },
      ocrText: [{ type: String }],
      hiddenFeatures: {
        type: [{ type: String }],
        select: false // Never exposed in normal queries/public responses
      }
    },
    location: {
      type: {
        type: String,
        enum: ['Point'],
        default: 'Point'
      },
      coordinates: {
        type: [Number], // [longitude, latitude]
        required: true
      },
      zoneName: {
        type: String,
        required: true
      }
    },
    eventTime: {
      type: Date,
      required: true
    },
    status: {
      type: String,
      enum: ['OPEN', 'VERIFICATION_IN_PROGRESS', 'RESOLVED'],
      default: 'OPEN'
    },
    reporter: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true
    }
  },
  { timestamps: true }
);

itemSchema.index({ location: '2dsphere' });
itemSchema.index({ type: 1, status: 1, eventTime: -1 });

/**
 * toJSON transform: strips hiddenFeatures as a second defense layer
 * even if select:false is bypassed or populate is used.
 */
itemSchema.set('toJSON', {
  transform: (doc, ret) => {
    if (ret.visualData?.hiddenFeatures) {
      delete ret.visualData.hiddenFeatures;
    }
    return ret;
  }
});

/**
 * toObject transform: same protection for lean() queries.
 */
itemSchema.set('toObject', {
  transform: (doc, ret) => {
    if (ret.visualData?.hiddenFeatures) {
      delete ret.visualData.hiddenFeatures;
    }
    return ret;
  }
});

export const Item = mongoose.model('Item', itemSchema);