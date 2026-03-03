/**
 * Meta Ads Adapter
 * Handles Meta (Facebook) Ads platform integration – Graph API v24.0
 * Campaign objective and ad set optimization_goal must use only valid combinations below.
 */

import { decrypt } from '../../encryption.js';
import connectDB from '../../mongodb.js';
import AdAccount from '../../../models/AdAccount.js';
import { parseMetaError } from '../metaAds.js';

/** Valid objective → optimization_goal + billing_event. Only these combinations are sent to Meta. */
const OBJECTIVE_TO_OPTIMIZATION = {
  OUTCOME_AWARENESS: { optimization_goal: 'REACH', billing_event: 'IMPRESSIONS' },
  AWARENESS:         { optimization_goal: 'REACH', billing_event: 'IMPRESSIONS' },
  OUTCOME_TRAFFIC:   { optimization_goal: 'LINK_CLICKS', billing_event: 'LINK_CLICKS' },
  TRAFFIC:           { optimization_goal: 'LINK_CLICKS', billing_event: 'LINK_CLICKS' },
  OUTCOME_ENGAGEMENT:{ optimization_goal: 'POST_ENGAGEMENT', billing_event: 'IMPRESSIONS' },
  ENGAGEMENT:        { optimization_goal: 'POST_ENGAGEMENT', billing_event: 'IMPRESSIONS' },
  OUTCOME_LEADS:     { optimization_goal: 'LEAD_GENERATION', billing_event: 'IMPRESSIONS' },
  LEADS:             { optimization_goal: 'LEAD_GENERATION', billing_event: 'IMPRESSIONS' },
  OUTCOME_SALES:     { optimization_goal: 'OFFSITE_CONVERSIONS', billing_event: 'IMPRESSIONS' },
  SALES:             { optimization_goal: 'OFFSITE_CONVERSIONS', billing_event: 'IMPRESSIONS' },
  OUTCOME_APP_PROMOTION: { optimization_goal: 'APP_INSTALLS', billing_event: 'IMPRESSIONS' },
  APP_PROMOTION:     { optimization_goal: 'APP_INSTALLS', billing_event: 'IMPRESSIONS' },
};

/** TRAFFIC can also use LANDING_PAGE_VIEWS; default is LINK_CLICKS. */
const TRAFFIC_OPTIMIZATION_OPTIONS = ['LINK_CLICKS', 'LANDING_PAGE_VIEWS'];

/**
 * Get optimization_goal and billing_event for a campaign objective. Throws if objective is invalid.
 * @param {string} objective - Meta campaign objective (e.g. OUTCOME_TRAFFIC, OUTCOME_SALES)
 * @param {string} [optimizationOverride] - Optional override; must be in allowed list for that objective
 */
function getOptimizationForObjective(objective, optimizationOverride) {
  const key = String(objective || '').trim() || 'OUTCOME_TRAFFIC';
  const mapping = OBJECTIVE_TO_OPTIMIZATION[key];
  if (!mapping) {
    const valid = Object.keys(OBJECTIVE_TO_OPTIMIZATION).join(', ');
    throw new Error(`Meta: invalid campaign objective "${objective}". Use one of: ${valid}`);
  }
  let optimization_goal = mapping.optimization_goal;
  if (optimizationOverride) {
    const allowed = key.includes('TRAFFIC') ? TRAFFIC_OPTIMIZATION_OPTIONS : [mapping.optimization_goal];
    if (!allowed.includes(optimizationOverride)) {
      throw new Error(`Meta: optimization_goal "${optimizationOverride}" is not allowed for objective "${key}". Allowed: ${allowed.join(', ')}`);
    }
    optimization_goal = optimizationOverride;
  }
  return { optimization_goal, billing_event: mapping.billing_event };
}

import { uploadImageToMeta as uploadImageToMetaLib } from '../metaImageUpload.js';

