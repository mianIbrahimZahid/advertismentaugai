/**
 * Campaign Executor
 * Handles multi-platform campaign creation and execution
 */

import { getAdapter } from './adapters/index.js';
import { validateAssetForPlatforms } from './assetValidator.js';
import { validateAdAccountPermissions } from './permissionValidator.js';
import connectDB from '../mongodb.js';
import AdAccount from '../../models/AdAccount.js';

/**
 * Execute campaign on multiple platforms
 * @param {Object} campaign - Campaign object with advertisement populated
 * @param {Array<String>} platforms - Array of platform names to execute on
 * @param {Object} campaignData - Campaign data (name, budget, etc.)
 * @returns {Promise<Object>} Execution results
 */
export async function executeMultiPlatformCampaign(campaign, platforms, campaignData) {
  await connectDB();

  const results = {
    success: [],
    failed: [],
    skipped: [],
    total: platforms.length,
  };

  // Catalog campaign (Meta single product): no advertisement asset
  const isMetaCatalogCampaign = campaign.metaCatalogId && campaign.metaProductRetailerId;
  const validation = isMetaCatalogCampaign
    ? { compatible: ['meta'], incompatible: [] }
    : validateAssetForPlatforms(campaign.advertisement, platforms);

  // Execute on each platform
  const executionPromises = platforms.map(async (platform) => {
    const platformResult = {
      platform,
      status: 'pending',
      error: null,
      platformIds: null,
    };

    try {
      // Get adapter for platform
      const adapter = getAdapter(platform);

      // Validate asset compatibility - use adapter's validateAsset if available (skip for Meta catalog campaign)
      let platformValidation = { valid: true };
      try {
        if (platform === 'meta' && isMetaCatalogCampaign) {
          platformValidation = { valid: true };
        } else if (typeof adapter.validateAsset === 'function') {
          try {
            adapter.validateAsset(campaign.advertisement);
            // If no error thrown, validation passed
            platformValidation = { valid: true };
          } catch (validationError) {
            // validateAsset threw an error, validation failed
            platformValidation = {
              valid: false,
              reason: validationError.message || 'Asset validation failed',
            };
          }
        } else {
          // Fallback to previous validation result
          platformValidation = validation.compatible.includes(platform)
            ? { valid: true }
            : validation.incompatible.find((inc) => inc.platform === platform) || { valid: false, reason: 'Asset not compatible' };
        }
      } catch (error) {
        console.error(`[Campaign Executor] Validation error for ${platform}:`, error);
        platformValidation = {
          valid: false,
          reason: `Validation error: ${error.message}`,
        };
      }

      if (!platformValidation || !platformValidation.valid) {
        const reason = platformValidation?.reason || 'Asset not compatible';
        // For Meta, mark as failed instead of skipped if validation fails
        if (platform === 'meta') {
          platformResult.status = 'failed';
          platformResult.error = reason;
          results.failed.push(platformResult);
        } else {
          platformResult.status = 'skipped';
          platformResult.error = reason;
          results.skipped.push(platformResult);
        }
        return platformResult;
      }

      // Find ad account for this platform and user
      // campaign.createdBy is now a User ID, not Admin ID
      const adAccount = await findAdAccountForPlatform(platform, campaign.createdBy);
      if (!adAccount) {
        platformResult.status = 'failed';
        platformResult.error = `No ${platform} ad account connected. Please connect your ${platform} account first.`;
        results.failed.push(platformResult);
        return platformResult;
      }

      // Verify ad account belongs to the user
      if (adAccount.connectedBy.toString() !== campaign.createdBy.toString()) {
        platformResult.status = 'failed';
        platformResult.error = `Ad account access denied`;
        results.failed.push(platformResult);
        return platformResult;
      }

      // Validate platform permissions (e.g. Google: not read-only, can create campaigns)
      const permissionCheck = await validateAdAccountPermissions(platform, adAccount._id.toString());
      if (!permissionCheck.valid) {
        platformResult.status = 'failed';
        platformResult.error = permissionCheck.message || `Permission denied for ${platform}`;
        results.failed.push(platformResult);
        return platformResult;
      }

      // Convert to platform format
      const platformData = adapter.convertToPlatformFormat({
        ...campaignData,
        advertisement: campaign.advertisement,
      });

      // Create campaign on platform
      console.log(`[Campaign Executor] Creating ${platform} campaign for user ${campaign.createdBy}`);
      
      // For Meta, pass full adAccount object; for others, pass ID
      const adAccountParam = platform === 'meta' ? adAccount : adAccount._id;
      const platformIds = await adapter.createCampaign(platformData, adAccountParam);

      platformResult.status = 'success';
      platformResult.platformIds = platformIds;
      results.success.push(platformResult);
      
      console.log(`[Campaign Executor] ${platform} campaign created successfully:`, platformIds);

      return platformResult;
    } catch (error) {
      console.error(`[Campaign Executor] ${platform} campaign creation failed:`, error);
      platformResult.status = 'failed';
      platformResult.error = error.message || 'Unknown error occurred';
      results.failed.push(platformResult);
      
      // Log platform-specific errors for debugging
      if (platform === 'meta') {
        console.error(`[Campaign Executor] Meta Ads error details:`, {
          message: error.message,
          stack: error.stack,
        });
      }
      
      return platformResult;
    }
  });

  // Wait for all executions (parallel execution)
  await Promise.allSettled(executionPromises);

  return results;
}

