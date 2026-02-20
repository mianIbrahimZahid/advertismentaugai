import AdAccount from '../../models/AdAccount';
import { decrypt, encrypt } from '../encryption';
import connectDB from '../mongodb';

/**
 * Google Ads API Helper
 * Note: This requires Google Ads API access and proper setup
 * For production, you'll need to:
 * 1. Get a Google Ads API developer token
 * 2. Set up OAuth 2.0 credentials
 * 3. Install google-ads-api package: npm install google-ads-api
 */

const GOOGLE_ADS_API_VERSION = 'v14';

/**
 * Validate Google Ads ad account permissions before publishing
 * Checks: ad account accessible, not read-only (ability to create campaigns)
 * @param {string} adAccountId - AdAccount document _id
 * @returns {Promise<{ valid: boolean, message?: string }>}
 */
export async function validateGoogleAdsPermissions(adAccountId) {
  let client;
  try {
    client = await getGoogleAdsClient(adAccountId);
  } catch (err) {
    return {
      valid: false,
      message: err.message || 'Could not access Google Ads account. Please reconnect or check permissions.',
    };
  }

  const { accessToken, customerId, developerToken } = client;

  // 1) Ensure customer is in list of accessible customers (ad account permissions)
  try {
    const listRes = await fetch(
      `https://googleads.googleapis.com/${GOOGLE_ADS_API_VERSION}/customers:listAccessibleCustomers`,
      {
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'developer-token': developerToken,
        },
      }
    );

    if (!listRes.ok) {
      const errBody = await listRes.json().catch(() => ({}));
      const msg = errBody?.error?.message || listRes.statusText;
      return {
        valid: false,
        message: `Google Ads: Could not list accessible accounts. ${msg}`,
      };
    }

    const listData = await listRes.json();
    const resourceNames = listData.resourceNames || [];
    const customerResource = resourceNames.find(
      (r) => r === `customers/${customerId}` || r.endsWith(`/customers/${customerId}`)
    );
    if (!customerResource && resourceNames.length > 0) {
      return {
        valid: false,
        message: `Google Ads: This ad account (${customerId}) is not accessible or you do not have permission to manage it.`,
      };
    }
  } catch (err) {
    return {
      valid: false,
      message: `Google Ads: Permission check failed. ${err.message || 'Please reconnect your account.'}`,
    };
  }

  // 2) Read-only / write permission: not easily checkable via REST without a mutate.
  // listAccessibleCustomers confirms we have access; actual create will fail with a clear
  // PERMISSION_DENIED message if the account is read-only.
  return { valid: true };
}

export async function refreshGoogleAdsToken(adAccount) {
  if (!adAccount.refreshToken) {
    throw new Error('No refresh token available');
  }

  const refreshToken = decrypt(adAccount.refreshToken);
  const clientId = process.env.GOOGLE_ADS_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_ADS_CLIENT_SECRET;

  const tokenResponse = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: new URLSearchParams({
      client_id: clientId,
      client_secret: clientSecret,
      refresh_token: refreshToken,
      grant_type: 'refresh_token',
    }),
  });

  const tokens = await tokenResponse.json();

  if (!tokens.access_token) {
    throw new Error('Failed to refresh Google Ads token');
  }

  // Update tokens in database
  adAccount.accessToken = encrypt(tokens.access_token);
  if (tokens.refresh_token) {
    adAccount.refreshToken = encrypt(tokens.refresh_token);
  }
  if (tokens.expires_in) {
    adAccount.expiresAt = new Date(Date.now() + tokens.expires_in * 1000);
  }
  await adAccount.save();

  return tokens.access_token;
}

export async function getGoogleAdsClient(adAccountId) {
  await connectDB();

  const adAccount = await AdAccount.findById(adAccountId);
  if (!adAccount || adAccount.platform !== 'google') {
    throw new Error('Invalid Google Ads account');
  }

  // Check if token is expired and refresh if needed
  let accessToken = decrypt(adAccount.accessToken);
  if (adAccount.expiresAt && new Date() >= adAccount.expiresAt) {
    accessToken = await refreshGoogleAdsToken(adAccount);
  }

  // In production, use the official google-ads-api library
  // const { GoogleAdsApi } = require('google-ads-api');
  // const client = new GoogleAdsApi({
  //   client_id: process.env.GOOGLE_ADS_CLIENT_ID,
  //   client_secret: process.env.GOOGLE_ADS_CLIENT_SECRET,
  //   developer_token: process.env.GOOGLE_ADS_DEVELOPER_TOKEN,
  // });

  return {
    accessToken,
    customerId: adAccount.accountId,
    developerToken: process.env.GOOGLE_ADS_DEVELOPER_TOKEN,
  };
}

