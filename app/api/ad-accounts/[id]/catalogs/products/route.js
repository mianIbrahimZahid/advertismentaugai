import { NextResponse } from 'next/server';
import connectDB from '@/lib/mongodb';
import AdAccount from '@/models/AdAccount';
import Advertisement from '@/models/Advertisement';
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
 * Map our advertisement document to Meta PRODUCT_ITEM batch data.
 * Meta required: id, name, description, url, image (or image_link), price, availability, brand, condition.
 */
function advertisementToProductItem(ad, options = {}) {
  const retailerId = options.retailer_id || ad._id.toString();
  const imageUrl = ad.images?.[0]?.url || options.image_url || '';
  const price = options.price ?? ad.basePrice;
  const currency = (options.currency || 'USD').trim().toUpperCase();
  const availability = ad.stockQuantity > 0 ? 'in stock' : 'out of stock';
  const brand = options.brand || ad.mainCategory || 'Store';
  const condition = options.condition || 'new';

  return {
    id: retailerId.substring(0, 100),
    name: (ad.productName || ad.title || '').substring(0, 100),
    description: (ad.productDescription || ad.description || '').substring(0, 5000),
    url: ad.destinationUrl || '',
    image: imageUrl ? [{ url: imageUrl }] : undefined,
    image_link: imageUrl || undefined,
    price: `${Number(price).toFixed(2)} ${currency}`,
    availability,
    brand: (brand || 'Store').substring(0, 100),
    condition,
  };
}

/**
 * POST /api/ad-accounts/[id]/catalogs/products
 * Add product(s) to a Meta catalog using items_batch (CREATE).
 * Body (either):
 *   - { catalog_id, advertisement_id } — add one product from an advertisement (user must own the ad).
 *   - { catalog_id, products: [ { retailer_id, name, description, url, image_url, price, currency?, availability?, brand?, condition? } ] } — raw product(s).
 *   - { catalog_id, name, description, url, image_url, price, currency?, ... } — single raw product (converted to one-item array).
 */
export async function POST(request, { params }) {
  try {
    const ctx = await getMetaContext(params, request);
    if (ctx.error) return ctx.error;
    const { adAccount, accessToken } = ctx;

    const body = await request.json();
    const catalogId = typeof body.catalog_id === 'string' ? body.catalog_id.trim() : (body.catalogId || '').trim();
    if (!catalogId) {
      return NextResponse.json({ error: 'catalog_id is required' }, { status: 400 });
    }

    let requests = [];

    if (body.advertisement_id) {
      const adId = body.advertisement_id.trim();
      const ad = await Advertisement.findById(adId);
      if (!ad) {
        return NextResponse.json({ error: 'Advertisement not found' }, { status: 404 });
      }
      if (ad.createdBy.toString() !== adAccount.connectedBy.toString()) {
        return NextResponse.json({ error: 'Access denied to this advertisement' }, { status: 403 });
      }
      const data = advertisementToProductItem(ad, body);
      if (!data.url || (!data.image?.length && !data.image_link)) {
        return NextResponse.json(
          { error: 'Advertisement must have destinationUrl and at least one image' },
          { status: 400 }
        );
      }
      requests = [{ method: 'CREATE', data }];
    } else if (Array.isArray(body.products) && body.products.length > 0) {
      const currency = (body.currency || 'USD').trim().toUpperCase();
      requests = body.products.map((p) => {
        const id = (p.retailer_id || p.id || `prod_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`).toString().substring(0, 100);
        const imageUrl = p.image_url || p.images?.[0]?.url || '';
        const priceStr = `${Number(p.price).toFixed(2)} ${(p.currency || currency).toString().trim().toUpperCase()}`;
        return {
          method: 'CREATE',
          data: {
            id,
            name: (p.name || '').substring(0, 100),
            description: (p.description || '').substring(0, 5000),
            url: p.url || '',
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
            name: (body.name || '').substring(0, 100),
            description: (body.description || '').substring(0, 5000),
            url: body.url,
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
            'Provide either advertisement_id, or products[] array, or single product fields: name, url, image_url, price',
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
