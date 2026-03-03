import { NextResponse } from 'next/server';
import connectDB from '@/lib/mongodb';
import AdAccount from '@/models/AdAccount';
import { verifyToken } from '@/lib/jwt';

/**
 * PATCH /api/ad-accounts/[id]/catalog
 * Store selected product catalog_id for this Meta ad account.
 * Body: { catalog_id: "123456789" } or { catalog_id: null } to clear.
 */
export async function PATCH(request, { params }) {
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

    const body = await request.json();
    const catalogId = body.catalog_id === undefined ? body.catalogId : body.catalog_id;
    const value = catalogId === null || catalogId === '' ? null : String(catalogId).trim();

    adAccount.metaCatalogId = value || null;
    await adAccount.save();

    return NextResponse.json({
      success: true,
      catalog_id: adAccount.metaCatalogId,
      message: value ? 'Catalog selected' : 'Catalog selection cleared',
    });
  } catch (error) {
    console.error('Catalog update error:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}
