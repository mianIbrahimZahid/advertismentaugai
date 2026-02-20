import { BaseAdapter } from './BaseAdapter.js';
import * as googleAds from '../googleAds.js';

export class YouTubeAdsAdapter extends BaseAdapter {
  constructor() {
    super('youtube');
  }

  getRequiredCreatives() {
    return ['video']; // YouTube Ads requires video
  }

  validateAsset(advertisement) {
    // YouTube Ads requires at least one video
    if (!advertisement.videos || advertisement.videos.length === 0) {
      return {
        valid: false,
        reason: 'YouTube Ads requires at least one video',
      };
    }

    // Check if videos have valid URLs
    const validVideos = advertisement.videos.filter(
      (video) => video.url && video.url.trim() !== ''
    );

    if (validVideos.length === 0) {
      return {
        valid: false,
        reason: 'YouTube Ads requires at least one valid video URL',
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
      name: `${name} - YouTube Ads`,
      advertisingChannelType: 'VIDEO',
      status: 'PAUSED',
      budget: {
        amountMicros: (budget.daily || budget.lifetime) * 1000000,
        deliveryMethod: 'STANDARD',
      },
      startDate: startDate,
      endDate: endDate,
      objective: objective,
      creative: {
        title: advertisement.title,
        description: advertisement.description,
        videoUrl: primaryVideo.url,
        thumbnailUrl: primaryVideo.thumbnail || advertisement.images[0]?.url,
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
      // YouTube uses Google Ads API with VIDEO channel type
      const result = await googleAds.createGoogleAdsCampaign(
        {
          name: platformData.name,
          platform: 'youtube', // Indicate this is for YouTube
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
            videos: [{ url: platformData.creative.videoUrl, thumbnail: platformData.creative.thumbnailUrl }],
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
      throw new Error(`YouTube Ads campaign creation failed: ${error.message}`);
    }
  }

  async getAnalytics(campaignId, dateRange, adAccountId) {
    try {
      return await googleAds.getGoogleAdsAnalytics(campaignId, dateRange);
    } catch (error) {
      throw new Error(`Failed to fetch YouTube Ads analytics: ${error.message}`);
    }
  }
}

