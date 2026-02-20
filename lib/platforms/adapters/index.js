/**
 * Platform Adapters Registry
 * Centralized access to all platform adapters
 */

import { GoogleAdsAdapter } from './GoogleAdsAdapter.js';
import { YouTubeAdsAdapter } from './YouTubeAdsAdapter.js';
import { MetaAdsAdapter } from './MetaAdsAdapter.js';
import { TikTokAdsAdapter } from './TikTokAdsAdapter.js';
import metaAdapter from './metaAdapter.js';

// Registry of all adapters
const adapters = {
  google: new GoogleAdsAdapter(),
  youtube: new YouTubeAdsAdapter(),
  meta: metaAdapter,
  tiktok: new TikTokAdsAdapter(),
};

/**
 * Get adapter for a specific platform
 * @param {String} platform - Platform name
 * @returns {BaseAdapter} Platform adapter instance
 */
export function getAdapter(platform) {
  const platformLower = platform.toLowerCase();
  
  // Ensure meta adapter is returned for meta platform
  if (platformLower === 'meta') {
    return metaAdapter;
  }
  
  const adapter = adapters[platformLower];
  if (!adapter) {
    throw new Error(`No adapter found for platform: ${platform}`);
  }
  return adapter;
}

/**
 * Get all available adapters
 * @returns {Object} Object with platform names as keys and adapters as values
 */
export function getAllAdapters() {
  return adapters;
}

/**
 * Get list of supported platforms
 * @returns {Array<String>} Array of platform names
 */
export function getSupportedPlatforms() {
  return Object.keys(adapters);
}

export { GoogleAdsAdapter, YouTubeAdsAdapter, MetaAdsAdapter, TikTokAdsAdapter };

