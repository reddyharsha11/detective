import mongoose from 'mongoose';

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

export const Item = mongoose.model('Item', itemSchema);
