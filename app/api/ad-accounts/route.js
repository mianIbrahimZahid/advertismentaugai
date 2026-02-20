import { NextResponse } from 'next/server';
import connectDB from '@/lib/mongodb';
import AdAccount from '@/models/AdAccount';
import { verifyToken } from '@/lib/jwt';

// Get all connected ad accounts for the authenticated user
export async function GET(request) {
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

    await connectDB();

    // Get all ad accounts for this user
    const adAccounts = await AdAccount.find({
      connectedBy: userId,
      isActive: true,
    }).select('-accessToken -refreshToken'); // Don't send tokens to frontend, but include facebookPageIds

    return NextResponse.json({ adAccounts });
  } catch (error) {
    console.error('Get ad accounts error:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}

// Disconnect an ad account
export async function DELETE(request) {
  try {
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

    const userId = decoded.userId;
    const { searchParams } = new URL(request.url);
    const adAccountId = searchParams.get('id');

    if (!adAccountId) {
      return NextResponse.json(
        { error: 'Ad account ID is required' },
        { status: 400 }
      );
    }

    await connectDB();

    // Verify ad account belongs to user and delete it
    const adAccount = await AdAccount.findOneAndDelete({
      _id: adAccountId,
      connectedBy: userId,
    });

    if (!adAccount) {
      return NextResponse.json(
        { error: 'Ad account not found or access denied' },
        { status: 404 }
      );
    }

    return NextResponse.json({ success: true, message: 'Ad account disconnected' });
  } catch (error) {
    console.error('Delete ad account error:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}

