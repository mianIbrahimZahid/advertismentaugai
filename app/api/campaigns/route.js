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
      adAccounts,
      platforms,
      adAccount,
      platform,
      objective,
      budget,
      targetAudience,
      startDate,
      endDate,
      metaCatalogId,
      metaProductRetailerId,
      catalogLandingUrl,
    } = body;

    const selectedPlatforms = platforms || (platform ? [platform] : []);
    const selectedAdAccounts = adAccounts || (adAccount ? [{ platform: platform || 'meta', adAccount }] : []);

    const isCatalogCampaign = metaCatalogId && metaProductRetailerId;

    if (!name || !objective || !budget || !startDate) {
      return NextResponse.json(
        { error: 'Missing required fields: name, objective, budget, startDate' },
        { status: 400 }
      );
    }
    if (!isCatalogCampaign && !advertisement) {
      return NextResponse.json(
        { error: 'Provide advertisement (or metaCatalogId + metaProductRetailerId for Meta catalog campaign)' },
        { status: 400 }
      );
    }
    if (selectedPlatforms.length === 0) {
      return NextResponse.json(
        { error: 'At least one platform must be selected' },
        { status: 400 }
      );
    }
    if (isCatalogCampaign) {
      if (!selectedPlatforms.includes('meta')) {
        return NextResponse.json(
          { error: 'Meta catalog campaigns require platform Meta' },
          { status: 400 }
        );
      }
      if (selectedAdAccounts.length === 0 || !selectedAdAccounts.some((a) => a.platform === 'meta')) {
        return NextResponse.json(
          { error: 'Select a Meta ad account with a catalog connected' },
          { status: 400 }
        );
      }
    } else {
      const Advertisement = (await import('../../../models/Advertisement.js')).default;
      const adAsset = await Advertisement.findById(advertisement);
      if (!adAsset) {
        return NextResponse.json(
          { error: 'Advertisement not found' },
          { status: 404 }
        );
      }
    }

    const { validateAssetForPlatforms } = await import('../../../lib/platforms/assetValidator.js');
    let validation = { compatible: [], incompatible: [] };
    if (isCatalogCampaign) {
      validation = { compatible: ['meta'], incompatible: [] };
    } else {
      const Advertisement = (await import('../../../models/Advertisement.js')).default;
      const adAsset = await Advertisement.findById(advertisement);
      validation = validateAssetForPlatforms(adAsset, selectedPlatforms);
    }

    const campaign = new Campaign({
      name,
      advertisement: isCatalogCampaign ? undefined : advertisement,
      platforms: selectedPlatforms,
      adAccounts: selectedAdAccounts,
      platform: selectedPlatforms[0],
      adAccount: selectedAdAccounts[0]?.adAccount,
      objective,
      budget,
      targetAudience: targetAudience || {},
      startDate: new Date(startDate),
      endDate: endDate ? new Date(endDate) : null,
      status: 'draft',
      createdBy: userId,
      ...(isCatalogCampaign && {
        metaCatalogId: String(metaCatalogId).trim(),
        metaProductRetailerId: String(metaProductRetailerId).trim(),
        catalogLandingUrl: catalogLandingUrl ? String(catalogLandingUrl).trim() : undefined,
      }),
    });

    await campaign.save();

    const populatedCampaign = await Campaign.findById(campaign._id)
      .populate('advertisement', 'title description images videos')
      .populate('adAccounts.adAccount', 'accountName platform')
      .populate('adAccount', 'accountName platform');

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

