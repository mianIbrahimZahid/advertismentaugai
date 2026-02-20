import AdAccount from '../../models/AdAccount';
import { decrypt, encrypt } from '../encryption';
import connectDB from '../mongodb';

/**
 * TikTok Ads API Helper
 */

export async function refreshTikTokAdsToken(adAccount) {
  if (!adAccount.refreshToken) {
    throw new Error('No refresh token available');
  }

  const refreshToken = decrypt(adAccount.refreshToken);
  const clientId = process.env.TIKTOK_ADS_CLIENT_ID;
  const clientSecret = process.env.TIKTOK_ADS_CLIENT_SECRET;

  const tokenResponse = await fetch(
    'https://ads.tiktok.com/open_api/oauth2/refresh_token/',
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        app_id: clientId,
        secret: clientSecret,
        refresh_token: refreshToken,
        grant_type: 'refresh_token',
      }),
    }
  );

  const tokens = await tokenResponse.json();

  if (tokens.code !== 0 || !tokens.data?.access_token) {
    throw new Error('Failed to refresh TikTok Ads token');
  }

  // Update tokens in database
  adAccount.accessToken = encrypt(tokens.data.access_token);
  if (tokens.data.refresh_token) {
    adAccount.refreshToken = encrypt(tokens.data.refresh_token);
  }
  if (tokens.data.expires_in) {
    adAccount.expiresAt = new Date(Date.now() + tokens.data.expires_in * 1000);
  }
  await adAccount.save();

  return tokens.data.access_token;
}

export async function getTikTokAdsClient(adAccountId) {
  await connectDB();

  const adAccount = await AdAccount.findById(adAccountId);
  if (!adAccount || adAccount.platform !== 'tiktok') {
    throw new Error('Invalid TikTok Ads account');
  }

  // Check if token is expired and refresh if needed
  let accessToken = decrypt(adAccount.accessToken);
  if (adAccount.expiresAt && new Date() >= adAccount.expiresAt) {
    accessToken = await refreshTikTokAdsToken(adAccount);
  }

  return {
    accessToken,
    advertiserId: adAccount.accountId,
  };
}

export async function createTikTokAdsCampaign(campaignData, adAccountId) {
  const client = await getTikTokAdsClient(adAccountId);
  const { accessToken, advertiserId } = client;

  // Create Campaign
  const campaignResponse = await fetch(
    'https://business-api.tiktok.com/open_api/v1.3/campaign/create/',
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Access-Token': accessToken,
      },
      body: JSON.stringify({
        advertiser_id: advertiserId,
        campaign_name: campaignData.name,
        budget_mode: campaignData.budget.budgetType === 'daily' ? 'BUDGET_MODE_DAY' : 'BUDGET_MODE_TOTAL',
        budget: campaignData.budget.daily || campaignData.budget.lifetime,
        operation_status: 'ENABLE',
        objective_type: campaignData.objective.toUpperCase(), // TRAFFIC, CONVERSIONS, etc.
      }),
    }
  );

  const campaign = await campaignResponse.json();

  if (campaign.code !== 0 || !campaign.data?.campaign_id) {
    throw new Error('Failed to create TikTok campaign');
  }

  // Create Ad Group
  const adGroupResponse = await fetch(
    'https://business-api.tiktok.com/open_api/v1.3/adgroup/create/',
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Access-Token': accessToken,
      },
      body: JSON.stringify({
        advertiser_id: advertiserId,
        campaign_id: campaign.data.campaign_id,
        adgroup_name: `${campaignData.name} - Ad Group`,
        placement_type: ['PLACEMENT_TIKTOK'],
        optimization_goal: 'CLICK',
        budget: campaignData.budget.daily || campaignData.budget.lifetime,
        bid_type: 'BID_TYPE_NO_BID',
        schedule_type: 'SCHEDULE_FROM_NOW',
        start_time: Math.floor(new Date(campaignData.startDate).getTime() / 1000),
        end_time: campaignData.endDate
          ? Math.floor(new Date(campaignData.endDate).getTime() / 1000)
          : undefined,
        age: [
          `${campaignData.targetAudience.ageMin || 18}-${campaignData.targetAudience.ageMax || 65}`,
        ],
        genders: campaignData.targetAudience.genders || [0], // 0=all, 1=male, 2=female
        locations: campaignData.targetAudience.locations || ['US'],
      }),
    }
  );

  const adGroup = await adGroupResponse.json();

  if (adGroup.code !== 0 || !adGroup.data?.adgroup_id) {
    throw new Error('Failed to create TikTok ad group');
  }

  // Create Ad
  const adResponse = await fetch(
    'https://business-api.tiktok.com/open_api/v1.3/ad/create/',
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Access-Token': accessToken,
      },
      body: JSON.stringify({
        advertiser_id: advertiserId,
        adgroup_id: adGroup.data.adgroup_id,
        ad_name: `${campaignData.name} - Ad`,
        ad_text: campaignData.advertisement.description,
        display_name: campaignData.advertisement.title,
        landing_page_url: campaignData.advertisement.destinationUrl,
        action_destination_url: campaignData.advertisement.destinationUrl,
        video_id: campaignData.videoId, // Need to upload video first
        operation_status: 'ENABLE',
      }),
    }
  );

  const ad = await adResponse.json();

  if (ad.code !== 0 || !ad.data?.ad_id) {
    throw new Error('Failed to create TikTok ad');
  }

  return {
    campaignId: campaign.data.campaign_id,
    adGroupId: adGroup.data.adgroup_id,
    adId: ad.data.ad_id,
  };
}

export async function getTikTokAdsAnalytics(campaignId, dateRange) {
  const { accessToken, advertiserId } = await getTikTokAdsClient();

  const response = await fetch(
    'https://business-api.tiktok.com/open_api/v1.3/report/integrated/get/',
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Access-Token': accessToken,
      },
      body: JSON.stringify({
        advertiser_id: advertiserId,
        service_type: 'AUCTION',
        report_type: 'BASIC',
        data_level: 'AUCTION_CAMPAIGN',
        dimensions: ['campaign_id'],
        metrics: [
          'impressions',
          'clicks',
          'cost',
          'conversion',
          'ctr',
          'cpc',
          'cpm',
        ],
        start_date: dateRange.start,
        end_date: dateRange.end,
        filters: [
          {
            field: 'campaign_id',
            type: 'IN',
            value: [campaignId],
          },
        ],
      }),
    }
  );

  const data = await response.json();

  if (data.code !== 0) {
    throw new Error('Failed to fetch TikTok analytics');
  }

  const metrics = data.data?.list?.[0]?.metrics || {};

  return {
    impressions: parseInt(metrics.impressions || 0),
    clicks: parseInt(metrics.clicks || 0),
    spend: parseFloat(metrics.cost || 0),
    conversions: parseInt(metrics.conversion || 0),
    ctr: parseFloat(metrics.ctr || 0),
    cpc: parseFloat(metrics.cpc || 0),
    cpm: parseFloat(metrics.cpm || 0),
  };
}

