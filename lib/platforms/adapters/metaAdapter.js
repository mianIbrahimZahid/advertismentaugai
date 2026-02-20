/**
 * Meta Ads Adapter
 * Handles Meta (Facebook) Ads platform integration
 */

import { decrypt } from '../../encryption.js';
import connectDB from '../../mongodb.js';
import AdAccount from '../../../models/AdAccount.js';

/**
 * Upload image to Meta Ads and get image hash
 * @param {String} imageUrl - Image URL
 * @param {String} accountId - Ad account ID
 * @param {String} accessToken - Access token
 * @param {String} apiVersion - API version
 * @returns {Promise<String>} Image hash
 */
async function uploadImageToMeta(imageUrl, accountId, accessToken, apiVersion) {
  try {
    // Ensure accountId doesn't have 'act_' prefix
    let cleanAccountId = accountId;
    if (cleanAccountId.startsWith('act_')) {
      cleanAccountId = cleanAccountId.replace('act_', '');
    }
    
    // Download the image
    const imageResponse = await fetch(imageUrl);
    if (!imageResponse.ok) {
      throw new Error(`Failed to download image from ${imageUrl}: ${imageResponse.statusText}`);
    }

    const imageBuffer = await imageResponse.arrayBuffer();
    const imageBlob = new Blob([imageBuffer]);

    // Upload image to Meta
    const formData = new FormData();
    formData.append('bytes', imageBlob);
    formData.append('access_token', accessToken);

    const uploadResponse = await fetch(
      `https://graph.facebook.com/${apiVersion}/act_${cleanAccountId}/adimages`,
      {
        method: 'POST',
        body: formData,
      }
    );

    const uploadData = await uploadResponse.json();

    if (uploadData.error) {
      throw new Error(`Meta image upload failed: ${uploadData.error.message}`);
    }

    // Extract image hash from response
    const imageHash = uploadData.images?.[Object.keys(uploadData.images || {})[0]]?.hash;

    if (!imageHash) {
      throw new Error('Failed to get image hash from Meta upload response');
    }

    return imageHash;
  } catch (error) {
    throw new Error(`Image upload failed: ${error.message}`);
  }
}

