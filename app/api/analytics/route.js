import { NextResponse } from 'next/server';
import connectDB from '@/lib/mongodb';
import Analytics from '@/models/Analytics';
import Campaign from '@/models/Campaign';
import { verifyToken } from '@/lib/jwt';
import { getAdapter } from '@/lib/platforms/adapters/index.js';

// Fetch and store analytics for campaigns belonging to the authenticated user
export async function POST(request) {
  try {
    const token = request.cookies.get('userToken')?.value;

    if (!token) {
      return NextResponse.json(
        { error: 'Unauthorized. Please login first.' },
        { status: 401 }
      );
    }

    const decoded = await verifyToken(token);
    if (!decoded || decoded.type !== 'user') {
      return NextResponse.json(
        { error: 'Invalid token' },
        { status: 401 }
      );
    }

    const userId = decoded.userId;

    await connectDB();

    const { campaignId, dateRange } = await request.json();

    if (!campaignId) {
      return NextResponse.json(
        { error: 'Campaign ID is required' },
        { status: 400 }
      );
    }

    const campaign = await Campaign.findById(campaignId)
      .populate('adAccounts.adAccount', 'accountName platform')
      .populate('adAccount', 'accountName platform') // Legacy
      .populate('platformCampaigns.adAccount', 'accountName platform');

    if (!campaign) {
      return NextResponse.json(
        { error: 'Campaign not found' },
        { status: 404 }
      );
    }

    // Verify campaign belongs to user
    if (campaign.createdBy.toString() !== userId) {
      return NextResponse.json(
        { error: 'Unauthorized. This campaign does not belong to you.' },
        { status: 403 }
      );
    }

    // Check if campaign has been published (has platform campaigns)
    const hasPublishedPlatforms = campaign.platformCampaigns && campaign.platformCampaigns.length > 0;
    const hasLegacyPlatformId = campaign.platformCampaignId;

    if (!hasPublishedPlatforms && !hasLegacyPlatformId) {
      return NextResponse.json(
        { error: 'Campaign not published yet' },
        { status: 400 }
      );
    }

    const startDate = dateRange?.start || new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
    const endDate = dateRange?.end || new Date();

    // Fetch analytics for all published platforms
    const analyticsResults = [];

    if (hasPublishedPlatforms) {
      // Multi-platform campaign
      for (const platformCampaign of campaign.platformCampaigns) {
        if (platformCampaign.status !== 'success' || !platformCampaign.platformCampaignId) {
          continue; // Skip failed or skipped platforms
        }

        try {
          const adapter = getAdapter(platformCampaign.platform);
          const metrics = await adapter.getAnalytics(
            platformCampaign.platformCampaignId,
            { start: startDate, end: endDate },
            platformCampaign.adAccount?._id || campaign.adAccount?._id
          );

          // Store analytics in database
          const analytics = new Analytics({
            campaign: campaignId,
            date: new Date(),
            platform: platformCampaign.platform,
            metrics,
            rawData: metrics,
          });

          await analytics.save();
          analyticsResults.push(analytics);
        } catch (error) {
          console.error(`Failed to fetch analytics for ${platformCampaign.platform}:`, error);
          // Continue with other platforms
        }
      }
    } else if (hasLegacyPlatformId) {
      // Legacy single-platform campaign
      try {
        const adapter = getAdapter(campaign.platform);
        const metrics = await adapter.getAnalytics(
          campaign.platformCampaignId,
          { start: startDate, end: endDate },
          campaign.adAccount?._id
        );

        const analytics = new Analytics({
          campaign: campaignId,
          date: new Date(),
          platform: campaign.platform,
          metrics,
          rawData: metrics,
        });

        await analytics.save();
        analyticsResults.push(analytics);
      } catch (error) {
        console.error(`Failed to fetch analytics for ${campaign.platform}:`, error);
      }
    }

    return NextResponse.json({ analytics: analyticsResults });
  } catch (error) {
    console.error('Fetch analytics error:', error);
    return NextResponse.json(
      { error: error.message || 'Failed to fetch analytics' },
      { status: 500 }
    );
  }
}

