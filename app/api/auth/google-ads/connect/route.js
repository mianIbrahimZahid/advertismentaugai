import { NextResponse } from 'next/server';
import { verifyToken } from '@/lib/jwt';
import { createOAuthState } from '@/lib/oauthState.js';

export const dynamic = 'force-dynamic';

// Initiate Google Ads OAuth flow for user
export async function GET(request) {
  try {
    // Verify user authentication
    const token = request.cookies.get('userToken')?.value;
    const decoded = await verifyToken(token);

    if (!decoded || decoded.type !== 'user') {
      return NextResponse.json(
        { error: 'Unauthorized. Please login first.' },
        { status: 401 }
      );
    }

    const userId = decoded.userId;

    const clientId = process.env.GOOGLE_ADS_CLIENT_ID;
    const redirectUri = process.env.GOOGLE_ADS_REDIRECT_URI;

    if (!clientId || !redirectUri) {
      return NextResponse.json(
        { error: 'Google Ads OAuth not configured' },
        { status: 500 }
      );
    }

    // Google OAuth 2.0 authorization URL
    const authUrl = new URL('https://accounts.google.com/o/oauth2/v2/auth');
    authUrl.searchParams.set('client_id', clientId);
    authUrl.searchParams.set('redirect_uri', redirectUri);
    authUrl.searchParams.set('response_type', 'code');
    authUrl.searchParams.set('scope', 'https://www.googleapis.com/auth/adwords');
    authUrl.searchParams.set('access_type', 'offline');
    authUrl.searchParams.set('prompt', 'consent');
    // Encrypted state: userId, timestamp, nonce (validated in callback)
    const state = createOAuthState(userId);
    authUrl.searchParams.set('state', state);

    return NextResponse.json({ authUrl: authUrl.toString() });
  } catch (error) {
    console.error('Google Ads connect error:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}

