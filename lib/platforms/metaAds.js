import AdAccount from '../../models/AdAccount';
import { decrypt, encrypt } from '../encryption';
import connectDB from '../mongodb';

/**
 * Meta Ads API Helper
 * Uses Facebook Marketing API
 */

/**
 * Refresh Meta Ads access token
 * Meta tokens can be long-lived (60 days) or short-lived
 * If expired, we need to re-authenticate via OAuth
 */
export async function refreshMetaAdsToken(adAccount) {
  await connectDB();
  
  let currentToken;
  try {
    currentToken = decrypt(adAccount.accessToken);
  } catch (decryptError) {
    console.error('Failed to decrypt token:', decryptError);
    throw new Error('Failed to decrypt Meta access token. Please reconnect your Meta account.');
  }
  
  // Check if token is actually expired by making a test API call
  try {
    const testResponse = await fetch(
      `https://graph.facebook.com/v18.0/me?access_token=${currentToken}&fields=id`
    );
    const testData = await testResponse.json();
    
    if (testData.error) {
      // Token is invalid or expired
      const errorCode = testData.error.code;
      const errorMessage = testData.error.message;
      
      console.error('Meta token validation failed:', {
        code: errorCode,
        message: errorMessage,
        type: testData.error.type,
      });
      
      // Check if it's a token expiration error
      if (errorCode === 190 || errorMessage?.includes('expired') || errorMessage?.includes('invalid')) {
        // Try to exchange for long-lived token
        try {
          const appId = process.env.META_ADS_APP_ID;
          const appSecret = process.env.META_ADS_APP_SECRET;
          
          if (!appId || !appSecret) {
            throw new Error('Meta Ads app credentials not configured');
          }
          
          const refreshUrl = new URL('https://graph.facebook.com/v18.0/oauth/access_token');
          refreshUrl.searchParams.set('grant_type', 'fb_exchange_token');
          refreshUrl.searchParams.set('client_id', appId);
          refreshUrl.searchParams.set('client_secret', appSecret);
          refreshUrl.searchParams.set('fb_exchange_token', currentToken);
          
          const refreshResponse = await fetch(refreshUrl.toString());
          const refreshData = await refreshResponse.json();
          
          if (refreshData.error) {
            console.error('Token exchange failed:', refreshData.error);
            throw new Error(`Token refresh failed: ${refreshData.error.message}`);
          }
          
          if (refreshData.access_token) {
            // Update token in database
            const newEncryptedToken = encrypt(refreshData.access_token);
            adAccount.accessToken = newEncryptedToken;
            if (refreshData.expires_in) {
              adAccount.expiresAt = new Date(Date.now() + refreshData.expires_in * 1000);
            }
            await adAccount.save();
            
            console.log('Meta token refreshed successfully');
            return refreshData.access_token;
          }
        } catch (refreshError) {
          console.error('Token refresh failed:', refreshError);
          throw new Error(`Meta access token expired and refresh failed: ${refreshError.message}. Please reconnect your Meta account.`);
        }
      }
      
      // If refresh failed or it's not a token error, throw
      throw new Error(`Meta authentication failed: ${errorMessage} (Code: ${errorCode}). Please reconnect your Meta account.`);
    }
    
    // Token is still valid
    return currentToken;
  } catch (error) {
    // If it's already our custom error, re-throw it
    if (error.message && error.message.includes('reconnect')) {
      throw error;
    }
    // Otherwise, wrap it
    console.error('Error validating Meta token:', error);
    throw new Error(`Meta token validation error: ${error.message}. Please reconnect your Meta account.`);
  }
}

/**
 * Get Meta Ads API client with valid access token
 * Automatically refreshes token if expired
 */