/** Wrapper so adapter uses shared upload with parseMetaError. */
async function uploadImageToMeta(imageUrl, accountId, accessToken, apiVersion) {
  return uploadImageToMetaLib(imageUrl, accountId, accessToken, apiVersion, parseMetaError);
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

    // Map generic objectives to Meta Ads specific objectives.
    // Meta now uses OUTCOME_* objectives; legacy LINK_CLICKS etc. are deprecated/invalid.
    const objectiveMap = {
      'traffic': 'OUTCOME_TRAFFIC',
      'conversions': 'OUTCOME_SALES',
      'awareness': 'OUTCOME_AWARENESS',
      'engagement': 'OUTCOME_ENGAGEMENT',
      // OUTCOME_* (current)
      'OUTCOME_TRAFFIC': 'OUTCOME_TRAFFIC',
      'OUTCOME_SALES': 'OUTCOME_SALES',
      'OUTCOME_AWARENESS': 'OUTCOME_AWARENESS',
      'OUTCOME_ENGAGEMENT': 'OUTCOME_ENGAGEMENT',
      'OUTCOME_LEADS': 'OUTCOME_LEADS',
      'OUTCOME_APP_PROMOTION': 'OUTCOME_APP_PROMOTION',
      // Legacy (if still accepted for some accounts)
      'LINK_CLICKS': 'OUTCOME_TRAFFIC',
      'CONVERSIONS': 'OUTCOME_SALES',
      'BRAND_AWARENESS': 'OUTCOME_AWARENESS',
      'POST_ENGAGEMENT': 'OUTCOME_ENGAGEMENT',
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

    const raw = (objective && String(objective).trim()) || '';
    const key = raw.toLowerCase() || raw.toUpperCase();
    const metaObjective = objectiveMap[key] || objectiveMap[raw] || 'OUTCOME_TRAFFIC';

    // Optional manual bid: in dollars (converted to cents in ad set). bidAmount = bid cap; costCap = cost cap strategy.
    const bidAmountDollars = budget?.bidAmount != null ? Number(budget.bidAmount) : null;
    const costCapDollars = budget?.costCap != null ? Number(budget.costCap) : null;

    // For SALES/OUTCOME_SALES (OFFSITE_CONVERSIONS), pixel and event type are required on ad set promoted_object.
    const metaPixelId = campaignData.metaPixelId ?? budget?.metaPixelId ?? null;
    const metaCustomEventType = campaignData.metaCustomEventType ?? budget?.metaCustomEventType ?? 'PURCHASE';

    return {
      campaignName: name || 'Untitled Campaign',
      objective: metaObjective,
      dailyBudget: budget?.daily || budget?.lifetime || 10, // Default to $10/day
      bidAmount: Number.isFinite(bidAmountDollars) && bidAmountDollars > 0 ? bidAmountDollars : null,
      costCap: Number.isFinite(costCapDollars) && costCapDollars > 0 ? costCapDollars : null,
      metaPixelId: metaPixelId || null,
      metaCustomEventType: (metaCustomEventType && String(metaCustomEventType).trim()) || 'PURCHASE',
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

    const apiVersion = process.env.META_ADS_API_VERSION || 'v24.0';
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

    // Validate objective before API call (must have valid objective → optimization mapping)
    try {
      getOptimizationForObjective(formattedData.objective);
    } catch (err) {
      throw new Error(`Meta campaign validation: ${err.message}`);
    }

    // Create Campaign (is_adset_budget_sharing_enabled required when not using campaign budget)
    const campaignResponse = await fetch(
      `https://graph.facebook.com/${apiVersion}/act_${accountId}/campaigns`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: new URLSearchParams({
          name: formattedData.campaignName,
          objective: formattedData.objective,
          status: 'PAUSED',
          special_ad_categories: '[]',
          is_adset_budget_sharing_enabled: '0', // 0 = false, required when not using campaign budget
          access_token: accessToken,
        }).toString(),
      }
    );

    const campaignData = await campaignResponse.json();

    if (campaignData.error) {
      const errorCode = campaignData.error.code;
      const errorMessage = campaignData.error.message;
      const metaMsg = parseMetaError(campaignData);

      if (errorCode === 190) {
        throw new Error(metaMsg || 'Invalid or expired token. Please reconnect your Meta account.');
      }
      // Invalid objective or performance goal mismatch
      if (errorCode === 100 && (errorMessage?.includes('Objective') || errorMessage?.includes('performance goal'))) {
        const validObjectives = Object.keys(OBJECTIVE_TO_OPTIMIZATION).join(', ');
        throw new Error(
          `Failed to create Meta campaign: (#100) ${errorMessage}. ` +
          `Valid objectives: ${validObjectives}`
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
      
      // Handle permission errors (200)
      if (errorCode === 200 || errorMessage?.includes('permission')) {
        throw new Error(metaMsg || `Missing permissions for Ad Account ${accountId}. Please reconnect and grant ads_read, ads_management.`);
      }
      throw new Error(metaMsg || `Failed to create Meta campaign: ${campaignData.error.error_user_msg || errorMessage} (Code: ${errorCode})`);
    }

    if (!campaignData.id) {
      throw new Error('Failed to create Meta campaign: No campaign ID returned');
    }

    const campaignId = campaignData.id;

    // Create Ad Set (pass page_id for promoted_object – required by Meta)
    const adSetId = await createAdSetHelper(formattedData, adAccount, campaignId, primaryPage.pageId);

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
  async createAdSet(formattedData, adAccount, campaignId, pageId) {
    return createAdSetHelper(formattedData, adAccount, campaignId, pageId);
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

    const apiVersion = process.env.META_ADS_API_VERSION || 'v24.0';

    const response = await fetch(
      `https://graph.facebook.com/${apiVersion}/${campaignId}/insights?fields=impressions,clicks,spend,actions&date_preset=last_30d&access_token=${accessToken}`
    );

    const data = await response.json();

    if (data.error) {
      const msg = parseMetaError(data);
      throw new Error(msg || `Failed to fetch Meta analytics: ${data.error.message}`);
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
 * @param {string} [pageId] - Facebook Page ID for promoted_object (required for most campaigns)
 */
async function createAdSetHelper(formattedData, adAccount, campaignId, pageId) {
    // Decrypt access token
    let accessToken;
    try {
      accessToken = decrypt(adAccount.accessToken);
    } catch (error) {
      throw new Error(`Failed to decrypt Meta access token: ${error.message}`);
    }

    const apiVersion = process.env.META_ADS_API_VERSION || 'v24.0';
    let accountId = adAccount.accountId;

    if (accountId.startsWith('act_')) {
      accountId = accountId.replace('act_', '');
    }

    // Strict objective → optimization_goal + billing_event (no mismatches sent to Meta)
    const campaignObjective = formattedData.objective || 'OUTCOME_TRAFFIC';
    let optimization_goal;
    let billing_event;
    try {
      const opt = getOptimizationForObjective(campaignObjective, formattedData.optimizationGoalOverride);
      optimization_goal = opt.optimization_goal;
      billing_event = opt.billing_event;
    } catch (err) {
      throw new Error(`Meta ad set validation: ${err.message}`);
    }

    // OFFSITE_CONVERSIONS requires promoted_object with pixel_id and custom_event_type
    if (optimization_goal === 'OFFSITE_CONVERSIONS') {
      const pixelId = formattedData.metaPixelId || null;
      const customEventType = formattedData.metaCustomEventType || 'PURCHASE';
      if (!pixelId || String(pixelId).trim() === '') {
        throw new Error(
          'Meta ad set: optimization_goal OFFSITE_CONVERSIONS (Sales) requires a Meta Pixel ID. ' +
          'Provide metaPixelId on the campaign or in budget.'
        );
      }
    }

    const targeting = {
      age_min: formattedData.targeting?.ageMin ?? 18,
      age_max: formattedData.targeting?.ageMax ?? 65,
      genders: formattedData.targeting?.genders || [1, 2],
      geo_locations: {
        countries: formattedData.targeting?.locations?.length ? formattedData.targeting.locations : ['US'],
      },
    };

    // Bidding: LOWEST_COST_WITHOUT_CAP = no bid_amount/cost_cap; LOWEST_COST_WITH_BID_CAP = bid_amount required (cents); COST_CAP = cost_cap (cents).
    let bidStrategy = 'LOWEST_COST_WITHOUT_CAP';
    const hasBidAmount = formattedData.bidAmount != null && Number.isFinite(formattedData.bidAmount) && formattedData.bidAmount > 0;
    const hasCostCap = formattedData.costCap != null && Number.isFinite(formattedData.costCap) && formattedData.costCap > 0;
    if (hasBidAmount && hasCostCap) {
      throw new Error('Meta ad set: provide either bid cap (bidAmount) or cost cap (costCap), not both.');
    }
    if (hasBidAmount) {
      bidStrategy = 'LOWEST_COST_WITH_BID_CAP';
    } else if (hasCostCap) {
      bidStrategy = 'COST_CAP';
    }

    const form = new URLSearchParams();
    form.set('name', `${formattedData.campaignName} - Ad Set`);
    form.set('campaign_id', campaignId);
    form.set('daily_budget', String(Math.round((formattedData.dailyBudget || 10) * 100)));
    form.set('billing_event', billing_event);
    form.set('optimization_goal', optimization_goal);
    form.set('bid_strategy', bidStrategy);
    if (bidStrategy === 'LOWEST_COST_WITH_BID_CAP') {
      form.set('bid_amount', String(Math.round(formattedData.bidAmount * 100)));
    } else if (bidStrategy === 'COST_CAP') {
      form.set('cost_cap', String(Math.round(formattedData.costCap * 100)));
    }
    form.set('is_adset_budget_sharing_enabled', 'false');
    form.set('targeting', JSON.stringify(targeting));
    form.set('status', 'PAUSED');
    form.set('access_token', accessToken);

    // promoted_object: page_id always when provided; for OFFSITE_CONVERSIONS add pixel_id + custom_event_type
    if (pageId || optimization_goal === 'OFFSITE_CONVERSIONS') {
      const promotedObject = {};
      if (pageId) promotedObject.page_id = pageId;
      if (optimization_goal === 'OFFSITE_CONVERSIONS') {
        promotedObject.pixel_id = String(formattedData.metaPixelId).trim();
        promotedObject.custom_event_type = (formattedData.metaCustomEventType || 'PURCHASE').trim();
      }
      if (Object.keys(promotedObject).length > 0) {
        form.set('promoted_object', JSON.stringify(promotedObject));
      }
    }

    const adSetResponse = await fetch(
      `https://graph.facebook.com/${apiVersion}/act_${accountId}/adsets`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: form.toString(),
      }
    );

    const adSetData = await adSetResponse.json();

    if (adSetData.error) {
      const msg = parseMetaError(adSetData);
      throw new Error(msg || `Failed to create Meta ad set: ${adSetData.error.error_user_msg || adSetData.error.message} (Code: ${adSetData.error.code})`);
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

    const apiVersion = process.env.META_ADS_API_VERSION || 'v24.0';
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
      const msg = parseMetaError(adCreativeData);
      throw new Error(msg || `Failed to create Meta ad creative: ${adCreativeData.error.message} (Code: ${adCreativeData.error.code})`);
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
      const msg = parseMetaError(adData);
      throw new Error(msg || `Failed to create Meta ad: ${adData.error.message} (Code: ${adData.error.code})`);
    }

    if (!adData.id) {
      throw new Error('Failed to create Meta ad: No ad ID returned');
    }

    return adData.id;
}

export default metaAdapter;