const metaAdapter = {
  platform: 'meta',

  /**
   * Validate advertisement asset for Meta Ads
   * @param {Object} advertisement - Advertisement object
   * @throws {Error} If validation fails
   */
  validateAsset(advertisement) {
    // Must require at least 1 image
    if (!advertisement.images || advertisement.images.length === 0) {
      throw new Error('Meta Ads requires at least one image');
    }

    // Check if images have valid URLs
    const validImages = advertisement.images.filter(
      (img) => img && img.url && img.url.trim() !== ''
    );

    if (validImages.length === 0) {
      throw new Error('Meta Ads requires at least one valid image URL');
    }

    // Must require primaryText (description or productDescription)
    if (!advertisement.primaryText && !advertisement.description && !advertisement.productDescription) {
      throw new Error('Meta Ads requires primaryText (description or productDescription)');
    }

    // Must require headline (title or productName)
    if (!advertisement.headline && !advertisement.title && !advertisement.productName) {
      throw new Error('Meta Ads requires headline (title or productName)');
    }

    // Must require destinationUrl
    if (!advertisement.destinationUrl || advertisement.destinationUrl.trim() === '') {
      throw new Error('Meta Ads requires destinationUrl');
    }
  },

  /**
   * Convert campaign data to Meta Ads platform format
   * @param {Object} campaignData - Campaign object with advertisement nested
   * @returns {Object} Formatted data for Meta Ads API
   */
  convertToPlatformFormat(campaignData) {
    const { name, budget, objective, targetAudience, startDate, endDate, advertisement } = campaignData;

    // Use first image as primary
    const primaryImage = advertisement.images[0];

    // Get primaryText (description or productDescription)
    const primaryText = advertisement.primaryText || 
                       advertisement.description || 
                       advertisement.productDescription || 
                       '';

    // Get headline (title or productName)
    const headline = advertisement.headline || 
                     advertisement.title || 
                     advertisement.productName || 
                     '';

    // Map generic objectives to Meta Ads specific objectives
    const objectiveMap = {
      'traffic': 'LINK_CLICKS',
      'conversions': 'CONVERSIONS',
      'awareness': 'BRAND_AWARENESS',
      'engagement': 'POST_ENGAGEMENT',
      // Also handle if already in Meta format
      'LINK_CLICKS': 'LINK_CLICKS',
      'CONVERSIONS': 'CONVERSIONS',
      'BRAND_AWARENESS': 'BRAND_AWARENESS',
      'POST_ENGAGEMENT': 'POST_ENGAGEMENT',
      'APP_INSTALLS': 'APP_INSTALLS',
      'LEAD_GENERATION': 'LEAD_GENERATION',
      'VIDEO_VIEWS': 'VIDEO_VIEWS',
      'REACH': 'REACH',
      'PAGE_LIKES': 'PAGE_LIKES',
      'EVENT_RESPONSES': 'EVENT_RESPONSES',
      'LOCAL_AWARENESS': 'LOCAL_AWARENESS',
      'MESSAGES': 'MESSAGES',
      'OFFER_CLAIMS': 'OFFER_CLAIMS',
      'PRODUCT_CATALOG_SALES': 'PRODUCT_CATALOG_SALES',
      'STORE_VISITS': 'STORE_VISITS',
    };

    // Convert objective to Meta format
    const metaObjective = objective 
      ? (objectiveMap[objective.toLowerCase()] || objectiveMap[objective.toUpperCase()] || 'LINK_CLICKS')
      : 'LINK_CLICKS';

    return {
      campaignName: name || 'Untitled Campaign',
      objective: metaObjective,
      dailyBudget: budget?.daily || budget?.lifetime || 10, // Default to $10/day
      targeting: {
        ageMin: targetAudience?.ageMin || 18,
        ageMax: targetAudience?.ageMax || 65,
        genders: targetAudience?.genders || [1, 2], // 1=male, 2=female
        locations: targetAudience?.locations || ['US'],
      },
      creative: {
        headline: headline,
        primaryText: primaryText,
        description: advertisement.description || advertisement.productDescription || '',
        imageUrl: primaryImage.url,
        destinationUrl: advertisement.destinationUrl,
        images: advertisement.images || [],
      },
      startDate: startDate,
      endDate: endDate,
    };
  },

  /**
   * Create campaign on Meta Ads
   * @param {Object} formattedData - Formatted campaign data from convertToPlatformFormat
   * @param {String|Object} adAccountOrId - AdAccount document object or ID string
   * @returns {Promise<Object>} { campaignId, adSetId, adId }
   */
  async createCampaign(formattedData, adAccountOrId) {
    await connectDB();

    // Handle both adAccount object and ID string
    let adAccount;
    if (typeof adAccountOrId === 'string') {
      adAccount = await AdAccount.findById(adAccountOrId);
      if (!adAccount) {
        throw new Error('Ad account not found');
      }
    } else {
      adAccount = adAccountOrId;
    }

    // Decrypt access token
    let accessToken;
    try {
      accessToken = decrypt(adAccount.accessToken);
    } catch (error) {
      throw new Error(`Failed to decrypt Meta access token: ${error.message}`);
    }

    const apiVersion = process.env.META_ADS_API_VERSION || 'v19.0';
    let accountId = adAccount.accountId;

    // Ensure accountId doesn't have 'act_' prefix (we'll add it in URL)
    if (accountId && accountId.startsWith('act_')) {
      accountId = accountId.replace('act_', '');
    }

    // Validate accountId is numeric
    if (!accountId || !/^\d+$/.test(accountId)) {
      // Check if it's a Facebook User ID (usually shorter) vs Ad Account ID (usually longer, 15+ digits)
      const isLikelyUserId = accountId && accountId.length < 15;
      
      if (isLikelyUserId) {
        throw new Error(
          `Invalid Meta Ad Account ID. The stored ID (${adAccount.accountId}) appears to be a Facebook User ID, not an Ad Account ID. ` +
          `Please disconnect and reconnect your Meta account. Make sure you grant 'ads_read' permission so we can fetch your actual Ad Account ID.`
        );
      }
      
      throw new Error(
        `Invalid Meta Ad Account ID format: ${adAccount.accountId}. ` +
        `Please reconnect your Meta account. Make sure you have an active Ad Account in Meta Business Manager and grant all required permissions.`
      );
    }

    // Skip validation check - let the actual API call fail with better error message
    // This avoids false positives from validation checks

    // Get Facebook Page ID
    const pageIds = adAccount.facebookPageIds || [];
    const primaryPage = pageIds.find(p => p.isPrimary) || pageIds[0];

    if (!primaryPage || !primaryPage.pageId) {
      throw new Error('No Facebook Page linked to this ad account. Please ensure your Meta account has a connected Facebook Page.');
    }

    // Create Campaign
    const campaignResponse = await fetch(
      `https://graph.facebook.com/${apiVersion}/act_${accountId}/campaigns`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          name: formattedData.campaignName,
          objective: formattedData.objective,
          status: 'PAUSED', // Start paused, user can activate manually
          special_ad_categories: [],
          access_token: accessToken,
        }),
      }
    );

    const campaignData = await campaignResponse.json();

    if (campaignData.error) {
      const errorCode = campaignData.error.code;
      const errorMessage = campaignData.error.message;
      
      // Provide helpful error message for invalid objective
      if (errorCode === 100 && errorMessage?.includes('Objective')) {
        const validObjectives = [
          'APP_INSTALLS', 'BRAND_AWARENESS', 'EVENT_RESPONSES', 'LEAD_GENERATION',
          'LINK_CLICKS', 'LOCAL_AWARENESS', 'MESSAGES', 'OFFER_CLAIMS',
          'PAGE_LIKES', 'POST_ENGAGEMENT', 'PRODUCT_CATALOG_SALES', 'REACH',
          'STORE_VISITS', 'VIDEO_VIEWS', 'OUTCOME_AWARENESS', 'OUTCOME_ENGAGEMENT',
          'OUTCOME_LEADS', 'OUTCOME_SALES', 'OUTCOME_TRAFFIC', 'OUTCOME_APP_PROMOTION', 'CONVERSIONS'
        ];
        throw new Error(
          `Failed to create Meta campaign: (#100) Objective is invalid. ` +
          `Use one of: ${validObjectives.join(', ')}`
        );
      }
      
      // Handle account ID/permission errors
      if (errorCode === 100 && (errorMessage?.includes('does not exist') || errorMessage?.includes('Unsupported post request'))) {
        // Check if accountId looks like a User ID (shorter) vs Ad Account ID (longer)
        const isLikelyUserId = accountId.length < 15;
        
        if (isLikelyUserId) {
          throw new Error(
            `Failed to create Meta campaign: The stored Account ID (${accountId}) appears to be a Facebook User ID, not an Ad Account ID. ` +
            `Please disconnect and reconnect your Meta account. Make sure to grant 'ads_read' permission during connection.`
          );
        }
        
        throw new Error(
          `Failed to create Meta campaign: Ad Account (${accountId}) does not exist or you don't have access. ` +
          `Please reconnect your Meta account with proper permissions (ads_read, ads_management). ` +
          `Make sure you have an active Ad Account in Meta Business Manager.`
        );
      }
      
      // Handle permission errors
      if (errorCode === 200 || errorMessage?.includes('permission')) {
        throw new Error(
          `Failed to create Meta campaign: Missing permissions for Ad Account ${accountId}. ` +
          `Please reconnect your Meta account and grant all required permissions (ads_read, ads_management).`
        );
      }
      
      throw new Error(`Failed to create Meta campaign: ${errorMessage} (Code: ${errorCode})`);
    }

    if (!campaignData.id) {
      throw new Error('Failed to create Meta campaign: No campaign ID returned');
    }

    const campaignId = campaignData.id;

    // Create Ad Set
    const adSetId = await createAdSetHelper(formattedData, adAccount, campaignId);

    // Create Ad
    const adId = await createAdHelper(formattedData, adAccount, campaignId, adSetId, primaryPage.pageId);

    return {
      campaignId,
      adSetId,
      adId,
      adGroupId: adSetId, // Meta uses adSetId as adGroupId
    };
  },

  /**
   * Create ad set on Meta Ads
   * @param {Object} formattedData - Formatted campaign data
   * @param {Object} adAccount - AdAccount document object
   * @param {String} campaignId - Campaign ID
   * @returns {Promise<String>} Ad Set ID
   */
  async createAdSet(formattedData, adAccount, campaignId) {
    return createAdSetHelper(formattedData, adAccount, campaignId);
  },

  /**
   * Create ad on Meta Ads
   * @param {Object} formattedData - Formatted campaign data
   * @param {Object} adAccount - AdAccount document object
   * @param {String} campaignId - Campaign ID
   * @param {String} adSetId - Ad Set ID
   * @param {String} pageId - Facebook Page ID
   * @returns {Promise<String>} Ad ID
   */
  async createAd(formattedData, adAccount, campaignId, adSetId, pageId) {
    return createAdHelper(formattedData, adAccount, campaignId, adSetId, pageId);
  },

  /**
   * Fetch analytics for a campaign
   * @param {Object} adAccount - AdAccount document object
   * @param {String} campaignId - Campaign ID
   * @returns {Promise<Object>} Analytics data
   */
  async fetchAnalytics(adAccount, campaignId) {
    // Decrypt access token
    let accessToken;
    try {
      accessToken = decrypt(adAccount.accessToken);
    } catch (error) {
      throw new Error(`Failed to decrypt Meta access token: ${error.message}`);
    }

    const apiVersion = process.env.META_ADS_API_VERSION || 'v19.0';

    const response = await fetch(
      `https://graph.facebook.com/${apiVersion}/${campaignId}/insights?fields=impressions,clicks,spend,actions&date_preset=last_30d&access_token=${accessToken}`
    );

    const data = await response.json();

    if (data.error) {
      throw new Error(`Failed to fetch Meta analytics: ${data.error.message}`);
    }

    const insights = data.data?.[0] || {};

    return {
      impressions: parseInt(insights.impressions || 0),
      clicks: parseInt(insights.clicks || 0),
      spend: parseFloat(insights.spend || 0),
      conversions: parseInt(
        insights.actions?.find((a) => a.action_type === 'offsite_conversion')?.value || 0
      ),
      ctr: insights.clicks && insights.impressions
        ? (insights.clicks / insights.impressions) * 100
        : 0,
      cpc: insights.clicks && insights.spend
        ? insights.spend / insights.clicks
        : 0,
      cpm: insights.impressions && insights.spend
        ? (insights.spend / insights.impressions) * 1000
        : 0,
    };
  },
};

