import { NextResponse } from 'next/server';
import mongoose from 'mongoose';
import connectDB from '@/lib/mongodb';
import Campaign from '@/models/Campaign';
import { verifyToken } from '@/lib/jwt';
import {
  executeMultiPlatformCampaign,
  updateCampaignWithResults,
  runPublishJob,
} from '@/lib/platforms/campaignExecutor.js';

/**
 * Publish campaign to multiple platforms.
 * Sync (default): execute and return full result.
 * Async: pass ?async=true or body { async: true } to get jobId immediately; worker runs in background.
 */
export async function POST(request, { params }) {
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
    const campaignId = params.id;

    await connectDB();

    const campaign = await Campaign.findById(campaignId)
      .populate('advertisement', 'title description images videos destinationUrl')
      .populate('adAccounts.adAccount', 'accountName platform')
      .populate('adAccount', 'accountName platform'); // Legacy

    if (!campaign) {
      return NextResponse.json(
        { error: 'Campaign not found' },
        { status: 404 }
      );
    }

    if (campaign.createdBy.toString() !== userId) {
      return NextResponse.json(
        { error: 'Unauthorized. This campaign does not belong to you.' },
        { status: 403 }
      );
    }

    if (campaign.status !== 'draft') {
      return NextResponse.json(
        { error: 'Campaign is not in draft status' },
        { status: 400 }
      );
    }

    const platforms =
      campaign.platforms?.length > 0
        ? campaign.platforms
        : campaign.platform
          ? [campaign.platform]
          : [];

    if (platforms.length === 0) {
      return NextResponse.json(
        { error: 'No platforms selected for this campaign' },
        { status: 400 }
      );
    }

    // Check for async mode (query or body)
    let asyncMode = false;
    try {
      const url = new URL(request.url);
      asyncMode = url.searchParams.get('async') === 'true';
    } catch (_) {}
    if (!asyncMode && request.headers.get('content-type')?.includes('application/json')) {
      try {
        const body = await request.clone().json();
        asyncMode = body?.async === true;
      } catch (_) {}
    }

    if (asyncMode) {
      // Create job record and return immediately
      const jobId = new mongoose.Types.ObjectId();
      campaign.publishJob = {
        id: jobId,
        status: 'pending',
        startedAt: null,
        completedAt: null,
        executionResult: null,
        errorMessage: null,
      };
      await campaign.save();

      // Run worker in background (do not await)
      setImmediate(() => {
        runPublishJob(campaignId).catch((err) =>
          console.error('[Publish] Background job error:', err)
        );
      });

      return NextResponse.json(
        {
          success: true,
          async: true,
          jobId: jobId.toString(),
          status: 'pending',
          message: 'Publish job started. Poll campaign or publishJob for status.',
        },
        { status: 202 }
      );
    }

    // Sync flow (backward compatible)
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

    const executionResults = await executeMultiPlatformCampaign(
      campaign,
      platforms,
      campaignData
    );
    const updatedCampaign = await updateCampaignWithResults(
      campaign,
      executionResults
    );

    const response = {
      success: true,
      campaign: updatedCampaign,
      execution: {
        total: executionResults.total,
        success: executionResults.success.length,
        failed: executionResults.failed.length,
        skipped: executionResults.skipped.length,
        results: {
          success: executionResults.success.map((r) => ({
            platform: r.platform,
            status: r.status,
            platformIds: r.platformIds,
          })),
          failed: executionResults.failed.map((r) => ({
            platform: r.platform,
            status: r.status,
            error: r.error,
          })),
          skipped: executionResults.skipped.map((r) => ({
            platform: r.platform,
            status: r.status,
            reason: r.error,
          })),
        },
      },
    };

    return NextResponse.json(response, { status: 200 });
  } catch (error) {
    console.error('Publish campaign error:', error);
    return NextResponse.json(
      { error: error.message || 'Failed to publish campaign' },
      { status: 500 }
    );
  }
}

