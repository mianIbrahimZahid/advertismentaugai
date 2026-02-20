/**
 * Cron-ready endpoint: refresh expired OAuth tokens for all (or user) ad accounts
 * Call with Authorization: Bearer <CRON_SECRET> or ?cron_secret=<CRON_SECRET>
 * Optional: ?userId=<id> to limit to one user; ?force=1 to refresh all regardless of expiry
 */

import { NextResponse } from 'next/server';
import { refreshExpiredTokens } from '@/lib/oauthTokenRefresh.js';

function getCronSecret(request) {
  const auth = request.headers.get('authorization');
  if (auth?.startsWith('Bearer ')) {
    return auth.slice(7);
  }
  const { searchParams } = new URL(request.url);
  return searchParams.get('cron_secret') || searchParams.get('cronSecret');
}

export async function POST(request) {
  try {
    const secret = getCronSecret(request);
    const cronSecret = process.env.CRON_SECRET;

    if (!cronSecret || secret !== cronSecret) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const userId = searchParams.get('userId') || undefined;
    const force = searchParams.get('force') === '1' || searchParams.get('force') === 'true';

    const result = await refreshExpiredTokens({ forceRefresh: force, userId });

    return NextResponse.json({
      success: true,
      refreshed: result.refreshed,
      failed: result.failed,
      errors: result.errors,
    });
  } catch (error) {
    console.error('Refresh tokens job error:', error);
    return NextResponse.json(
      { error: error.message || 'Job failed' },
      { status: 500 }
    );
  }
}
