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

    // Meta OAuth 2.0 authorization URL with required scopes for ads and pages
    const authUrl = new URL('https://www.facebook.com/v19.0/dialog/oauth');
    authUrl.searchParams.set('client_id', appId);
    authUrl.searchParams.set('redirect_uri', redirectUri);
    // Required scopes: 
    // - public_profile: Basic user info (required, always available)
    // - pages_show_list: List pages user manages (for fetching Facebook Pages) - requires App Review for production
    // - ads_read: Read ad accounts (to get actual ad account ID) - REQUIRES APP REVIEW + BUSINESS VERIFICATION
    // - ads_management: Create and manage ads - REQUIRES APP REVIEW + BUSINESS VERIFICATION
    // - business_management: Business account access - REQUIRES APP REVIEW + BUSINESS VERIFICATION
    // 
    // IMPORTANT: ads_read, ads_management, and business_management require:
    // 1. App Review approval from Meta
    // 2. Business Verification
    // 3. App must be in "Live" mode (not Development mode)
    // 
    // For development/testing: Use Test Users and Development mode
    // For production: Complete App Review process
    authUrl.searchParams.set('scope', 'public_profile,pages_show_list,ads_read,ads_management,business_management');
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

