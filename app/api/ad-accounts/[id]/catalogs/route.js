import { NextResponse } from 'next/server';
import connectDB from '@/lib/mongodb';
import AdAccount from '@/models/AdAccount';
import { verifyToken } from '@/lib/jwt';
import { decrypt } from '@/lib/encryption';

const META_API_VERSION = process.env.META_ADS_API_VERSION || 'v24.0';

/** Shared auth + ad account + decrypted token for Meta catalog routes */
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
 * GET /api/ad-accounts/[id]/catalogs
 * Fetch Meta product catalogs and businesses for this ad account (for listing + creating catalogs).
 */
export async function GET(request, { params }) {
  try {
    const ctx = await getMetaContext(params, request);
    if (ctx.error) return ctx.error;
    const { adAccount, accessToken } = ctx;

    const tokenParam = `access_token=${encodeURIComponent(accessToken)}`;

    // Fetch user-accessible catalogs
    const catalogsUrl = `https://graph.facebook.com/${META_API_VERSION}/me/product_catalogs?${tokenParam}&fields=id,name`;
    const catalogsRes = await fetch(catalogsUrl);
    const catalogsData = await catalogsRes.json();

    if (catalogsData.error) {
      console.error('Meta product_catalogs error:', catalogsData.error);
      return NextResponse.json(
        { error: catalogsData.error.message || 'Failed to fetch catalogs from Meta' },
        { status: 400 }
      );
    }

    const catalogs = (catalogsData.data || []).map((c) => ({ id: c.id, name: c.name || c.id }));

    // Fetch businesses (needed to create catalogs: POST /{business_id}/owned_product_catalogs)
    let businesses = [];
    const businessesUrl = `https://graph.facebook.com/${META_API_VERSION}/me/businesses?${tokenParam}&fields=id,name`;
    const businessesRes = await fetch(businessesUrl);
    const businessesData = await businessesRes.json();
    if (!businessesData.error && Array.isArray(businessesData.data)) {
      businesses = businessesData.data.map((b) => ({ id: b.id, name: b.name || b.id }));
    }

    return NextResponse.json({
      catalogs,
      businesses,
      selectedCatalogId: adAccount.metaCatalogId || null,
    });
  } catch (error) {
    console.error('Catalogs fetch error:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}

/**
 * POST /api/ad-accounts/[id]/catalogs
 * Create a new Meta product catalog under a Business.
 * Body: { name: string, vertical?: string, business_id: string }
 * Requires business_management permission. Creates via POST /{business_id}/owned_product_catalogs.
 */
export async function POST(request, { params }) {
  try {
    const ctx = await getMetaContext(params, request);
    if (ctx.error) return ctx.error;
    const { adAccount, accessToken } = ctx;

    const body = await request.json();
    const name = typeof body.name === 'string' ? body.name.trim() : '';
    const businessId = typeof body.business_id === 'string' ? body.business_id.trim() : (body.businessId || '').trim();
    const vertical = typeof body.vertical === 'string' ? body.vertical.trim() : 'commerce';

    if (!name) {
      return NextResponse.json({ error: 'Catalog name is required' }, { status: 400 });
    }
    if (!businessId) {
      return NextResponse.json({ error: 'Business ID is required to create a catalog' }, { status: 400 });
    }

    const url = `https://graph.facebook.com/${META_API_VERSION}/${businessId}/owned_product_catalogs`;
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name,
        vertical: vertical || 'commerce',
        access_token: accessToken,
      }),
    });
    const data = await res.json();

    if (data.error) {
      console.error('Meta owned_product_catalogs create error:', data.error);
      return NextResponse.json(
        { error: data.error.message || 'Failed to create catalog on Meta' },
        { status: 400 }
      );
    }

    const catalogId = data.id;
    if (!catalogId) {
      return NextResponse.json({ error: 'Meta did not return a catalog ID' }, { status: 500 });
    }

    // Optionally assign new catalog to this ad account
    adAccount.metaCatalogId = catalogId;
    await adAccount.save();

    return NextResponse.json({
      success: true,
      catalog: { id: catalogId, name },
      catalog_id: catalogId,
      message: 'Catalog created and assigned to this ad account',
    });
  } catch (error) {
    console.error('Create catalog error:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}