export async function getMetaAdsClient(adAccountId) {
  await connectDB();

  const adAccount = await AdAccount.findById(adAccountId);
  if (!adAccount || adAccount.platform !== 'meta') {
    throw new Error('Invalid Meta Ads account');
  }

  if (!adAccount.isActive) {
    throw new Error('Meta Ads account is not active. Please reconnect your account.');
  }

  // Decrypt the access token
  let accessToken;
  try {
    accessToken = decrypt(adAccount.accessToken);
  } catch (decryptError) {
    console.error('Failed to decrypt Meta access token:', decryptError);
    throw new Error('Failed to decrypt Meta access token. The token may be corrupted. Please reconnect your Meta account.');
  }

  // Check expiration date if available
  if (adAccount.expiresAt && new Date() >= adAccount.expiresAt) {
    console.log('Meta token expired, attempting refresh...');
    try {
      accessToken = await refreshMetaAdsToken(adAccount);
    } catch (refreshError) {
      console.error('Token refresh failed:', refreshError);
      throw new Error(`Meta Ads token expired and refresh failed: ${refreshError.message}. Please reconnect your Meta account.`);
    }
  } else {
    // Token not expired, but validate it's still working with a lightweight check
    // Only validate if token is close to expiration (within 7 days) or if no expiration date
    const shouldValidate = !adAccount.expiresAt || 
      (adAccount.expiresAt && new Date(adAccount.expiresAt.getTime() - 7 * 24 * 60 * 60 * 1000) <= new Date());
    
    if (shouldValidate) {
      try {
        // Quick validation - just check if token works
        const testResponse = await fetch(
          `https://graph.facebook.com/v18.0/me?access_token=${accessToken}&fields=id`
        );
        const testData = await testResponse.json();
        
        if (testData.error) {
          console.error('Token validation failed:', testData.error);
          // Try to refresh the token
          try {
            accessToken = await refreshMetaAdsToken(adAccount);
          } catch (refreshError) {
            throw new Error(`Meta Ads authentication failed: ${testData.error.message || 'Invalid token'}. Please reconnect your Meta account.`);
          }
        }
      } catch (validationError) {
        console.error('Token validation error:', validationError);
        // If validation fails but it's not a token error, continue with the token
        // Only throw if it's clearly an authentication issue
        if (validationError.message && validationError.message.includes('token')) {
          throw validationError;
        }
      }
    }
  }

  // Get Facebook Page IDs from ad account
  const pageIds = adAccount.facebookPageIds || [];
  const primaryPage = pageIds.find(p => p.isPrimary) || pageIds[0];

  return {
    accessToken,
    accountId: adAccount.accountId,
    apiVersion: 'v18.0',
    primaryPageId: primaryPage?.pageId || null,
    allPageIds: pageIds.map(p => p.pageId),
  };
}

/**
 * Upload image to Meta Ads and get image hash
 * Required for creating ad creatives
 */
export async function uploadImageToMeta(imageUrl, adAccountId) {
  const client = await getMetaAdsClient(adAccountId);
  const { accessToken, accountId, apiVersion } = client;

  try {
    // First, download the image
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
      `https://graph.facebook.com/${apiVersion}/act_${accountId}/adimages`,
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
    // Response format: { "images": { "hash": "..." } }
    const imageHash = uploadData.images?.[Object.keys(uploadData.images || {})[0]]?.hash;
    
    if (!imageHash) {
      throw new Error('Failed to get image hash from Meta upload response');
    }

    console.log(`Image uploaded successfully, hash: ${imageHash}`);
    return imageHash;
  } catch (error) {
    console.error('Error uploading image to Meta:', error);
    throw new Error(`Image upload failed: ${error.message}`);
  }
}

/**
 * Create Meta Ads Campaign with comprehensive error handling
 */
