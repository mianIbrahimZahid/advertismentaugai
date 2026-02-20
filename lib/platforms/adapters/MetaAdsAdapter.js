import { BaseAdapter } from './BaseAdapter.js';
import * as metaAds from '../metaAds.js';

export class MetaAdsAdapter extends BaseAdapter {
  constructor() {
    super('meta');
  }

  getRequiredCreatives() {
    return ['image']; // Meta Ads primarily uses images
  }

  validateAsset(advertisement) {
    // Meta Ads requires at least one image
    if (!advertisement.images || advertisement.images.length === 0) {
      return {
        valid: false,
        reason: 'Meta Ads requires at least one image',
      };
    }

    // Check if images have valid URLs
    const validImages = advertisement.images.filter(
      (img) => img.url && img.url.trim() !== ''
    );

    if (validImages.length === 0) {
      return {
        valid: false,
        reason: 'Meta Ads requires at least one valid image URL',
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
      name: `${name} - Meta Ads`,
      objective: objective.toUpperCase(), // TRAFFIC, CONVERSIONS, etc.
      status: 'ACTIVE', // Campaigns will be automatically activated when published
      budget: {
        daily: budget.daily || budget.lifetime,
      },
      startDate: startDate,
      endDate: endDate,
      advertisement: advertisement, // Pass full advertisement object
      creative: {
        title: advertisement.title || advertisement.productName,
        description: advertisement.description || advertisement.productDescription,
        imageUrl: primaryImage.url,
        destinationUrl: advertisement.destinationUrl,
      },
      targeting: {
        ageMin: targetAudience?.ageMin || 18,
        ageMax: targetAudience?.ageMax || 65,
        genders: targetAudience?.genders || [],
        locations: targetAudience?.locations || ['US'],
      },
    };
  }

  async createCampaign(platformData, adAccountId) {
    try {
      console.log(`[Meta Ads] Creating campaign: ${platformData.name}`);
      
      const result = await metaAds.createMetaAdsCampaign(
        {
          name: platformData.name,
          budget: {
            daily: platformData.budget.daily,
            budgetType: 'daily',
          },
          startDate: platformData.startDate,
          endDate: platformData.endDate,
          objective: platformData.objective.toLowerCase(),
          targetAudience: {
            ageMin: platformData.targeting.ageMin,
            ageMax: platformData.targeting.ageMax,
            genders: platformData.targeting.genders,
            locations: platformData.targeting.locations,
          },
          advertisement: {
            title: platformData.creative.title,
            description: platformData.creative.description,
            productName: platformData.advertisement?.productName || platformData.creative.title,
            productDescription: platformData.advertisement?.productDescription || platformData.creative.description,
            destinationUrl: platformData.creative.destinationUrl,
            images: platformData.advertisement?.images || [{ url: platformData.creative.imageUrl }],
          },
        },
        adAccountId
      );

      console.log(`[Meta Ads] Campaign created successfully:`, result);

      return {
        campaignId: result.campaignId,
        adSetId: result.adSetId,
        adId: result.adId,
        adGroupId: result.adSetId, // Meta uses adSetId as adGroupId
      };
    } catch (error) {
      console.error(`[Meta Ads] Campaign creation failed:`, error);
      
      // Provide user-friendly error messages
      let errorMessage = error.message;
      if (error.message.includes('Facebook Page')) {
        errorMessage = 'No Facebook Page linked. Please ensure your Meta account has a connected Facebook Page.';
      } else if (error.message.includes('image')) {
        errorMessage = 'Image upload failed. Please check that your image URL is accessible and in a supported format.';
      } else if (error.message.includes('token') || error.message.includes('authentication')) {
        errorMessage = 'Meta authentication failed. Please reconnect your Meta account.';
      } else if (error.message.includes('permission')) {
        errorMessage = 'Insufficient permissions. Please reconnect your Meta account and grant all required permissions.';
      }
      
      throw new Error(`Meta Ads campaign creation failed: ${errorMessage}`);
    }
  }

  async getAnalytics(campaignId, dateRange, adAccountId) {
    try {
      console.log(`[Meta Ads] Fetching analytics for campaign: ${campaignId}`);
      return await metaAds.getMetaAdsAnalytics(campaignId, dateRange, adAccountId);
    } catch (error) {
      console.error(`[Meta Ads] Analytics fetch failed:`, error);
      throw new Error(`Failed to fetch Meta Ads analytics: ${error.message}`);
    }
  }
}

