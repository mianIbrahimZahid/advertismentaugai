import { NextResponse } from 'next/server';
import connectDB from '@/lib/mongodb';
import AdAccount from '@/models/AdAccount';
import { verifyToken } from '@/lib/jwt';
import { decrypt } from '@/lib/encryption';
import { getAccountInsights } from '@/services/metaInsightsService';

const META_API_VERSION = process.env.META_ADS_API_VERSION || process.env.META_API_VERSION || 'v24.0';

async function getMetaTokenForAccount(metaAccountId, request) {
  const token = request.cookies.get('userToken')?.value;
  if (!token) return { error: NextResponse.json({ error: 'Unauthorized' }, { status: 401 }) };
  const decoded = await verifyToken(token);
  if (!decoded || decoded.type !== 'user') {
    return { error: NextResponse.json({ error: 'Invalid token' }, { status: 401 }) };
  }
  await connectDB();
  const rawId = String(metaAccountId).replace(/^act_/, '');
  const adAccount = await AdAccount.findOne({
    accountId: { $in: [rawId, 'act_' + rawId] },
    platform: 'meta',
    connectedBy: decoded.userId,
  });
  if (!adAccount) {
    return { error: NextResponse.json({ error: 'Meta ad account not found or access denied' }, { status: 404 }) };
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

export async function GET(request, { params }) {
  try {
    const { accountId } = await params;
    if (!accountId) {
      return NextResponse.json({ error: 'Account ID is required' }, { status: 400 });
    }
    const ctx = await getMetaTokenForAccount(accountId, request);
    if (ctx.error) return ctx.error;
    const { accessToken } = ctx;
    const { searchParams } = new URL(request.url);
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
    const accountIdAct = accountId.startsWith('act_') ? accountId : 'act_' + accountId;
    const result = await getAccountInsights({
      accessToken,
      apiVersion: META_API_VERSION,
      type: 'account',
      id: accountIdAct,
      datePreset,
      timeRange,
      useCache,
      timeIncrement: 1,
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
      timeSeries,
    });
  } catch (err) {
    console.error('[Meta Insights Account]', err);
    const message = err.message || 'Failed to fetch account insights';
    const status = err.code === 100 ? 404 : 400;
    return NextResponse.json({ error: message }, { status });
  }
}
