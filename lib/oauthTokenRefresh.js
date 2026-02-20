/**
 * OAuth Token Refresh Utility
 * Reusable token refresh for Google, Meta, and TikTok ad accounts.
 * Detects expired access tokens via expiresAt, uses refresh token to obtain new access token,
 * and updates AdAccount in DB. Can be triggered by API request or cron job.
 */

import connectDB from './mongodb.js';
import AdAccount from '../models/AdAccount.js';
import { refreshGoogleAdsToken } from './platforms/googleAds.js';
import { refreshMetaAdsToken } from './platforms/metaAds.js';
import { refreshTikTokAdsToken } from './platforms/tiktokAds.js';

/** Buffer in ms before expiry to consider token "expired" (e.g. 5 min) */
const EXPIRY_BUFFER_MS = 5 * 60 * 1000;

/**
 * Check if an ad account's access token is expired or close to expiry
 * @param {Object} adAccount - AdAccount document (with expiresAt)
 * @returns {boolean}
 */
export function isTokenExpired(adAccount) {
  if (!adAccount.expiresAt) {
    // Meta may not set expiresAt; caller can still force refresh
    return false;
  }
  const now = Date.now();
  const expiry = new Date(adAccount.expiresAt).getTime();
  return now >= expiry - EXPIRY_BUFFER_MS;
}

/**
 * Refresh access token for a single ad account by platform
 * Uses refresh token to get new access token and updates DB
 * @param {Object} adAccount - AdAccount document (plain object or Mongoose doc)
 * @returns {Promise<{ refreshed: boolean, accessToken?: string, error?: string }>}
 */
export async function refreshAdAccountToken(adAccount) {
  const platform = (adAccount.platform || '').toLowerCase();

  if (platform === 'google') {
    if (!adAccount.refreshToken) {
      return { refreshed: false, error: 'No refresh token available for Google Ads.' };
    }
    try {
      const token = await refreshGoogleAdsToken(adAccount);
      return { refreshed: true, accessToken: token };
    } catch (err) {
      return { refreshed: false, error: err.message || 'Google Ads token refresh failed.' };
    }
  }

  if (platform === 'meta') {
    try {
      const token = await refreshMetaAdsToken(adAccount);
      return { refreshed: true, accessToken: token };
    } catch (err) {
      return { refreshed: false, error: err.message || 'Meta Ads token refresh failed.' };
    }
  }

  if (platform === 'tiktok') {
    if (!adAccount.refreshToken) {
      return { refreshed: false, error: 'No refresh token available for TikTok Ads.' };
    }
    try {
      const token = await refreshTikTokAdsToken(adAccount);
      return { refreshed: true, accessToken: token };
    } catch (err) {
      return { refreshed: false, error: err.message || 'TikTok Ads token refresh failed.' };
    }
  }

  return { refreshed: false, error: `Unsupported platform: ${platform}` };
}

/**
 * Refresh token for an ad account by ID (loads from DB, then refreshes)
 * Use from API or cron. Ensures AdAccount belongs to user when userId is provided.
 * @param {string} adAccountId - AdAccount._id
 * @param {string} [userId] - Optional: require adAccount.connectedBy === userId
 * @returns {Promise<{ refreshed: boolean, adAccount?: Object, error?: string }>}
 */
export async function refreshAdAccountTokens(adAccountId, userId) {
  await connectDB();

  const adAccount = await AdAccount.findById(adAccountId);
  if (!adAccount) {
    return { refreshed: false, error: 'Ad account not found.' };
  }
  if (!adAccount.isActive) {
    return { refreshed: false, error: 'Ad account is not active.' };
  }
  if (userId && adAccount.connectedBy.toString() !== userId) {
    return { refreshed: false, error: 'Unauthorized. This ad account does not belong to you.' };
  }

  const result = await refreshAdAccountToken(adAccount);
  if (result.refreshed) {
    return { refreshed: true, adAccount: await AdAccount.findById(adAccountId) };
  }
  return { refreshed: false, error: result.error };
}

/**
 * Refresh tokens for all ad accounts that are expired (or all if forceRefresh)
 * Intended for cron: run periodically to refresh expiring tokens
 * @param {Object} [options]
 * @param {boolean} [options.forceRefresh] - If true, refresh all; else only expired
 * @param {string} [options.userId] - If set, only refresh accounts for this user
 * @returns {Promise<{ refreshed: number, failed: number, errors: Array<{ adAccountId: string, error: string }> }>}
 */
export async function refreshExpiredTokens(options = {}) {
  const { forceRefresh = false, userId } = options;
  await connectDB();

  const query = { isActive: true };
  if (userId) {
    query.connectedBy = userId;
  }

  const accounts = await AdAccount.find(query);
  let refreshed = 0;
  const errors = [];

  for (const acc of accounts) {
    const shouldRefresh = forceRefresh || isTokenExpired(acc);
    if (!shouldRefresh) continue;

    const result = await refreshAdAccountToken(acc);
    if (result.refreshed) {
      refreshed++;
    } else {
      errors.push({ adAccountId: acc._id.toString(), error: result.error });
    }
  }

  return {
    refreshed,
    failed: errors.length,
    errors,
  };
}
