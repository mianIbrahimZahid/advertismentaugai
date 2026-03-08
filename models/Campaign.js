import mongoose from 'mongoose';

const campaignSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
    },
    advertisement: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Advertisement',
      required: false, // optional when metaCatalogId + metaProductRetailerId (Meta catalog campaign)
    },
    // Meta catalog single-product campaign (no advertisement)
    metaCatalogId: { type: String, trim: true },
    metaProductRetailerId: { type: String, trim: true },
    catalogLandingUrl: { type: String, trim: true },
    // Support for multiple ad accounts (one per platform)
    adAccounts: [
      {
        platform: {
          type: String,
          enum: ['google', 'meta', 'tiktok', 'youtube'],
        },
        adAccount: {
          type: mongoose.Schema.Types.ObjectId,
          ref: 'AdAccount',
        },
      },
    ],
    // Selected platforms for this campaign
    platforms: [
      {
        type: String,
        enum: ['google', 'meta', 'tiktok', 'youtube'],
      },
    ],
    // Legacy support: single platform (for backward compatibility)
    platform: {
      type: String,
      enum: ['google', 'meta', 'tiktok', 'youtube'],
    },
    // Legacy support: single ad account
    adAccount: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'AdAccount',
    },
    objective: {
      type: String,
      enum: ['traffic', 'conversions', 'awareness', 'engagement'],
      required: true,
    },
    budget: {
      daily: {
        type: Number,
      },
      lifetime: {
        type: Number,
      },
      budgetType: {
        type: String,
        enum: ['daily', 'lifetime'],
        required: true,
      },
      currency: {
        type: String,
        default: 'USD',
      },
    },
    targetAudience: {
      locations: [String],
      ageMin: {
        type: Number,
        min: 13,
        max: 65,
      },
      ageMax: {
        type: Number,
        min: 13,
        max: 65,
      },
      interests: [String],
      genders: [String],
    },
    startDate: {
      type: Date,
      required: true,
    },
    endDate: {
      type: Date,
    },
    status: {
      type: String,
      enum: ['draft', 'active', 'paused', 'completed', 'archived'],
      default: 'draft',
    },
    // Master campaign ID (for multi-platform campaigns)
    masterCampaignId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Campaign',
    },
    // Platform-specific campaign execution results
    platformCampaigns: [
      {
        platform: {
          type: String,
          enum: ['google', 'meta', 'tiktok', 'youtube'],
          required: true,
        },
        status: {
          type: String,
          enum: ['pending', 'success', 'failed', 'skipped'],
          default: 'pending',
        },
        platformCampaignId: String,
        platformAdGroupId: String,
        platformAdId: String,
        failureReason: String,
        executedAt: Date,
        adAccount: {
          type: mongoose.Schema.Types.ObjectId,
          ref: 'AdAccount',
        },
      },
    ],
    // Async publish job (status + result when using async publish)
    publishJob: {
      id: { type: mongoose.Schema.Types.ObjectId },
      status: {
        type: String,
        enum: ['pending', 'running', 'completed', 'failed'],
      },
      startedAt: Date,
      completedAt: Date,
      executionResult: { type: mongoose.Schema.Types.Mixed },
      errorMessage: String,
    },
    // Legacy support: single platform campaign IDs
    platformCampaignId: {
      type: String,
    },
    platformAdGroupId: {
      type: String,
    },
    platformAdId: {
      type: String,
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
  },
  {
    timestamps: true,
  }
);

// Index for efficient queries
campaignSchema.index({ masterCampaignId: 1 });
campaignSchema.index({ platforms: 1 });
campaignSchema.index({ status: 1 });

const Campaign =
  mongoose.models.Campaign || mongoose.model('Campaign', campaignSchema);

export default Campaign;

