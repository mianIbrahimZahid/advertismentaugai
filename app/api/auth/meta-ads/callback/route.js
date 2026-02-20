import { NextResponse } from 'next/server';
import connectDB from '@/lib/mongodb';
import AdAccount from '@/models/AdAccount';
import { encrypt } from '@/lib/encryption';
import { parseAndValidateOAuthState } from '@/lib/oauthState.js';

export const dynamic = 'force-dynamic';

// Handle Meta Ads OAuth callback
export async function GET(request) {
  try {
    const { searchParams } = new URL(request.url);
    const code = searchParams.get('code');
    const stateParam = searchParams.get('state');

    if (!code) {
      return NextResponse.redirect(
        new URL('/dashboard/connections?error=oauth_failed', request.url)
      );
    }

    // Validate encrypted state (reject invalid or tampered)
    let userId;
    try {
      const validated = parseAndValidateOAuthState(stateParam);
      userId = validated.userId;
    } catch (stateError) {
      console.error('Meta Ads OAuth state validation failed:', stateError.message);
      return NextResponse.redirect(
        new URL(`/dashboard/connections?error=invalid_state&message=${encodeURIComponent(stateError.message)}`, request.url)
      );
    }

    // Exchange authorization code for tokens
    const appId = process.env.META_ADS_APP_ID;
    const appSecret = process.env.META_ADS_APP_SECRET;
    const redirectUri = process.env.META_ADS_REDIRECT_URI;

    const tokenUrl = new URL('https://graph.facebook.com/v19.0/oauth/access_token');
    tokenUrl.searchParams.set('client_id', appId);
    tokenUrl.searchParams.set('client_secret', appSecret);
    tokenUrl.searchParams.set('redirect_uri', redirectUri);
    tokenUrl.searchParams.set('code', code);

    const tokenRes = await fetch(tokenUrl.toString());
    const tokens = await tokenRes.json();

    if (!tokens.access_token) {
      console.error('Token exchange failed:', tokens);
      return NextResponse.redirect(
        new URL('/dashboard/connections?error=token_exchange_failed', request.url)
      );
    }

    // Get user info with basic scopes (public_profile only - email scope removed)
    const userInfoResponse = await fetch(
      `https://graph.facebook.com/v19.0/me?access_token=${tokens.access_token}&fields=id,name`
    );
    const userInfo = await userInfoResponse.json();

    if (userInfo.error) {
      console.error('User info error:', userInfo.error);
      return NextResponse.redirect(
        new URL('/dashboard/connections?error=user_info_failed', request.url)
      );
    }

    await connectDB();

    // Fetch Ad Accounts that user has access to
    let metaAdAccountId = userInfo.id || 'default';
    let metaAdAccountName = userInfo.name || 'Meta Account';
    
    try {
      // Try to fetch ad accounts using ads_read permission
      const adAccountsResponse = await fetch(
        `https://graph.facebook.com/v19.0/me/adaccounts?access_token=${tokens.access_token}&fields=id,name,account_id`
      );
      const adAccountsData = await adAccountsResponse.json();
      
      if (adAccountsData.error) {
        console.error('Error fetching Ad Accounts:', adAccountsData.error);
        // If permission denied, log it but continue with fallback
        if (adAccountsData.error.code === 200 || adAccountsData.error.message?.includes('permission')) {
          console.warn('ads_read permission not granted. User needs to reconnect with proper permissions.');
          console.warn('Will use Facebook User ID as fallback, but campaigns may fail. User should reconnect.');
        }
        // Fallback to user ID (this will cause issues later, but we'll handle it)
        metaAdAccountId = userInfo.id || 'default';
        console.warn(`Using Facebook User ID (${metaAdAccountId}) as fallback. This is NOT an Ad Account ID and campaigns will fail.`);
      } else if (adAccountsData.data && adAccountsData.data.length > 0) {
        // Use first ad account
        const firstAdAccount = adAccountsData.data[0];
        // Extract account ID - account_id field contains the numeric ID without 'act_' prefix
        let rawAccountId = firstAdAccount.account_id || firstAdAccount.id;
        
        // Remove 'act_' prefix if present
        if (rawAccountId && typeof rawAccountId === 'string' && rawAccountId.startsWith('act_')) {
          rawAccountId = rawAccountId.replace('act_', '');
        }
        
        // Validate it's numeric
        if (rawAccountId && /^\d+$/.test(rawAccountId)) {
          metaAdAccountId = rawAccountId;
          metaAdAccountName = firstAdAccount.name || metaAdAccountName;
          console.log(`Found Meta Ad Account: ${metaAdAccountId} (${metaAdAccountName})`);
        } else {
          console.warn(`Invalid Ad Account ID format: ${rawAccountId}. Using Facebook User ID as fallback.`);
          metaAdAccountId = userInfo.id || 'default';
        }
      } else {
        console.warn('No Ad Accounts found. User may need to create an Ad Account in Meta Business Manager. Using Facebook User ID as fallback.');
        // Fallback to user ID if no ad accounts found
        metaAdAccountId = userInfo.id || 'default';
      }
    } catch (adAccountError) {
      console.error('Error fetching Ad Accounts:', adAccountError);
      // Fallback to user ID if error occurs
      metaAdAccountId = userInfo.id || 'default';
    }
    
    // Fetch Facebook Pages that user manages
    let facebookPageIds = [];
    try {
      // Use /me/accounts endpoint which requires pages_show_list permission
      const pagesResponse = await fetch(
        `https://graph.facebook.com/v19.0/me/accounts?access_token=${tokens.access_token}&fields=id,name,access_token`
      );
      const pagesData = await pagesResponse.json();
      
      if (pagesData.error) {
        console.error('Error fetching Facebook Pages:', pagesData.error);
        // Continue without pages - user can add manually later
      } else if (pagesData.data && pagesData.data.length > 0) {
        facebookPageIds = pagesData.data.map((page, index) => ({
          pageId: page.id,
          pageName: page.name,
          isPrimary: index === 0, // First page as primary
        }));
        console.log(`Found ${facebookPageIds.length} Facebook Pages for user ${userId}`);
      } else {
        console.warn('No Facebook Pages found for this account. User needs to create or link a Facebook Page.');
      }
    } catch (pageError) {
      console.error('Error fetching Facebook Pages:', pageError);
      // Continue without pages - user can add manually later
    }

    // Store encrypted tokens
    const encryptedAccessToken = encrypt(tokens.access_token);
    const encryptedRefreshToken = tokens.refresh_token
      ? encrypt(tokens.refresh_token)
      : null;

    // Meta tokens typically don't expire, but check if expires_in exists
    const expiresAt = tokens.expires_in
      ? new Date(Date.now() + tokens.expires_in * 1000)
      : null;

    // Create or update ad account for this user
    const adAccount = await AdAccount.findOneAndUpdate(
      {
        platform: 'meta',
        accountId: metaAdAccountId,
        connectedBy: userId,
      },
      {
        platform: 'meta',
        accountId: metaAdAccountId,
        accountName: metaAdAccountName,
        accessToken: encryptedAccessToken,
        refreshToken: encryptedRefreshToken,
        expiresAt,
        isActive: true,
        connectedBy: userId,
        facebookPageIds: facebookPageIds.length > 0 ? facebookPageIds : [],
        metadata: {
          name: userInfo.name,
          // email field removed - email scope not available with public_profile only
          facebookUserId: userInfo.id,
          connectedAt: new Date().toISOString(),
        },
      },
      { upsert: true, new: true }
    );

    // Log successful connection
    console.log(`Meta account connected successfully for user ${userId}:`, {
      accountId: metaAdAccountId,
      accountName: metaAdAccountName,
      facebookUserId: userInfo.id,
    });

    return NextResponse.redirect(
      new URL('/dashboard/connections?success=meta_connected', request.url)
    );
  } catch (error) {
    console.error('Meta Ads callback error:', error);
    return NextResponse.redirect(
      new URL('/dashboard/connections?error=oauth_error', request.url)
    );
  }
}