export async function createGoogleAdsCampaign(campaignData, adAccountId) {
  const client = await getGoogleAdsClient(adAccountId);
  const { accessToken, customerId, developerToken } = client;

  // For production, use the Google Ads API REST or gRPC client
  // This is a simplified example using REST API
  const apiUrl = `https://googleads.googleapis.com/${GOOGLE_ADS_API_VERSION}/customers/${customerId}/campaigns:mutate`;

  try {
    // Create Campaign
    const campaignResponse = await fetch(apiUrl, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${accessToken}`,
        'developer-token': developerToken,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        operations: [
          {
            create: {
              name: campaignData.name,
              advertisingChannelType: campaignData.platform === 'youtube' ? 'VIDEO' : 'SEARCH',
              status: 'PAUSED',
              campaignBudget: `customers/${customerId}/campaignBudgets/${customerId}_budget`,
              startDate: new Date(campaignData.startDate).toISOString().split('T')[0].replace(/-/g, ''),
              endDate: campaignData.endDate
                ? new Date(campaignData.endDate).toISOString().split('T')[0].replace(/-/g, '')
                : undefined,
            },
          },
        ],
      }),
    });

    const campaignResult = await campaignResponse.json();

    if (!campaignResult.results || !campaignResult.results[0]) {
      throw new Error('Failed to create Google Ads campaign');
    }

    const campaignId = campaignResult.results[0].resourceName.split('/').pop();

    // Create Ad Group
    const adGroupUrl = `https://googleads.googleapis.com/${GOOGLE_ADS_API_VERSION}/customers/${customerId}/adGroups:mutate`;
    const adGroupResponse = await fetch(adGroupUrl, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${accessToken}`,
        'developer-token': developerToken,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        operations: [
          {
            create: {
              name: `${campaignData.name} - Ad Group`,
              campaign: `customers/${customerId}/campaigns/${campaignId}`,
              status: 'ENABLED',
            },
          },
        ],
      }),
    });

    const adGroupResult = await adGroupResponse.json();
    const adGroupId = adGroupResult.results?.[0]?.resourceName?.split('/').pop();

    // Create Ad
    const adUrl = `https://googleads.googleapis.com/${GOOGLE_ADS_API_VERSION}/customers/${customerId}/adGroupAds:mutate`;
    const adResponse = await fetch(adUrl, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${accessToken}`,
        'developer-token': developerToken,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        operations: [
          {
            create: {
              adGroup: `customers/${customerId}/adGroups/${adGroupId}`,
              ad: {
                type: 'RESPONSIVE_SEARCH_AD',
                responsiveSearchAd: {
                  headlines: [
                    { text: campaignData.advertisement.title },
                    { text: campaignData.advertisement.description.substring(0, 30) },
                  ],
                  descriptions: [campaignData.advertisement.description.substring(0, 80)],
                  finalUrls: [campaignData.advertisement.destinationUrl],
                },
              },
            },
          },
        ],
      }),
    });

    const adResult = await adResponse.json();
    const adId = adResult.results?.[0]?.resourceName?.split('/').pop();

    return {
      campaignId,
      adGroupId: adGroupId || 'unknown',
      adId: adId || 'unknown',
    };
  } catch (error) {
    console.error('Google Ads API error:', error);
    const msg = error.message || '';
    if (msg.includes('PERMISSION_DENIED') || msg.includes('permission') || msg.toLowerCase().includes('read-only')) {
      throw new Error(
        'Google Ads: This account may be read-only or you do not have permission to create campaigns. Please use an account with standard access.'
      );
    }
    throw new Error(`Google Ads campaign creation failed: ${msg}`);
  }
}

export async function getGoogleAdsAnalytics(campaignId, dateRange) {
  // Fetch analytics from Google Ads API
  // This is a placeholder structure - implement actual API call
  try {
    // In production, use the Google Ads API to fetch metrics
    // const metrics = await client.report({
    //   entity: 'campaign',
    //   attributes: ['campaign.id', 'campaign.name'],
    //   metrics: ['impressions', 'clicks', 'cost', 'conversions'],
    //   date_constant: 'LAST_30_DAYS',
    // });

    // For now, return placeholder data
    return {
      impressions: 0,
      clicks: 0,
      spend: 0,
      conversions: 0,
      ctr: 0,
      cpc: 0,
      cpm: 0,
    };
  } catch (error) {
    console.error('Google Ads analytics error:', error);
    return {
      impressions: 0,
      clicks: 0,
      spend: 0,
      conversions: 0,
      ctr: 0,
      cpc: 0,
      cpm: 0,
    };
  }
}

