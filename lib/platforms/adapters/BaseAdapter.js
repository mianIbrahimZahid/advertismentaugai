/**
 * Base Adapter Class
 * All platform adapters must extend this class
 */
export class BaseAdapter {
  constructor(platformName) {
    this.platformName = platformName;
  }

  /**
   * Validate if the advertisement asset is compatible with this platform
   * @param {Object} advertisement - The advertisement object
   * @returns {Object} { valid: boolean, reason?: string }
   */
  validateAsset(advertisement) {
    throw new Error('validateAsset must be implemented by subclass');
  }

  /**
   * Convert base advertisement data to platform-specific format
   * @param {Object} campaignData - Campaign data including advertisement
   * @returns {Object} Platform-specific campaign data
   */
  convertToPlatformFormat(campaignData) {
    throw new Error('convertToPlatformFormat must be implemented by subclass');
  }

  /**
   * Create campaign on the platform
   * @param {Object} platformData - Platform-specific campaign data
   * @param {String} adAccountId - Ad account ID
   * @returns {Promise<Object>} { campaignId, adGroupId, adId }
   */
  async createCampaign(platformData, adAccountId) {
    throw new Error('createCampaign must be implemented by subclass');
  }

  /**
   * Get analytics for a campaign
   * @param {String} campaignId - Platform campaign ID
   * @param {Object} dateRange - { start, end }
   * @param {String} adAccountId - Ad account ID
   * @returns {Promise<Object>} Analytics metrics
   */
  async getAnalytics(campaignId, dateRange, adAccountId) {
    throw new Error('getAnalytics must be implemented by subclass');
  }

  /**
   * Get required creative types for this platform
   * @returns {Array<String>} Array of required creative types (e.g., ['video'], ['image'])
   */
  getRequiredCreatives() {
    throw new Error('getRequiredCreatives must be implemented by subclass');
  }
}

