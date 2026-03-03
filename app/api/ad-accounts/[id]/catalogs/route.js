import { NextResponse } from 'next/server';
import connectDB from '@/lib/mongodb';
import AdAccount from '@/models/AdAccount';
import { verifyToken } from '@/lib/jwt';
import { decrypt } from '@/lib/encryption';

const META_API_VERSION = process.env.META_ADS_API_VERSION || 'v24.0';

/**
 * GET /api/ad-accounts/[id]/catalogs
 * Fetch Meta product catalogs for this ad account (uses stored user access token).
 * Tries /me/product_catalogs first; does not call business-owned catalogs in this route.
 */
export async function GET(request, { params }) {
  try {
    const { id } = await params;
    const token = request.cookies.get('userToken')?.value;

    if (!token) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const decoded = await verifyToken(token);
    if (!decoded || decoded.type !== 'user') {
      return NextResponse.json({ error: 'Invalid token' }, { status: 401 });
    }

    await connectDB();

    const adAccount = await AdAccount.findById(id);
    if (!adAccount || adAccount.platform !== 'meta') {
      return NextResponse.json(
        { error: 'Meta ad account not found' },
        { status: 404 }
      );
    }

    if (adAccount.connectedBy.toString() !== decoded.userId) {
      return NextResponse.json({ error: 'Access denied' }, { status: 403 });
    }

    let accessToken;
    try {
      accessToken = decrypt(adAccount.accessToken);
    } catch (e) {
      return NextResponse.json(
        { error: 'Failed to use stored token. Please reconnect your Meta account.' },
        { status: 400 }
      );
    }

    const url = `https://graph.facebook.com/${META_API_VERSION}/me/product_catalogs?access_token=${encodeURIComponent(accessToken)}&fields=id,name`;
    const res = await fetch(url);
    const data = await res.json();

    if (data.error) {
      console.error('Meta product_catalogs error:', data.error);
      return NextResponse.json(
        { error: data.error.message || 'Failed to fetch catalogs from Meta' },
        { status: 400 }
      );
    }

    const catalogs = (data.data || []).map((c) => ({ id: c.id, name: c.name || c.id }));

    return NextResponse.json({
      catalogs,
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
