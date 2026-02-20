/**
 * Asset Validator
 * Validates advertisement assets against platform requirements
 */

import { getAdapter } from './adapters/index.js';

/**
 * Validate asset compatibility with a platform
 * @param {Object} advertisement - Advertisement object
 * @param {String} platform - Platform name
 * @returns {Object} { valid: boolean, reason?: string }
 */
export function validateAssetForPlatform(advertisement, platform) {
  try {
    const adapter = getAdapter(platform);
    
    // Check if validateAsset function exists
    if (typeof adapter.validateAsset !== 'function') {
      throw new Error(`${adapter.platform || platform} adapter missing validateAsset()`);
    }
    
    // Call validateAsset - it may throw or return {valid: boolean}
    const result = adapter.validateAsset(advertisement);
    
    // If it returns an object with valid property, use it
    if (result && typeof result === 'object' && 'valid' in result) {
      return result;
    }
    
    // If no error thrown and no result, assume valid
    return { valid: true };
  } catch (error) {
    return {
      valid: false,
      reason: `Validation error: ${error.message}`,
    };
  }
}

/**
 * Validate asset compatibility with multiple platforms
 * @param {Object} advertisement - Advertisement object
 * @param {Array<String>} platforms - Array of platform names
 * @returns {Object} { valid: boolean, compatible: Array, incompatible: Array }
 */
export function validateAssetForPlatforms(advertisement, platforms) {
  const results = {
    valid: true,
    compatible: [],
    incompatible: [],
  };

  platforms.forEach((platform) => {
    const validation = validateAssetForPlatform(advertisement, platform);
    
    if (validation.valid) {
      results.compatible.push(platform);
    } else {
      results.valid = false;
      results.incompatible.push({
        platform,
        reason: validation.reason,
      });
    }
  });

  return results;
}

/**
 * Get recommended platforms based on asset content
 * @param {Object} advertisement - Advertisement object
 * @returns {Object} { recommended: Array, notRecommended: Array }
 */
export function getRecommendedPlatforms(advertisement) {
  const hasVideo = advertisement.videos && advertisement.videos.length > 0;
  const hasImages = advertisement.images && advertisement.images.length > 0;

  const recommended = [];
  const notRecommended = [];

  // Platforms that work with videos
  if (hasVideo) {
    recommended.push('youtube', 'tiktok');
  } else {
    notRecommended.push(
      { platform: 'youtube', reason: 'Video required' },
      { platform: 'tiktok', reason: 'Video required' }
    );
  }

  // Platforms that work with images
  if (hasImages) {
    recommended.push('google', 'meta');
  } else {
    notRecommended.push(
      { platform: 'google', reason: 'Image required' },
      { platform: 'meta', reason: 'Image required' }
    );
  }

  return {
    recommended: [...new Set(recommended)], // Remove duplicates
    notRecommended,
  };
}

