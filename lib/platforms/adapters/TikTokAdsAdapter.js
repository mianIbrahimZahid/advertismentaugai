import { BaseAdapter } from './BaseAdapter.js';
import * as tiktokAds from '../tiktokAds.js';

export class TikTokAdsAdapter extends BaseAdapter {
  constructor() {
    super('tiktok');
  }

  getRequiredCreatives() {
    return ['video']; // TikTok Ads requires video
  }

  validateAsset(advertisement) {
    // TikTok Ads requires at least one video
    if (!advertisement.videos || advertisement.videos.length === 0) {
      return {
        valid: false,
        reason: 'TikTok Ads requires at least one video',
      };
    }

    // Check if videos have valid URLs
    const validVideos = advertisement.videos.filter(
      (video) => video.url && video.url.trim() !== ''
    );

    if (validVideos.length === 0) {
      return {
        valid: false,
        reason: 'TikTok Ads requires at least one valid video URL',
      };
    }

    return { valid: true };
  }

  convertToPlatformFormat(campaignData) {
    const { advertisement, name, budget, objective, targetAudience, startDate, endDate } =
      campaignData;

    // Use first video as primary
    const primaryVideo = advertisement.videos[0];

    return {
      name: `${name} - TikTok Ads`,
      budgetMode: budget.budgetType === 'daily' ? 'BUDGET_MODE_DAY' : 'BUDGET_MODE_TOTAL',
      budget: budget.daily || budget.lifetime,
      operationStatus: 'ENABLE',
      objectiveType: objective.toUpperCase(),
      startDate: startDate,
      endDate: endDate,
      creative: {
        title: advertisement.title,
        description: advertisement.description,
        videoUrl: primaryVideo.url,
        thumbnailUrl: primaryVideo.thumbnail || advertisement.images[0]?.url,
        destinationUrl: advertisement.destinationUrl,
      },
      targeting: {
        ageMin: targetAudience?.ageMin || 18,
        ageMax: targetAudience?.ageMax || 65,
        genders: targetAudience?.genders || [0], // 0=all, 1=male, 2=female
        locations: targetAudience?.locations || ['US'],
      },
    };
  }

  async createCampaign(platformData, adAccountId) {
    try {
      const result = await tiktokAds.createTikTokAdsCampaign(
        {
          name: platformData.name,
          budget: {
            daily: platformData.budgetMode === 'BUDGET_MODE_DAY' ? platformData.budget : undefined,
            lifetime: platformData.budgetMode === 'BUDGET_MODE_TOTAL' ? platformData.budget : undefined,
            budgetType: platformData.budgetMode === 'BUDGET_MODE_DAY' ? 'daily' : 'lifetime',
          },
          startDate: platformData.startDate,
          endDate: platformData.endDate,
          objective: platformData.objectiveType.toLowerCase(),
          targetAudience: {
            ageMin: platformData.targeting.ageMin,
            ageMax: platformData.targeting.ageMax,
            genders: platformData.targeting.genders,
            locations: platformData.targeting.locations,
          },
          advertisement: {
            title: platformData.creative.title,
            description: platformData.creative.description,
            destinationUrl: platformData.creative.destinationUrl,
            videos: [{ url: platformData.creative.videoUrl, thumbnail: platformData.creative.thumbnailUrl }],
          },
          videoId: null, // Should be uploaded first to TikTok
        },
        adAccountId
      );

      return {
        campaignId: result.campaignId,
        adGroupId: result.adGroupId,
        adId: result.adId,
      };
    } catch (error) {
      throw new Error(`TikTok Ads campaign creation failed: ${error.message}`);
    }
  }

  async getAnalytics(campaignId, dateRange, adAccountId) {
    try {
      return await tiktokAds.getTikTokAdsAnalytics(campaignId, dateRange);
    } catch (error) {
      throw new Error(`Failed to fetch TikTok Ads analytics: ${error.message}`);
    }
  }
}

