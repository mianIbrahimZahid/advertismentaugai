import { BaseAdapter } from './BaseAdapter.js';
import * as googleAds from '../googleAds.js';

export class GoogleAdsAdapter extends BaseAdapter {
  constructor() {
    super('google');
  }

  getRequiredCreatives() {
    return ['image']; // Google Ads primarily uses images
  }

  validateAsset(advertisement) {
    // Google Ads requires at least one image
    if (!advertisement.images || advertisement.images.length === 0) {
      return {
        valid: false,
        reason: 'Google Ads requires at least one image',
      };
    }

    // Check if images have valid URLs
    const validImages = advertisement.images.filter(
      (img) => img.url && img.url.trim() !== ''
    );

    if (validImages.length === 0) {
      return {
        valid: false,
        reason: 'Google Ads requires at least one valid image URL',
      };
    }

    return { valid: true };
  }

  convertToPlatformFormat(campaignData) {
    const { advertisement, name, budget, objective, targetAudience, startDate, endDate } =
      campaignData;

    // Use first image as primary
    const primaryImage = advertisement.images[0];

    return {
      name: `${name} - Google Ads`,
      advertisingChannelType: 'SEARCH', // or 'DISPLAY' for display ads
      status: 'PAUSED', // Start paused, activate manually
      budget: {
        amountMicros: (budget.daily || budget.lifetime) * 1000000, // Convert to micros
        deliveryMethod: 'STANDARD',
      },
      startDate: startDate,
      endDate: endDate,
      objective: objective,
      creative: {
        title: advertisement.title,
        description: advertisement.description,
        imageUrl: primaryImage.url,
        destinationUrl: advertisement.destinationUrl,
      },
      targeting: {
        locations: targetAudience?.locations || [],
        ageRange: {
          min: targetAudience?.ageMin || 18,
          max: targetAudience?.ageMax || 65,
        },
        interests: targetAudience?.interests || [],
      },
    };
  }

  async createCampaign(platformData, adAccountId) {
    try {
      const result = await googleAds.createGoogleAdsCampaign(
        {
          name: platformData.name,
          budget: {
            daily: platformData.budget.amountMicros / 1000000,
            budgetType: 'daily',
          },
          startDate: platformData.startDate,
          endDate: platformData.endDate,
          objective: platformData.objective,
          targetAudience: {
            locations: platformData.targeting.locations,
            ageMin: platformData.targeting.ageRange.min,
            ageMax: platformData.targeting.ageRange.max,
            interests: platformData.targeting.interests,
          },
          advertisement: {
            title: platformData.creative.title,
            description: platformData.creative.description,
            destinationUrl: platformData.creative.destinationUrl,
            images: [{ url: platformData.creative.imageUrl }],
          },
        },
        adAccountId
      );

      return {
        campaignId: result.campaignId,
        adGroupId: result.adGroupId,
        adId: result.adId,
      };
    } catch (error) {
      throw new Error(`Google Ads campaign creation failed: ${error.message}`);
    }
  }

  async getAnalytics(campaignId, dateRange, adAccountId) {
    try {
      return await googleAds.getGoogleAdsAnalytics(campaignId, dateRange);
    } catch (error) {
      throw new Error(`Failed to fetch Google Ads analytics: ${error.message}`);
    }
  }
}

