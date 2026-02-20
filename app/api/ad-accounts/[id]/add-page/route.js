import { NextResponse } from 'next/server';
import connectDB from '@/lib/mongodb';
import AdAccount from '@/models/AdAccount';
import { verifyToken } from '@/lib/jwt';

export async function POST(request, { params }) {
  try {
    const { id } = params;
    const token = request.cookies.get('userToken')?.value;
    
    if (!token) {
      return NextResponse.json(
        { error: 'Unauthorized' },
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

    await connectDB();

    const adAccount = await AdAccount.findById(id);
    if (!adAccount || adAccount.platform !== 'meta') {
      return NextResponse.json(
        { error: 'Meta ad account not found' },
        { status: 404 }
      );
    }

    // Verify ownership
    if (adAccount.connectedBy.toString() !== decoded.userId) {
      return NextResponse.json(
        { error: 'Access denied' },
        { status: 403 }
      );
    }

    const { pageId, pageName } = await request.json();

    if (!pageId || !pageName) {
      return NextResponse.json(
        { error: 'Page ID and Page Name required' },
        { status: 400 }
      );
    }

    // Validate pageId format (should be numeric string)
    if (!/^\d+$/.test(pageId.trim())) {
      return NextResponse.json(
        { error: 'Invalid Page ID format. Page ID should be a numeric value.' },
        { status: 400 }
      );
    }

    // Add page to facebookPageIds array
    const existingPages = adAccount.facebookPageIds || [];
    const pageExists = existingPages.some(p => p.pageId === pageId.trim());

    if (pageExists) {
      return NextResponse.json(
        { error: 'This Facebook Page is already linked to your account' },
        { status: 400 }
      );
    }

    // Add new page
    adAccount.facebookPageIds = [
      ...existingPages,
      {
        pageId: pageId.trim(),
        pageName: pageName.trim(),
        isPrimary: existingPages.length === 0, // First page is primary
      },
    ];
    
    await adAccount.save();

    return NextResponse.json({
      success: true,
      message: 'Facebook Page added successfully',
      adAccount: {
        _id: adAccount._id,
        platform: adAccount.platform,
        accountId: adAccount.accountId,
        accountName: adAccount.accountName,
        facebookPageIds: adAccount.facebookPageIds,
      },
    });
  } catch (error) {
    console.error('Error adding Facebook Page:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}
