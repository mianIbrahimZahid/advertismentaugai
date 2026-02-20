import { NextResponse } from 'next/server';
import connectDB from '../../../lib/mongodb';
import Campaign from '../../../models/Campaign';
import { verifyToken } from '../../../lib/jwt';

// Get all campaigns for the authenticated user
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

    const { searchParams } = new URL(request.url);
    const status = searchParams.get('status');
    const platform = searchParams.get('platform');

    // Only get campaigns created by this user
    const query = { createdBy: userId };
    if (status) query.status = status;
    if (platform) query.platform = platform;

    const campaigns = await Campaign.find(query)
      .populate('advertisement', 'title description images videos')
      .populate('adAccounts.adAccount', 'accountName platform')
      .populate('adAccount', 'accountName platform') // Legacy
      .populate('platformCampaigns.adAccount', 'accountName platform')
      .sort({ createdAt: -1 });

    return NextResponse.json({ campaigns });
  } catch (error) {
    console.error('Get campaigns error:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}

// Create new campaign for the authenticated user
export async function POST(request) {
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

    const body = await request.json();
    const {
      name,
      advertisement,
      adAccounts, // New: array of { platform, adAccount }
      platforms, // New: array of platform names
      adAccount, // Legacy: single ad account
      platform, // Legacy: single platform
      objective,
      budget,
      targetAudience,
      startDate,
      endDate,
    } = body;

    if (
      !name ||
      !advertisement ||
      !objective ||
      !budget ||
      !startDate
    ) {
      return NextResponse.json(
        { error: 'Missing required fields' },
        { status: 400 }
      );
    }

    // Support both new multi-platform and legacy single-platform formats
    const selectedPlatforms = platforms || (platform ? [platform] : []);
    const selectedAdAccounts = adAccounts || (adAccount ? [{ platform, adAccount }] : []);

    if (selectedPlatforms.length === 0) {
      return NextResponse.json(
        { error: 'At least one platform must be selected' },
        { status: 400 }
      );
    }

    // Validate advertisement asset
    const Advertisement = (await import('../../../models/Advertisement.js')).default;
    const adAsset = await Advertisement.findById(advertisement);
    if (!adAsset) {
      return NextResponse.json(
        { error: 'Advertisement not found' },
        { status: 404 }
      );
    }

    // Validate asset compatibility with selected platforms
    const { validateAssetForPlatforms } = await import('../../../lib/platforms/assetValidator.js');
    const validation = validateAssetForPlatforms(adAsset, selectedPlatforms);

    // Create campaign
    const campaign = new Campaign({
      name,
      advertisement,
      platforms: selectedPlatforms,
      adAccounts: selectedAdAccounts,
      // Legacy support
      platform: selectedPlatforms[0],
      adAccount: selectedAdAccounts[0]?.adAccount,
      objective,
      budget,
      targetAudience: targetAudience || {},
      startDate: new Date(startDate),
      endDate: endDate ? new Date(endDate) : null,
      status: 'draft',
      createdBy: userId,
    });

    await campaign.save();

    const populatedCampaign = await Campaign.findById(campaign._id)
      .populate('advertisement', 'title description images videos')
      .populate('adAccounts.adAccount', 'accountName platform')
      .populate('adAccount', 'accountName platform'); // Legacy

    return NextResponse.json(
      {
        campaign: populatedCampaign,
        validation: {
          compatible: validation.compatible,
          incompatible: validation.incompatible,
        },
      },
      { status: 201 }
    );
  } catch (error) {
    console.error('Create campaign error:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}

