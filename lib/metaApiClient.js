/**
 * Reusable Meta (Facebook) Graph API client.
 * Attaches access token, handles retries and rate limits, returns structured JSON.
 */

const DEFAULT_API_VERSION = process.env.META_ADS_API_VERSION || process.env.META_API_VERSION || 'v24.0';
const MAX_RETRIES = 3;
const RETRY_DELAY_MS = 1000;
const RATE_LIMIT_RETRY_AFTER_MS = 60000;

/**
 * Sleep for ms milliseconds.
 * @param {number} ms
 * @returns {Promise<void>}
 */
function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Meta API client.
 * @param {Object} options
 * @param {string} options.accessToken - Meta access token (required).
 * @param {string} [options.apiVersion] - e.g. v24.0 (default from META_ADS_API_VERSION or META_API_VERSION).
 */
export function createMetaApiClient({ accessToken, apiVersion = DEFAULT_API_VERSION }) {
  if (!accessToken || typeof accessToken !== 'string') {
    throw new Error('Meta API client requires accessToken');
  }

  const baseUrl = `https://graph.facebook.com/${apiVersion}`;

  /**
   * GET request to Meta Graph API with retries and rate-limit handling.
   * @param {string} path - Path without base URL (e.g. "act_123/insights" or "123/insights").
   * @param {Record<string, string>} [params] - Query params (access_token is added automatically).
   * @returns {Promise<{ data?: any; error?: { message: string; code?: number; error_subcode?: number }; paging?: any }>}
   */
  async function get(path, params = {}) {
    const url = new URL(`${baseUrl}/${path.replace(/^\//, '')}`);
    const searchParams = { ...params, access_token: accessToken };
    Object.entries(searchParams).forEach(([k, v]) => {
      if (v !== undefined && v !== null) url.searchParams.set(k, String(v));
    });

    let lastError;
    for (let attempt = 1; attempt <= MAX_RETRIES; attempt++) {
      try {
        const res = await fetch(url.toString(), { method: 'GET' });
        const json = await res.json();

        // Rate limit (code 4 or 17, or HTTP 429)
        if (res.status === 429 || (json.error && [4, 17].includes(Number(json.error?.code)))) {
          const retryAfter = Number(res.headers.get('retry-after')) || RATE_LIMIT_RETRY_AFTER_MS / 1000;
          if (attempt < MAX_RETRIES) {
            await sleep(retryAfter * 1000);
            continue;
          }
          return {
            error: {
              message: json.error?.message || 'Rate limit exceeded',
              code: json.error?.code,
            },
          };
        }

        if (!res.ok && res.status >= 500 && attempt < MAX_RETRIES) {
          lastError = json;
          await sleep(RETRY_DELAY_MS * attempt);
          continue;
        }

        return json;
      } catch (err) {
        lastError = err;
        if (attempt < MAX_RETRIES) await sleep(RETRY_DELAY_MS * attempt);
      }
    }

    return {
      error: {
        message: lastError?.message || 'Request failed',
        code: lastError?.code,
      },
    };
  }

  return { get, baseUrl, apiVersion };
}

export default createMetaApiClient;
