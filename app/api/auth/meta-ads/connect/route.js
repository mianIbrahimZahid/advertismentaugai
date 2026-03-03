import { NextResponse } from 'next/server';
import { verifyToken } from '@/lib/jwt';
import { createOAuthState } from '@/lib/oauthState.js';

export const dynamic = 'force-dynamic';

// Initiate Meta Ads OAuth flow for user
export async function GET(request) {
  try {
    // Verify user authentication - check userToken first, then adminToken for backward compatibility
    let userId;
    const userToken = request.cookies.get('userToken')?.value;
    const userDecoded = await verifyToken(userToken);
    
    if (userDecoded && userDecoded.type === 'user') {
      userId = userDecoded.userId;
    } else {
      // Fallback to adminToken for backward compatibility
      const adminToken = request.cookies.get('adminToken')?.value;
      const adminDecoded = await verifyToken(adminToken);
      
      if (adminDecoded && adminDecoded.type === 'admin') {
        userId = adminDecoded.adminId;
      } else {
        return NextResponse.json(
          { error: 'Unauthorized. Please login first.' },
          { status: 401 }
        );
      }
    }

    const appId = process.env.META_ADS_APP_ID;
    const redirectUri = process.env.META_ADS_REDIRECT_URI;

    if (!appId || !redirectUri) {
      return NextResponse.json(
        { error: 'Meta Ads OAuth not configured' },
        { status: 500 }
      );
    }

    // Meta OAuth 2.0 (Graph API v24.0) – official Marketing API scope
    const apiVersion = process.env.META_ADS_API_VERSION || 'v24.0';
    const authUrl = new URL(`https://www.facebook.com/${apiVersion}/dialog/oauth`);
    authUrl.searchParams.set('client_id', appId);
    authUrl.searchParams.set('redirect_uri', redirectUri);
    authUrl.searchParams.set('scope', 'public_profile,pages_show_list,ads_management,ads_read,catalog_management,business_management');
    authUrl.searchParams.set('response_type', 'code');
    // Encrypted state: userId, timestamp, nonce (validated in callback)
    const state = createOAuthState(userId);
    authUrl.searchParams.set('state', state);

    return NextResponse.json({ authUrl: authUrl.toString() });
  } catch (error) {
    console.error('Meta Ads connect error:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}

