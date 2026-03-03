import mongoose from 'mongoose';

const adAccountSchema = new mongoose.Schema(
  {
    platform: {
      type: String,
      enum: ['google', 'tiktok', 'meta'],
      required: true,
    },
    accountId: {
      type: String,
      required: true,
    },
    accountName: {
      type: String,
      required: true,
    },
    accessToken: {
      type: String,
      required: true, // Encrypted
    },
    refreshToken: {
      type: String, // Encrypted, may not exist for all platforms
    },
    expiresAt: {
      type: Date,
    },
    isActive: {
      type: Boolean,
      default: true,
    },
    connectedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    // Platform-specific metadata
    metadata: {
      type: mongoose.Schema.Types.Mixed,
    },
    // Meta-specific: Facebook Page IDs linked to this ad account
    facebookPageIds: [{
      pageId: {
        type: String,
        required: true,
      },
      pageName: String,
      isPrimary: {
        type: Boolean,
        default: false,
      },
    }],
    // Meta-specific: selected product catalog ID (from /me/product_catalogs or /{business_id}/owned_product_catalogs)
    metaCatalogId: {
      type: String,
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

const AdAccount =
  mongoose.models.AdAccount || mongoose.model('AdAccount', adAccountSchema);

export default AdAccount;

