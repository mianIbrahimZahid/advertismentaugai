import { NextResponse } from 'next/server';
import { verifyToken } from '@/lib/jwt';
import { createOAuthState } from '@/lib/oauthState.js';

// Initiate TikTok Ads OAuth flow
export async function GET(request) {
  try {
    let userId;
    try {
      const userToken = request.cookies.get('userToken')?.value;
      const userDecoded = await verifyToken(userToken);
      if (userDecoded && userDecoded.type === 'user') {
        userId = userDecoded.userId;
      }
    } catch (_) {
      // userToken missing or invalid
    }
    if (!userId) {
      try {
        const adminToken = request.cookies.get('adminToken')?.value;
        const adminDecoded = await verifyToken(adminToken);
        if (adminDecoded && adminDecoded.type === 'admin') {
          userId = adminDecoded.adminId;
        }
      } catch (_) {
        // adminToken missing or invalid
      }
    }
    if (!userId) {
      return NextResponse.json(
        { error: 'Unauthorized. Please login first.' },
        { status: 401 }
      );
    }
    const clientId = process.env.TIKTOK_ADS_CLIENT_ID;
    const redirectUri = process.env.TIKTOK_ADS_REDIRECT_URI;

    if (!clientId || !redirectUri) {
      return NextResponse.json(
        { error: 'TikTok Ads OAuth not configured' },
        { status: 500 }
      );
    }

    // TikTok OAuth 2.0 authorization URL
    const authUrl = new URL('https://ads.tiktok.com/marketing_api/auth');
    authUrl.searchParams.set('app_id', clientId);
    authUrl.searchParams.set('redirect_uri', redirectUri);
    // Encrypted state: userId, timestamp, nonce (validated in callback)
    const state = createOAuthState(userId);
    authUrl.searchParams.set('state', state);

    return NextResponse.json({ authUrl: authUrl.toString() });
  } catch (error) {       
    console.error('TikTok Ads connect error:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}