// Get analytics for campaigns belonging to the authenticated user
export async function GET(request) {
  try {
    const token = request.cookies.get('userToken')?.value;

    if (!token) {
      return NextResponse.json(
        { error: 'Unauthorized. Please login first.' },
        { status: 401 }
      );
    }

    const decoded = await verifyToken(token);
    if (!decoded || decoded.type !== 'user') {
      return NextResponse.json(
        { error: 'Invalid token' },
        { status: 401 }
      );
    }

    const userId = decoded.userId;

    await connectDB();

    const { searchParams } = new URL(request.url);
    const campaignId = searchParams.get('campaignId');
    const startDate = searchParams.get('startDate');
    const endDate = searchParams.get('endDate');

    // First, get all campaigns for this user
    const userCampaigns = await Campaign.find({ createdBy: userId }).select('_id');
    const userCampaignIds = userCampaigns.map(c => c._id);

    const query = { campaign: { $in: userCampaignIds } };
    if (campaignId) {
      // Verify campaign belongs to user
      if (!userCampaignIds.some(id => id.toString() === campaignId)) {
        return NextResponse.json(
          { error: 'Campaign not found or access denied' },
          { status: 404 }
        );
      }
      query.campaign = campaignId;
    }

    if (startDate || endDate) {
      query.date = {};
      if (startDate) query.date.$gte = new Date(startDate);
      if (endDate) query.date.$lte = new Date(endDate);
    }

    const analytics = await Analytics.find(query)
      .populate('campaign', 'name platforms platform')
      .sort({ date: -1 });

    // Aggregate metrics across all platforms
    const aggregated = analytics.reduce(
      (acc, curr) => {
        acc.impressions += curr.metrics.impressions || 0;
        acc.clicks += curr.metrics.clicks || 0;
        acc.spend += curr.metrics.spend || 0;
        acc.conversions += curr.metrics.conversions || 0;
        return acc;
      },
      { impressions: 0, clicks: 0, spend: 0, conversions: 0 }
    );

    // Calculate derived metrics
    if (aggregated.clicks > 0 && aggregated.impressions > 0) {
      aggregated.ctr = (aggregated.clicks / aggregated.impressions) * 100;
    } else {
      aggregated.ctr = 0;
    }

    if (aggregated.clicks > 0 && aggregated.spend > 0) {
      aggregated.cpc = aggregated.spend / aggregated.clicks;
    } else {
      aggregated.cpc = 0;
    }

    if (aggregated.impressions > 0 && aggregated.spend > 0) {
      aggregated.cpm = (aggregated.spend / aggregated.impressions) * 1000;
    } else {
      aggregated.cpm = 0;
    }

    // Group by platform for breakdown
    const platformBreakdown = {};
    analytics.forEach((item) => {
      const platform = item.platform;
      if (!platformBreakdown[platform]) {
        platformBreakdown[platform] = {
          impressions: 0,
          clicks: 0,
          spend: 0,
          conversions: 0,
          ctr: 0,
          cpc: 0,
          cpm: 0,
        };
      }

      platformBreakdown[platform].impressions += item.metrics.impressions || 0;
      platformBreakdown[platform].clicks += item.metrics.clicks || 0;
      platformBreakdown[platform].spend += item.metrics.spend || 0;
      platformBreakdown[platform].conversions += item.metrics.conversions || 0;
    });

    // Calculate platform-specific metrics
    Object.keys(platformBreakdown).forEach((platform) => {
      const platformData = platformBreakdown[platform];
      if (platformData.clicks > 0 && platformData.impressions > 0) {
        platformData.ctr = (platformData.clicks / platformData.impressions) * 100;
      }
      if (platformData.clicks > 0 && platformData.spend > 0) {
        platformData.cpc = platformData.spend / platformData.clicks;
      }
      if (platformData.impressions > 0 && platformData.spend > 0) {
        platformData.cpm = (platformData.spend / platformData.impressions) * 1000;
      }
    });

    return NextResponse.json({
      analytics,
      aggregated,
      platformBreakdown,
    });
  } catch (error) {
    console.error('Get analytics error:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}

