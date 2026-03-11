import { NextResponse } from 'next/server';
import connectDB from '@/lib/mongodb';
import AdAccount from '@/models/AdAccount';
import { encrypt } from '@/lib/encryption';
import { parseAndValidateOAuthState } from '@/lib/oauthState.js';

export const dynamic = 'force-dynamic';

// Handle Google Ads OAuth callback
export async function GET(request) {
  try {
    const { searchParams } = new URL(request.url);
    const code = searchParams.get('code');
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
      console.error('Google Ads OAuth state validation failed:', stateError.message);
      return NextResponse.redirect(
        new URL(`/dashboard/connections?error=invalid_state&message=${encodeURIComponent(stateError.message)}`, request.url)
      );
    }

    // Exchange authorization code for tokens
    const clientId = process.env.GOOGLE_ADS_CLIENT_ID;
    const clientSecret = process.env.GOOGLE_ADS_CLIENT_SECRET;
    const redirectUri = process.env.GOOGLE_ADS_REDIRECT_URI;

    const tokenResponse = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: new URLSearchParams({
        code,
        client_id: clientId,
        client_secret: clientSecret,
        redirect_uri: redirectUri,
        grant_type: 'authorization_code',
      }),
    });

    const tokens = await tokenResponse.json();

    if (!tokens.access_token) {
      return NextResponse.redirect(
        new URL('/dashboard?error=token_exchange_failed', request.url)
      );
    }

    // Get user info to get account details
    const userInfoResponse = await fetch(
      'https://www.googleapis.com/oauth2/v2/userinfo',
      {
        headers: {
          Authorization: `Bearer ${tokens.access_token}`,
        },
      }
    );

    const userInfo = await userInfoResponse.json();

    await connectDB();

    // Resolve Google Ads customer ID from API when available; otherwise use Google user id for account linkage.
    let googleAdsAccountId = userInfo.id;
    
    // Try to get customer ID from Google Ads API
    try {
      const customerResponse = await fetch(
        'https://googleads.googleapis.com/v14/customers:listAccessibleCustomers',
        {
          headers: {
            Authorization: `Bearer ${tokens.access_token}`,
            'developer-token': process.env.GOOGLE_ADS_DEVELOPER_TOKEN,
          },
        }
      );
      
      if (customerResponse.ok) {
        const customerData = await customerResponse.json();
        if (customerData.resourceNames && customerData.resourceNames.length > 0) {
          // Extract customer ID from resource name (format: customers/1234567890)
          googleAdsAccountId = customerData.resourceNames[0].split('/')[1];
        }
      }
    } catch (error) {
      console.error('Error fetching Google Ads account ID:', error);
    }

    if (!googleAdsAccountId) {
      return NextResponse.redirect(
        new URL('/dashboard/connections?error=google_ads_account_id_required', request.url)
      );
    }

    // Store encrypted tokens
    const encryptedAccessToken = encrypt(tokens.access_token);
    const encryptedRefreshToken = tokens.refresh_token
      ? encrypt(tokens.refresh_token)
      : null;

    // Calculate expiration
    const expiresAt = tokens.expires_in
      ? new Date(Date.now() + tokens.expires_in * 1000)
      : null;

    // Create or update ad account for this user
    const adAccount = await AdAccount.findOneAndUpdate(
      {
        platform: 'google',
        accountId: googleAdsAccountId,
        connectedBy: userId,
      },
      {
        platform: 'google',
        accountId: googleAdsAccountId,
        accountName: userInfo.email || 'Google Ads Account',
        accessToken: encryptedAccessToken,
        refreshToken: encryptedRefreshToken,
        expiresAt,
        isActive: true,
        connectedBy: userId,
        metadata: {
          email: userInfo.email,
          name: userInfo.name,
          googleAccountId: userInfo.id,
        },
      },
      { upsert: true, new: true }
    );

    return NextResponse.redirect(
      new URL('/dashboard/connections?success=google_connected', request.url)
    );
  } catch (error) {
    console.error('Google Ads callback error:', error);
    return NextResponse.redirect(
      new URL('/dashboard?error=oauth_error', request.url)
    );
  }
}