/**
 * Helper function to create ad set
 */
async function createAdSetHelper(formattedData, adAccount, campaignId) {
    // Decrypt access token
    let accessToken;
    try {
      accessToken = decrypt(adAccount.accessToken);
    } catch (error) {
      throw new Error(`Failed to decrypt Meta access token: ${error.message}`);
    }

    const apiVersion = process.env.META_ADS_API_VERSION || 'v19.0';
    let accountId = adAccount.accountId;
    
    // Ensure accountId doesn't have 'act_' prefix
    if (accountId.startsWith('act_')) {
      accountId = accountId.replace('act_', '');
    }

    const adSetResponse = await fetch(
      `https://graph.facebook.com/${apiVersion}/act_${accountId}/adsets`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          name: `${formattedData.campaignName} - Ad Set`,
          campaign_id: campaignId,
          daily_budget: Math.round(formattedData.dailyBudget * 100), // Convert to cents
          billing_event: 'IMPRESSIONS',
          optimization_goal: 'LINK_CLICKS',
          targeting: {
            age_min: formattedData.targeting.ageMin,
            age_max: formattedData.targeting.ageMax,
            genders: formattedData.targeting.genders,
            geo_locations: {
              countries: formattedData.targeting.locations,
            },
          },
          status: 'PAUSED', // Start paused
          access_token: accessToken,
        }),
      }
    );

    const adSetData = await adSetResponse.json();

    if (adSetData.error) {
      throw new Error(`Failed to create Meta ad set: ${adSetData.error.message} (Code: ${adSetData.error.code})`);
    }

    if (!adSetData.id) {
      throw new Error('Failed to create Meta ad set: No ad set ID returned');
    }

    return adSetData.id;
}

