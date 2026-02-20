/**
 * Platform permission validation before publishing
 * Validates ad account permissions, ability to create campaigns, and that account is not read-only.
 * Google Ads: full validation; Meta/TikTok: fail gracefully with clear errors from adapter when create fails.
 */

import { validateGoogleAdsPermissions } from './googleAds.js';

/**
 * Validate that the ad account has permission to create campaigns for the given platform
 * @param {string} platform - 'google' | 'meta' | 'tiktok' | 'youtube'
 * @param {string} adAccountId - AdAccount document _id
 * @returns {Promise<{ valid: boolean, message?: string }>}
 */
export async function validateAdAccountPermissions(platform, adAccountId) {
  const normalized = (platform || '').toLowerCase();

  if (normalized === 'google' || normalized === 'youtube') {
    return validateGoogleAdsPermissions(adAccountId);
  }

  // Meta/TikTok: no pre-check implemented; createCampaign will fail with platform error
  // Future: add validateMetaAdsPermissions, validateTikTokAdsPermissions
  return { valid: true };
}
