/**
 * Refresh OAuth tokens for a single ad account
 * Can be triggered by API (user must own the account) or by cron (with CRON_SECRET)
 */

import { NextResponse } from 'next/server';
import { verifyToken } from '@/lib/jwt';
import { refreshAdAccountTokens, refreshExpiredTokens } from '@/lib/oauthTokenRefresh.js';

// POST /api/ad-accounts/[id]/refresh - refresh tokens for ad account (auth required)
export async function POST(request, { params }) {
  try {
    const token = request.cookies.get('userToken')?.value;
    const decoded = await verifyToken(token);

    if (!decoded || decoded.type !== 'user') {
      return NextResponse.json(
        { error: 'Unauthorized. Please login first.' },
        { status: 401 }
      );
    }

    const userId = decoded.userId;
    const adAccountId = params.id;

    if (!adAccountId) {
      return NextResponse.json(
        { error: 'Ad account ID is required' },
        { status: 400 }
      );
    }

    const result = await refreshAdAccountTokens(adAccountId, userId);

    if (result.refreshed) {
      return NextResponse.json({
        success: true,
        message: 'Tokens refreshed successfully',
        adAccount: result.adAccount
          ? {
              _id: result.adAccount._id,
              platform: result.adAccount.platform,
              accountName: result.adAccount.accountName,
              expiresAt: result.adAccount.expiresAt,
            }
          : undefined,
      });
    }

    return NextResponse.json(
      { success: false, error: result.error || 'Refresh failed' },
      { status: 400 }
    );
  } catch (error) {
    console.error('Ad account refresh error:', error);
    return NextResponse.json(
      { error: error.message || 'Failed to refresh tokens' },
      { status: 500 }
    );
  }
}