/**
 * Find ad account for a specific platform and user
 * @param {String} platform - Platform name
 * @param {String} userId - User ID
 * @returns {Promise<Object|null>} Ad account or null
 */
async function findAdAccountForPlatform(platform, userId) {
  await connectDB();
  
  // YouTube uses Google account, so map it
  const platformToSearch = platform === 'youtube' ? 'google' : platform;
  
  const adAccount = await AdAccount.findOne({
    platform: platformToSearch,
    connectedBy: userId,
    isActive: true,
  });

  return adAccount;
}

/**
 * Run publish job (worker): execute multi-platform campaign and update campaign + job status
 * Used for async publish flow; can be invoked without awaiting
 * @param {string} campaignId - Campaign._id
 * @returns {Promise<void>}
 */
export async function runPublishJob(campaignId) {
  const Campaign = (await import('../../models/Campaign.js')).default;
  await connectDB();

  const campaign = await Campaign.findById(campaignId)
    .populate('advertisement', 'title description images videos destinationUrl')
    .populate('adAccounts.adAccount', 'accountName platform')
    .populate('adAccount', 'accountName platform');

  if (!campaign || !campaign.publishJob || campaign.publishJob.status !== 'pending') {
    console.warn(`[Campaign Executor] Publish job not found or not pending: ${campaignId}`);
    return;
  }

  campaign.publishJob.status = 'running';
  campaign.publishJob.startedAt = new Date();
  await campaign.save();

  const platforms =
    campaign.platforms?.length > 0
      ? campaign.platforms
      : campaign.platform
        ? [campaign.platform]
        : [];
  const campaignData = {
    name: campaign.name,
    budget: campaign.budget,
    objective: campaign.objective,
    targetAudience: campaign.targetAudience,
    startDate: campaign.startDate,
    endDate: campaign.endDate,
    metaCatalogId: campaign.metaCatalogId || undefined,
    metaProductRetailerId: campaign.metaProductRetailerId || undefined,
    catalogLandingUrl: campaign.catalogLandingUrl || undefined,
  };

  try {
    const executionResults = await executeMultiPlatformCampaign(
      campaign,
      platforms,
      campaignData
    );
    await updateCampaignWithResults(campaign, executionResults);
    campaign.publishJob.status = 'completed';
    campaign.publishJob.completedAt = new Date();
    campaign.publishJob.executionResult = executionResults;
    campaign.publishJob.errorMessage = undefined;
    await campaign.save();
    console.log(`[Campaign Executor] Publish job completed: ${campaignId}`);
  } catch (err) {
    console.error(`[Campaign Executor] Publish job failed: ${campaignId}`, err);
    campaign.publishJob.status = 'failed';
    campaign.publishJob.completedAt = new Date();
    campaign.publishJob.errorMessage = err.message || 'Publish failed';
    campaign.publishJob.executionResult = null;
    await campaign.save();
  }
}

/**
 * Update campaign with platform execution results
 * @param {Object} campaign - Campaign document
 * @param {Object} executionResults - Results from executeMultiPlatformCampaign
 * @returns {Promise<Object>} Updated campaign
 */
export async function updateCampaignWithResults(campaign, executionResults) {
  // Clear existing platform campaigns
  campaign.platformCampaigns = [];

  // Add results for each platform
  const allResults = [
    ...executionResults.success,
    ...executionResults.failed,
    ...executionResults.skipped,
  ];

  for (const result of allResults) {
    const adAccount = await findAdAccountForPlatform(result.platform, campaign.createdBy);

    campaign.platformCampaigns.push({
      platform: result.platform,
      status: result.status,
      platformCampaignId: result.platformIds?.campaignId || null,
      platformAdGroupId: result.platformIds?.adGroupId || null,
      platformAdId: result.platformIds?.adId || null,
      failureReason: result.error || null,
      executedAt: new Date(),
      adAccount: adAccount?._id || null,
    });
  }

  // Update campaign status based on execution results
  if (executionResults.success.length > 0) {
    // At least one platform succeeded - campaign is active
    campaign.status = 'active';
    console.log(`[Campaign Executor] Campaign ${campaign._id} set to ACTIVE (${executionResults.success.length} platform(s) succeeded)`);
  } else if (executionResults.failed.length > 0) {
    // All platforms failed - keep as draft for retry
    campaign.status = 'draft';
    console.log(`[Campaign Executor] Campaign ${campaign._id} remains DRAFT (all platforms failed)`);
  } else if (executionResults.skipped.length > 0) {
    // All platforms skipped - keep as draft
    campaign.status = 'draft';
    console.log(`[Campaign Executor] Campaign ${campaign._id} remains DRAFT (all platforms skipped)`);
  }

  await campaign.save();
  console.log(`[Campaign Executor] Campaign ${campaign._id} saved with status: ${campaign.status}`);
  return campaign;
}