export async function createMetaAdsCampaign(campaignData, adAccountId) {
  const client = await getMetaAdsClient(adAccountId);
  const { accessToken, accountId, apiVersion, primaryPageId } = client;

  // Validate required data
  if (!primaryPageId) {
    throw new Error('No Facebook Page linked to this ad account. Please ensure your Meta account has a connected Facebook Page.');
  }

  if (!campaignData.advertisement || !campaignData.advertisement.images || campaignData.advertisement.images.length === 0) {
    throw new Error('At least one product image is required to create Meta ad creative.');
  }

  // Upload first image to get image hash
  const primaryImage = campaignData.advertisement.images[0];
  let imageHash;
  
  try {
    console.log(`Uploading image: ${primaryImage.url}`);
    imageHash = await uploadImageToMeta(primaryImage.url, adAccountId);
  } catch (error) {
    console.error('Image upload error:', error);
    throw new Error(`Failed to upload product image: ${error.message}`);
  }

  // Create Campaign
  let campaign;
  try {
    const campaignResponse = await fetch(
      `https://graph.facebook.com/${apiVersion}/act_${accountId}/campaigns`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          name: campaignData.name,
          objective: campaignData.objective.toUpperCase(), // TRAFFIC, CONVERSIONS, etc.
          status: 'ACTIVE',
          special_ad_categories: [],
          access_token: accessToken,
        }),
      }
    );

    campaign = await campaignResponse.json();

    if (campaign.error) {
      console.error('Meta Campaign creation error:', campaign.error);
      throw new Error(`Failed to create Meta campaign: ${campaign.error.message} (Code: ${campaign.error.code})`);
    }

    if (!campaign.id) {
      throw new Error('Failed to create Meta campaign: No campaign ID returned');
    }

    console.log(`Meta Campaign created successfully: ${campaign.id}`);
  } catch (error) {
    console.error('Error creating Meta campaign:', error);
    throw error;
  }

  // Create Ad Set
  let adSet;
  try {
    const adSetResponse = await fetch(
      `https://graph.facebook.com/${apiVersion}/act_${accountId}/adsets`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          name: `${campaignData.name} - Ad Set`,
          campaign_id: campaign.id,
          daily_budget: campaignData.budget.daily * 100, // Convert to cents
          billing_event: 'IMPRESSIONS',
          optimization_goal: 'LINK_CLICKS',
          targeting: {
            age_min: campaignData.targetAudience.ageMin || 18,
            age_max: campaignData.targetAudience.ageMax || 65,
            genders: campaignData.targetAudience.genders || [1, 2], // 1=male, 2=female
            geo_locations: {
              countries: campaignData.targetAudience.locations || ['US'],
            },
          },
          status: 'ACTIVE',
          access_token: accessToken,
        }),
      }
    );

    adSet = await adSetResponse.json();

    if (adSet.error) {
      console.error('Meta Ad Set creation error:', adSet.error);
      throw new Error(`Failed to create Meta ad set: ${adSet.error.message} (Code: ${adSet.error.code})`);
    }

    if (!adSet.id) {
      throw new Error('Failed to create Meta ad set: No ad set ID returned');
    }

    console.log(`Meta Ad Set created successfully: ${adSet.id}`);
  } catch (error) {
    console.error('Error creating Meta ad set:', error);
    throw error;
  }

  // Create Ad Creative with proper page_id and link_data
  let adCreative;
  try {
    // Use product description or fallback to advertisement description
    const message = campaignData.advertisement.productDescription || 
                    campaignData.advertisement.description || 
                    campaignData.advertisement.title || 
                    '';

    const adCreativeResponse = await fetch(
      `https://graph.facebook.com/${apiVersion}/act_${accountId}/adcreatives`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          name: `${campaignData.name} - Creative`,
          object_story_spec: {
            page_id: primaryPageId, // Use stored Facebook Page ID
            link_data: {
              link: campaignData.advertisement.destinationUrl,
              message: message,
              image_hash: imageHash, // Use uploaded image hash
              name: campaignData.advertisement.productName || campaignData.advertisement.title || '',
              description: campaignData.advertisement.productDescription || campaignData.advertisement.description || '',
            },
          },
          access_token: accessToken,
        }),
      }
    );

    adCreative = await adCreativeResponse.json();

    if (adCreative.error) {
      console.error('Meta Ad Creative creation error:', adCreative.error);
      throw new Error(`Failed to create Meta ad creative: ${adCreative.error.message} (Code: ${adCreative.error.code})`);
    }

    if (!adCreative.id) {
      throw new Error('Failed to create Meta ad creative: No creative ID returned');
    }

    console.log(`Meta Ad Creative created successfully: ${adCreative.id}`);
  } catch (error) {
    console.error('Error creating Meta ad creative:', error);
    throw error;
  }

  // Create Ad
  let ad;
  try {
    const adResponse = await fetch(
      `https://graph.facebook.com/${apiVersion}/act_${accountId}/ads`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          name: `${campaignData.name} - Ad`,
          adset_id: adSet.id,
          creative: { creative_id: adCreative.id },
          status: 'ACTIVE',
          access_token: accessToken,
        }),
      }
    );

    ad = await adResponse.json();

    if (ad.error) {
      console.error('Meta Ad creation error:', ad.error);
      throw new Error(`Failed to create Meta ad: ${ad.error.message} (Code: ${ad.error.code})`);
    }

    if (!ad.id) {
      throw new Error('Failed to create Meta ad: No ad ID returned');
    }

    console.log(`Meta Ad created successfully: ${ad.id}`);
    console.log(`Campaign ${campaign.id} is now ACTIVE and running on Meta`);

    return {
      campaignId: campaign.id,
      adSetId: adSet.id,
      adId: ad.id,
    };
  } catch (error) {
    console.error('Error creating Meta ad:', error);
    throw error;
  }
}

export async function getMetaAdsAnalytics(campaignId, dateRange, adAccountId) {
  const { accessToken, apiVersion } = await getMetaAdsClient(adAccountId);

  const response = await fetch(
    `https://graph.facebook.com/${apiVersion}/${campaignId}/insights?fields=impressions,clicks,spend,actions&date_preset=last_30d&access_token=${accessToken}`
  );

  const data = await response.json();

  if (data.error) {
    throw new Error(data.error.message);
  }

  const insights = data.data[0] || {};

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
}