/**
 * Helper function to create ad
 */
async function createAdHelper(formattedData, adAccount, campaignId, adSetId, pageId) {
    // Decrypt access token
    let accessToken;
    try {
      accessToken = decrypt(adAccount.accessToken);
    } catch (error) {
      throw new Error(`Failed to decrypt Meta access token: ${error.message}`);
    }

    const apiVersion = process.env.META_ADS_API_VERSION || 'v19.0';
    let accountId = adAccount.accountId;
    
    // Ensure accountId doesn't have 'act_' prefix
    if (accountId.startsWith('act_')) {
      accountId = accountId.replace('act_', '');
    }

    // Upload image to get image hash
    const imageHash = await uploadImageToMeta(formattedData.creative.imageUrl, accountId, accessToken, apiVersion);

    // Create Ad Creative
    const adCreativeResponse = await fetch(
      `https://graph.facebook.com/${apiVersion}/act_${accountId}/adcreatives`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          name: `${formattedData.campaignName} - Creative`,
          object_story_spec: {
            page_id: pageId,
            link_data: {
              link: formattedData.creative.destinationUrl,
              message: formattedData.creative.primaryText,
              image_hash: imageHash,
              name: formattedData.creative.headline,
              description: formattedData.creative.description,
            },
          },
          access_token: accessToken,
        }),
      }
    );

    const adCreativeData = await adCreativeResponse.json();

    if (adCreativeData.error) {
      throw new Error(`Failed to create Meta ad creative: ${adCreativeData.error.message} (Code: ${adCreativeData.error.code})`);
    }

    if (!adCreativeData.id) {
      throw new Error('Failed to create Meta ad creative: No creative ID returned');
    }

    // Create Ad (accountId already formatted above)
    const adResponse = await fetch(
      `https://graph.facebook.com/${apiVersion}/act_${accountId}/ads`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          name: `${formattedData.campaignName} - Ad`,
          adset_id: adSetId,
          creative: { creative_id: adCreativeData.id },
          status: 'PAUSED', // Start paused
          access_token: accessToken,
        }),
      }
    );

    const adData = await adResponse.json();

    if (adData.error) {
      throw new Error(`Failed to create Meta ad: ${adData.error.message} (Code: ${adData.error.code})`);
    }

    if (!adData.id) {
      throw new Error('Failed to create Meta ad: No ad ID returned');
    }

    return adData.id;
}

export default metaAdapter;
