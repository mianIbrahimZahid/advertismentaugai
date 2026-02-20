import { NextResponse } from 'next/server';
import { verifyToken } from './lib/jwt';

export async function middleware(request) {
  const userToken = request.cookies.get('userToken')?.value;
  const adminToken = request.cookies.get('adminToken')?.value; // For backward compatibility

  // Public routes that don't require authentication
  const publicRoutes = [
    '/', // Landing page
    '/login', // Login page
    '/signup', // Signup page
    '/api/auth/signup',
    '/api/auth/user-login',
    '/api/auth/login', // Keep for backward compatibility
    '/api/auth/google-ads/callback',
    '/api/auth/meta-ads/callback',
    '/api/auth/tiktok-ads/callback',
    '/api/jobs/refresh-tokens', // Cron: auth via CRON_SECRET
  ];
  
  const isPublicRoute = publicRoutes.some((route) =>
    request.nextUrl.pathname.startsWith(route)
  );

  // If it's a public route, allow access
  if (isPublicRoute) {
    return NextResponse.next();
  }

  // Check for user token first (primary authentication)
  if (userToken) {
    try {
      const decoded = await verifyToken(userToken);
      if (decoded && decoded.type === 'user') {
        return NextResponse.next();
      }
    } catch (error) {
      // Invalid token, continue to check admin token or redirect
    }
  }

  // Fallback to admin token (for backward compatibility)
  if (adminToken) {
    try {
      const decoded = await verifyToken(adminToken);
      if (decoded && decoded.type === 'admin') {
        return NextResponse.next();
      }
    } catch (error) {
      // Invalid token, redirect to login
    }
  }

  // No valid token found
  if (request.nextUrl.pathname.startsWith('/api')) {
    return NextResponse.json(
      { error: 'Unauthorized. Please login first.' },
      { status: 401 }
    );
  }

  // Redirect to login for page routes
  const response = NextResponse.redirect(new URL('/login', request.url));
  response.cookies.delete('userToken');
  response.cookies.delete('adminToken');
  return response;
}

export const config = {
  matcher: [
    /*
     * Match all request paths except for the ones starting with:
     * - _next/static (static files)
     * - _next/image (image optimization files)
     * - favicon.ico (favicon file)
     */
    '/((?!_next/static|_next/image|favicon.ico).*)',
  ],
};
