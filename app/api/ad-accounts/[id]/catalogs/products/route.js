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
 * GET /api/ad-accounts/[id]/catalogs/products
 * Fetch products from a Meta catalog via Meta API only (no database).
 * Query: catalog_id (required). Optional: limit, after (cursor).
 */
export async function GET(request, { params }) {
  try {
    const ctx = await getMetaContext(params, request);
    if (ctx.error) return ctx.error;
    const { accessToken } = ctx;

    const { searchParams } = new URL(request.url);
    const catalogId = searchParams.get('catalog_id') || searchParams.get('catalogId');
    if (!catalogId || !catalogId.trim()) {
      return NextResponse.json(
        { error: 'catalog_id is required (query param)' },
        { status: 400 }
      );
    }

    const fields = 'id,name,title,description,url,link,image_url,price,availability,brand,condition,retailer_id';
    const limit = Math.min(parseInt(searchParams.get('limit') || '50', 10), 500);
    const after = searchParams.get('after') || '';

    const url = new URL(`https://graph.facebook.com/${META_API_VERSION}/${catalogId.trim()}/products`);
    url.searchParams.set('access_token', accessToken);
    url.searchParams.set('fields', fields);
    url.searchParams.set('limit', String(limit));
    if (after) url.searchParams.set('after', after);

    const res = await fetch(url.toString());
    const data = await res.json();

    if (data.error) {
      console.error('Meta catalog products GET error:', data.error);
      return NextResponse.json(
        { error: data.error.message || 'Failed to fetch products from Meta catalog' },
        { status: 400 }
      );
    }

    const raw = data.data || [];
    const products = raw.map((p) => ({
      ...p,
      url: p.url || p.link || '',
      name: p.name || p.title || '',
    }));

    return NextResponse.json({
      products,
      paging: data.paging || {},
      summary: data.summary || {},
    });
  } catch (error) {
    console.error('Get catalog products error:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}

/**
 * POST /api/ad-accounts/[id]/catalogs/products
 * Add product(s) to a Meta catalog via Meta API only (no database).
 * Body: { catalog_id } and either:
 *   - products: [ { retailer_id, name, description, url, image_url, price, currency?, availability?, brand?, condition? } ]
 *   - or single product: name, description, url, image_url, price, currency?, ...
 */
export async function POST(request, { params }) {
  try {
    const ctx = await getMetaContext(params, request);
    if (ctx.error) return ctx.error;
    const { accessToken } = ctx;

    const body = await request.json();
    const catalogId = typeof body.catalog_id === 'string' ? body.catalog_id.trim() : (body.catalogId || '').trim();
    if (!catalogId) {
      return NextResponse.json({ error: 'catalog_id is required' }, { status: 400 });
    }

    let requests = [];

    if (Array.isArray(body.products) && body.products.length > 0) {
      const currency = (body.currency || 'USD').trim().toUpperCase();
      requests = body.products.map((p) => {
        const id = (p.retailer_id || p.id || `prod_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`).toString().substring(0, 100);
        const imageUrl = p.image_url || p.images?.[0]?.url || '';
        const priceStr = `${Number(p.price).toFixed(2)} ${(p.currency || currency).toString().trim().toUpperCase()}`;
        return {
          method: 'CREATE',
          data: {
            id,
            title: (p.name || p.title || '').substring(0, 100),
            description: (p.description || '').substring(0, 5000),
            link: p.url || p.link || '',
            image: imageUrl ? [{ url: imageUrl }] : undefined,
            image_link: imageUrl || undefined,
            price: priceStr,
            availability: p.availability || 'in stock',
            brand: (p.brand || 'Store').substring(0, 100),
            condition: p.condition || 'new',
          },
        };
      });
    } else if (body.name && body.url && (body.image_url || body.image_link) && body.price != null) {
      const id = (body.retailer_id || body.id || `prod_${Date.now()}`).toString().substring(0, 100);
      const imageUrl = body.image_url || body.image_link || '';
      const currency = (body.currency || 'USD').trim().toUpperCase();
      requests = [
        {
          method: 'CREATE',
          data: {
            id,
            title: (body.name || body.title || '').substring(0, 100),
            description: (body.description || '').substring(0, 5000),
            link: body.url || body.link || '',
            image: imageUrl ? [{ url: imageUrl }] : undefined,
            image_link: imageUrl || undefined,
            price: `${Number(body.price).toFixed(2)} ${currency}`,
            availability: body.availability || 'in stock',
            brand: (body.brand || 'Store').substring(0, 100),
            condition: body.condition || 'new',
          },
        },
      ];
    } else {
      return NextResponse.json(
        {
          error:
            'Provide products[] array or single product fields: name, url, image_url, price (Meta catalog only; no database save)',
        },
        { status: 400 }
      );
    }

    const url = `https://graph.facebook.com/${META_API_VERSION}/${catalogId}/items_batch`;
    const batchBody = new URLSearchParams();
    batchBody.set('access_token', accessToken);
    batchBody.set('item_type', 'PRODUCT_ITEM');
    batchBody.set('requests', JSON.stringify(requests));

    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: batchBody.toString(),
    });
    const data = await res.json();

    if (data.error) {
      console.error('Meta items_batch error:', data.error);
      return NextResponse.json(
        { error: data.error.message || 'Failed to add product(s) to catalog' },
        { status: 400 }
      );
    }

    const handles = data.handles || [];
    const validationStatus = data.validation_status || [];

    return NextResponse.json({
      success: true,
      handles,
      validation_status: validationStatus,
      message: requests.length === 1
        ? 'Product added to catalog'
        : `${requests.length} products submitted to catalog`,
    });
  } catch (error) {
    console.error('Add catalog products error:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}
