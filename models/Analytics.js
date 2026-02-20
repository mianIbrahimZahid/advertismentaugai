import mongoose from 'mongoose';

const analyticsSchema = new mongoose.Schema(
  {
    campaign: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Campaign',
      required: true,
    },
    date: {
      type: Date,
      required: true,
    },
    platform: {
      type: String,
      enum: ['google', 'meta', 'tiktok', 'youtube'],
      required: true,
    },
    metrics: {
      impressions: {
        type: Number,
        default: 0,
      },
      clicks: {
        type: Number,
        default: 0,
      },
      spend: {
        type: Number,
        default: 0,
      },
      conversions: {
        type: Number,
        default: 0,
      },
      ctr: {
        type: Number, // Click-through rate
        default: 0,
      },
      cpc: {
        type: Number, // Cost per click
        default: 0,
      },
      cpm: {
        type: Number, // Cost per mille (1000 impressions)
        default: 0,
      },
    },
    // Store raw platform response for debugging
    rawData: {
      type: mongoose.Schema.Types.Mixed,
    },
  },
  {
    timestamps: true,
  }
);

// Index for efficient queries
analyticsSchema.index({ campaign: 1, date: 1 });
analyticsSchema.index({ platform: 1, date: 1 });

const Analytics =
  mongoose.models.Analytics || mongoose.model('Analytics', analyticsSchema);

export default Analytics;

