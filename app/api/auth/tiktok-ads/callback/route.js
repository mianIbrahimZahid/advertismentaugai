import { NextResponse } from 'next/server';
import connectDB from '@/lib/mongodb';
import AdAccount from '@/models/AdAccount';
import { encrypt } from '@/lib/encryption';
import { parseAndValidateOAuthState } from '@/lib/oauthState.js';

export const dynamic = 'force-dynamic';

// Handle TikTok Ads OAuth callback
export async function GET(request) {
  try {
    const { searchParams } = new URL(request.url);
    const code = searchParams.get('auth_code');
    const stateParam = searchParams.get('state');

    if (!code) {
      return NextResponse.redirect(
        new URL('/dashboard?error=oauth_failed', request.url)
      );
    }

    // Validate encrypted state (reject invalid or tampered)
    let userId;
    try {
      const validated = parseAndValidateOAuthState(stateParam);
      userId = validated.userId;
    } catch (stateError) {
      console.error('TikTok Ads OAuth state validation failed:', stateError.message);
      return NextResponse.redirect(
        new URL(`/dashboard/connections?error=invalid_state&message=${encodeURIComponent(stateError.message)}`, request.url)
      );
    }

    // Exchange authorization code for tokens
    const clientId = process.env.TIKTOK_ADS_CLIENT_ID;
    const clientSecret = process.env.TIKTOK_ADS_CLIENT_SECRET;
    const redirectUri = process.env.TIKTOK_ADS_REDIRECT_URI;

    const tokenResponse = await fetch(
      'https://ads.tiktok.com/open_api/oauth2/token/',
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          app_id: clientId,
          secret: clientSecret,
          auth_code: code,
          grant_type: 'authorization_code',
        }),
      }
    );

    const tokens = await tokenResponse.json();

    if (!tokens.data || !tokens.data.access_token) {
      return NextResponse.redirect(
        new URL('/dashboard?error=token_exchange_failed', request.url)
      );
    }

    await connectDB();

    // Store encrypted tokens
    const encryptedAccessToken = encrypt(tokens.data.access_token);
    const encryptedRefreshToken = tokens.data.refresh_token
      ? encrypt(tokens.data.refresh_token)
      : null;

    const expiresAt = tokens.data.expires_in
      ? new Date(Date.now() + tokens.data.expires_in * 1000)
      : null;

    // Create or update ad account (userId from validated state)
    const adAccount = await AdAccount.findOneAndUpdate(
      {
        platform: 'tiktok',
        accountId: tokens.data.advertiser_id || 'default',
        connectedBy: userId,
      },
      {
        platform: 'tiktok',
        accountId: tokens.data.advertiser_id || 'default',
        accountName: 'TikTok Ads Account',
        accessToken: encryptedAccessToken,
        refreshToken: encryptedRefreshToken,
        expiresAt,
        isActive: true,
        connectedBy: userId,
        metadata: {
          advertiser_id: tokens.data.advertiser_id,
        },
      },
      { upsert: true, new: true }
    );

    return NextResponse.redirect(
      new URL('/dashboard?success=tiktok_connected', request.url)
    );
  } catch (error) {
    console.error('TikTok Ads callback error:', error);
    return NextResponse.redirect(
      new URL('/dashboard?error=oauth_error', request.url)
    );
  }
}

