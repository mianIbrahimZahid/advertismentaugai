import { NextResponse } from 'next/server';
import connectDB from '@/lib/mongodb';
import AdAccount from '@/models/AdAccount';
import { verifyToken } from '@/lib/jwt';
import { decrypt } from '@/lib/encryption';
import { getInsights } from '@/services/metaInsightsService';

const META_API_VERSION = process.env.META_ADS_API_VERSION || process.env.META_API_VERSION || 'v24.0';

async function getMetaContext(adAccountId, request) {
  const token = request.cookies.get('userToken')?.value;
  if (!token) return { error: NextResponse.json({ error: 'Unauthorized' }, { status: 401 }) };
  const decoded = await verifyToken(token);
  if (!decoded || decoded.type !== 'user') {
    return { error: NextResponse.json({ error: 'Invalid token' }, { status: 401 }) };
  }
  await connectDB();
  const adAccount = await AdAccount.findById(adAccountId);
  if (!adAccount || adAccount.platform !== 'meta') {
    return { error: NextResponse.json({ error: 'Meta ad account not found' }, { status: 404 }) };
  if (adAccount.connectedBy.toString() !== decoded.userId) {
    return { error: NextResponse.json({ error: 'Access denied' }, { status: 403 }) };
  }
  let accessToken;
  try {
    accessToken = decrypt(adAccount.accessToken);
  } catch (e) {
    return {
      error: NextResponse.json(
        { error: 'Failed to use stored token. Please reconnect your Meta account.' },
        { status: 400 }
      ),
    };
  }
  return { accessToken };
}

/**
 * GET /api/meta/insights/ad/:adId?adAccountId=<mongoId>
 */
export async function GET(request, { params }) {
  try {
    const { adId } = await params;
    const { searchParams } = new URL(request.url);
    const adAccountId = searchParams.get('adAccountId');

    if (!adId) return NextResponse.json({ error: 'Ad ID is required' }, { status: 400 });
    if (!adAccountId) {
      return NextResponse.json(
        { error: 'Query parameter adAccountId is required (MongoDB ad account id)' },
        { status: 400 }
      );
    }

    const ctx = await getMetaContext(adAccountId, request);
    if (ctx.error) return ctx.error;
    const { accessToken } = ctx;

    const datePreset = searchParams.get('date_preset') || 'last_7_days';
    const timeRangeParam = searchParams.get('time_range');
    const useCache = searchParams.get('cache') !== 'false';
    let timeRange;
    if (timeRangeParam) {
      try {
        timeRange = JSON.parse(timeRangeParam);
      } catch {
        return NextResponse.json({ error: 'Invalid time_range JSON' }, { status: 400 });
      }
    }

    const result = await getInsights({
      accessToken,
      apiVersion: META_API_VERSION,
      type: 'ad',
      id: adId,
      datePreset,
      timeRange,
      useCache,
    });

    const { summary, timeSeries } = result;
    return NextResponse.json({
      impressions: summary.impressions,
      reach: summary.reach,
      clicks: summary.clicks,
      ctr: summary.ctr,
      cpc: summary.cpc,
      spend: summary.spend,
      actions: summary.actions,
      cost_per_action_type: summary.cost_per_action_type,
      campaign_name: summary.campaign_name,
      timeSeries,
    });
  } catch (err) {
    console.error('[Meta Insights Ad]', err);
    const message = err.message || 'Failed to fetch ad insights';
    const status = err.code === 100 ? 404 : 400;
    return NextResponse.json({ error: message }, { status });
  }
}
