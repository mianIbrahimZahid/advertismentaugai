import { NextResponse } from 'next/server';
import connectDB from '@/lib/mongodb';
import AdAccount from '@/models/AdAccount';
import { verifyToken } from '@/lib/jwt';
import { decrypt } from '@/lib/encryption';
import metaAdapter from '@/lib/platforms/adapters/metaAdapter';

const META_API_VERSION = process.env.META_ADS_API_VERSION || 'v24.0';

/** Shared auth + Meta ad account (no campaign DB – token from AdAccount only). */
async function getMetaContext(params, request) {
  const { id } = await params;
  const token = request.cookies.get('userToken')?.value;
  if (!token) return { error: NextResponse.json({ error: 'Unauthorized' }, { status: 401 }) };
  const decoded = await verifyToken(token);
  if (!decoded || decoded.type !== 'user') return { error: NextResponse.json({ error: 'Invalid token' }, { status: 401 }) };
  await connectDB();
  const adAccount = await AdAccount.findById(id);
  if (!adAccount || adAccount.platform !== 'meta') {
    return { error: NextResponse.json({ error: 'Meta ad account not found' }, { status: 404 }) };
  }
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
  return { adAccount, accessToken };
}

/**
 * GET /api/ad-accounts/[id]/campaigns
 * List campaigns from Meta API only (no database). Uses Meta Graph API.
 */
export async function GET(request, { params }) {
  try {
    const { id } = await params;
    const ctx = await getMetaContext(params, request);
    if (ctx.error) return ctx.error;
    const { adAccount, accessToken } = ctx;

    let accountId = adAccount.accountId || '';
    if (accountId.startsWith('act_')) accountId = accountId.replace('act_', '');
    if (!accountId || !/^\d+$/.test(accountId)) {
      return NextResponse.json(
        { error: 'Invalid Meta ad account ID. Reconnect your Meta account.' },
        { status: 400 }
      );
    }

    const { searchParams } = new URL(request.url);
    const singleCampaignId = searchParams.get('campaign_id') || searchParams.get('campaignId') || '';

    if (singleCampaignId) {
      const fields = 'id,name,status,objective,daily_budget,lifetime_budget,created_time,effective_status';
      const singleUrl = new URL(`https://graph.facebook.com/${META_API_VERSION}/${singleCampaignId}`);
      singleUrl.searchParams.set('access_token', accessToken);
      singleUrl.searchParams.set('fields', fields);
      const singleRes = await fetch(singleUrl.toString());
      const singleData = await singleRes.json();
      if (singleData.error) {
        return NextResponse.json(
          { error: singleData.error.message || 'Failed to fetch campaign from Meta' },
          { status: singleData.error.code === 100 ? 404 : 400 }
        );
      }
      return NextResponse.json({ campaign: singleData, adAccountId: id });
    }

    const limit = Math.min(parseInt(searchParams.get('limit') || '50', 10), 500);
    const after = searchParams.get('after') || '';

    const fields = 'id,name,status,objective,daily_budget,lifetime_budget,created_time,effective_status';
    const url = new URL(`https://graph.facebook.com/${META_API_VERSION}/act_${accountId}/campaigns`);
    url.searchParams.set('access_token', accessToken);
    url.searchParams.set('fields', fields);
    url.searchParams.set('limit', String(limit));
    if (after) url.searchParams.set('after', after);

    const res = await fetch(url.toString());
    const data = await res.json();

    if (data.error) {
      console.error('Meta campaigns GET error:', data.error);
      return NextResponse.json(
        { error: data.error.message || 'Failed to fetch campaigns from Meta' },
        { status: 400 }
      );
    }

    return NextResponse.json({
      campaigns: data.data || [],
      paging: data.paging || {},
      adAccountId: id,
    });
  } catch (error) {
    console.error('Get Meta campaigns error:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}

/**
 * POST /api/ad-accounts/[id]/campaigns
 * Create a catalog single-product campaign on Meta API only (no database). Creates product set, campaign, ad set, creative, ad on Meta.
 */
export async function POST(request, { params }) {
  try {
    const ctx = await getMetaContext(params, request);
    if (ctx.error) return ctx.error;
    const { adAccount } = ctx;

    const body = await request.json();
    const {
      name,
      metaCatalogId,
      metaProductRetailerId,
      metaProductId,
      catalogLandingUrl,
      budget,
      targetAudience,
      startDate,
      endDate,
    } = body;

    if (!name || !metaCatalogId || !metaProductRetailerId) {
      return NextResponse.json(
        { error: 'Missing required fields: name, metaCatalogId, metaProductRetailerId' },
        { status: 400 }
      );
    }

    const formattedData = {
      campaignName: name,
      objective: 'PRODUCT_CATALOG_SALES',
      dailyBudget: Number(budget?.daily) || 10,
      targeting: {
        ageMin: targetAudience?.ageMin ?? 18,
        ageMax: targetAudience?.ageMax ?? 65,
        genders: targetAudience?.genders || [1, 2],
        locations: targetAudience?.locations?.length ? targetAudience.locations : ['US'],
      },
      metaCatalogId: String(metaCatalogId).trim(),
      metaProductRetailerId: String(metaProductRetailerId).trim(),
      metaProductId: metaProductId ? String(metaProductId).trim() : undefined,
      catalogLandingUrl: catalogLandingUrl ? String(catalogLandingUrl).trim() : undefined,
    };

    const result = await metaAdapter.createCampaign(formattedData, adAccount);

    return NextResponse.json({
      success: true,
      message: 'Campaign created on Meta',
      campaignId: result.campaignId,
      adSetId: result.adSetId,
      adId: result.adId,
    }, { status: 201 });
  } catch (error) {
    console.error('Create Meta campaign error:', error);
    return NextResponse.json(
      { error: error.message || 'Failed to create campaign on Meta' },
      { status: 500 }
    );
  }
}
