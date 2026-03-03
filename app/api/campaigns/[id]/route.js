import { NextResponse } from 'next/server';
import connectDB from '../../../../lib/mongodb';
import Campaign from '../../../../models/Campaign';
import { verifyToken } from '../../../../lib/jwt';

/**
 * GET /api/campaigns/[id] – fetch a single campaign (must be owned by the user)
 */
export async function GET(request, { params }) {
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
    const { id } = await params;

    if (!id) {
      return NextResponse.json(
        { error: 'Campaign ID is required' },
        { status: 400 }
      );
    }

    await connectDB();

    const campaign = await Campaign.findOne({
      _id: id,
      createdBy: userId,
    })
      .populate('advertisement', 'title description images videos headline primaryText destinationUrl')
      .populate('adAccounts.adAccount', 'accountName platform')
      .populate('adAccount', 'accountName platform')
      .populate('platformCampaigns.adAccount', 'accountName platform');

    if (!campaign) {
      return NextResponse.json(
        { error: 'Campaign not found' },
        { status: 404 }
      );
    }

    return NextResponse.json({ campaign });
  } catch (error) {
    console.error('Get campaign error:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}
