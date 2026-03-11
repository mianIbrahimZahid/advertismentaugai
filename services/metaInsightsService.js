/**
 * Meta Ads Insights service.
 * Fetches insights from Meta Graph API, normalizes and optionally caches results.
 */

import createMetaApiClient from '@/lib/metaApiClient';

const INSIGHTS_FIELDS = [
  'campaign_name',
  'impressions',
  'reach',
  'clicks',
  'ctr',
  'cpc',
  'spend',
  'actions',
  'cost_per_action_type',
].join(',');

const CACHE_TTL_MS = 5 * 60 * 1000; // 5 minutes
const cache = new Map();

function cacheKey(prefix, id, datePreset, timeRange) {
  const tr = timeRange ? `${timeRange.since}-${timeRange.until}` : '';
  return `${prefix}:${id}:${datePreset || ''}:${tr}`;
}

function getCached(key) {
  const entry = cache.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    cache.delete(key);
    return null;
  }
  return entry.data;
}

function setCache(key, data) {
  cache.set(key, { data, expiresAt: Date.now() + CACHE_TTL_MS });
}

/**
 * Normalize Meta insights response to a consistent shape.
 * @param {Object|Object[]} rawData - Meta API response (data array or single object)
 * @returns {{ summary: Object, timeSeries: Object[] }}
 */
function normalizeInsights(rawData) {
  const list = Array.isArray(rawData) ? rawData : rawData ? [rawData] : [];
  const summary = {
    campaign_name: null,
    impressions: 0,
    reach: 0,
    clicks: 0,
    ctr: 0,
    cpc: 0,
    spend: 0,
    actions: [],
    cost_per_action_type: [],
  };

  const timeSeries = [];

  for (const row of list) {
    const impressions = parseInt(row.impressions || 0, 10);
    const reach = parseInt(row.reach || 0, 10);
    const clicks = parseInt(row.clicks || 0, 10);
    const spend = parseFloat(row.spend || 0, 10);
    const ctr = parseFloat(row.ctr || 0, 10);
    const cpc = row.cpc != null ? parseFloat(row.cpc, 10) : (clicks > 0 ? spend / clicks : 0);

    summary.impressions += impressions;
    summary.reach += reach;
    summary.clicks += clicks;
    summary.spend += spend;
    if (row.campaign_name) summary.campaign_name = row.campaign_name;
    if (row.actions) summary.actions = row.actions;
    if (row.cost_per_action_type) summary.cost_per_action_type = row.cost_per_action_type;

    timeSeries.push({
      date_start: row.date_start,
      date_stop: row.date_stop,
      impressions,
      reach,
      clicks,
      ctr,
      cpc,
      spend,
      actions: row.actions || [],
    });
  }

  // Aggregate CTR/CPC for summary if we have totals
  if (summary.impressions > 0 && summary.clicks > 0) {
    summary.ctr = (summary.clicks / summary.impressions) * 100;
  } else if (list.length > 0 && list[list.length - 1].ctr != null) {
    summary.ctr = parseFloat(list[list.length - 1].ctr, 10);
  }
  if (summary.clicks > 0 && summary.spend > 0) {
    summary.cpc = summary.spend / summary.clicks;
  } else if (list.length > 0 && list[list.length - 1].cpc != null) {
    summary.cpc = parseFloat(list[list.length - 1].cpc, 10);
  }

  return { summary, timeSeries };
}

/**
 * Fetch insights for a given Meta object (campaign, ad set, ad, or account).
 * @param {Object} options
 * @param {string} options.accessToken - Meta access token
 * @param {string} [options.apiVersion] - Graph API version
 * @param {'campaign'|'adset'|'ad'|'account'} options.type - Type of object
 * @param {string} options.id - Meta object ID (e.g. campaign id, or act_123 for account)
 * @param {string} [options.datePreset] - e.g. last_7_days, last_30d
 * @param {Object} [options.timeRange] - { since: 'YYYY-MM-DD', until: 'YYYY-MM-DD' }
 * @param {boolean} [options.useCache] - Use in-memory cache (default true)
 * @returns {Promise<{ summary: Object, timeSeries: Object[] }>}
 */
export async function getInsights({
  accessToken,
  apiVersion,
  type,
  id,
  datePreset = 'last_7_days',
  timeRange,
  useCache = true,
}) {
  const client = createMetaApiClient({ accessToken, apiVersion });

  let path;
  switch (type) {
    case 'campaign':
      path = `${id}/insights`;
      break;
    case 'adset':
      path = `${id}/insights`;
      break;
    case 'ad':
      path = `${id}/insights`;
      break;
    case 'account':
      const accountId = id.startsWith('act_') ? id : `act_${id}`;
      path = `${accountId}/insights`;
      break;
    default:
      throw new Error(`Invalid insights type: ${type}`);
  }

  const params = {
    fields: INSIGHTS_FIELDS,
    date_preset: datePreset,
  };
  if (timeRange?.since && timeRange?.until) {
    params.time_range = JSON.stringify({ since: timeRange.since, until: timeRange.until });
    delete params.date_preset;
  }

  const key = useCache ? cacheKey(type, id, datePreset, timeRange) : null;
  if (key) {
    const cached = getCached(key);
    if (cached) return cached;
  }

  const response = await client.get(path, params);

  if (response.error) {
    const err = new Error(response.error.message || 'Meta Insights API error');
    err.code = response.error.code;
    throw err;
  }

  const data = response.data ?? response;
  const result = normalizeInsights(Array.isArray(data) ? data : [data]);

  if (key) setCache(key, result);
  return result;
}

/**
 * Fetch account-level insights with optional time_breakdown for charts.
 * @param {Object} options - Same as getInsights; type is 'account'
 * @param {boolean} [options.timeIncrement=1] - 1 = daily breakdown for time series
 */
export async function getAccountInsights(options) {
  const { timeIncrement = 1, ...rest } = options;
  const client = createMetaApiClient({
    accessToken: rest.accessToken,
    apiVersion: rest.apiVersion,
  });

  const accountId = rest.id.startsWith('act_') ? rest.id : `act_${rest.id}`;
  const params = {
    fields: INSIGHTS_FIELDS,
    date_preset: rest.datePreset || 'last_7_days',
    time_increment: String(timeIncrement),
  };
  if (rest.timeRange?.since && rest.timeRange?.until) {
    params.time_range = JSON.stringify({
      since: rest.timeRange.since,
      until: rest.timeRange.until,
    });
    delete params.date_preset;
  }

  const key = rest.useCache !== false
    ? cacheKey('account', accountId, params.date_preset, rest.timeRange) + `:${timeIncrement}`
    : null;
  if (key) {
    const cached = getCached(key);
    if (cached) return cached;
  }

  const response = await client.get(`${accountId}/insights`, params);

  if (response.error) {
    const err = new Error(response.error.message || 'Meta Insights API error');
    err.code = response.error.code;
    throw err;
  }

  const data = response.data ?? response;
  const result = normalizeInsights(Array.isArray(data) ? data : [data]);

  if (key) setCache(key, result);
  return result;
}

export default { getInsights, getAccountInsights, normalizeInsights };
