import { NextResponse } from 'next/server';
import connectDB from '@/lib/mongodb';
import User from '@/models/User';
import { generateToken } from '@/lib/jwt';

function isServerSelectionError(error) {
  const msg = (error?.message || '').toLowerCase();
  return (
    error?.name === 'MongooseServerSelectionError' ||
    msg.includes('server selection') ||
    msg.includes('could not connect to any servers') ||
    msg.includes('no suitable servers') ||
    msg.includes('timed out') ||
    msg.includes('enotfound') ||
    msg.includes('getaddrinfo')
  );
}

function looksLikeAtlas(uri) {
  const u = (uri || '').toLowerCase();
  return u.includes('mongodb+srv://') || u.includes('.mongodb.net');
}

export async function POST(request) {
  // Rate limiting disabled - express-rate-limit is not compatible with Next.js API routes
  // TODO: Implement Next.js-compatible rate limiting if needed

  try {
    // Check for required environment variables
    if (!process.env.JWT_SECRET) {
      console.error('JWT_SECRET is not set');
      return NextResponse.json(
        { error: 'Server configuration error. Please contact support.' },
        { status: 500 }
      );
    }

    try {
      await connectDB();
    } catch (dbError) {
      // Make Atlas connectivity issues self-service for local dev
      if (process.env.NODE_ENV === 'development' && looksLikeAtlas(process.env.MONGODB_URI) && isServerSelectionError(dbError)) {
        return NextResponse.json(
          {
            error:
              'Login failed: Cannot reach MongoDB Atlas from this machine. Most common fix: whitelist your public IP in Atlas Network Access.',
            help: {
              testEndpoint: '/api/test-db (shows your public IP to whitelist)',
              atlasDocs: 'https://www.mongodb.com/docs/atlas/security-whitelist/',
            },
          },
          { status: 503 }
        );
      }
      throw dbError;
    }

    let body;
    try {
      body = await request.json();
    } catch (error) {
      return NextResponse.json(
        { error: 'Invalid request body' },
        { status: 400 }
      );
    }

    const { username, password } = body;

    if (!username || !password) {
      return NextResponse.json(
        { error: 'Username and password are required' },
        { status: 400 }
      );
    }

    // Find user by username
    const user = await User.findOne({ username: username.toLowerCase() });

    if (!user) {
      return NextResponse.json(
        { error: 'Invalid credentials' },
        { status: 401 }
      );
    }

    // Check if account is active
    if (!user.isActive) {
      return NextResponse.json(
        { error: 'Account is deactivated. Please contact support.' },
        { status: 403 }
      );
    }

    // Verify password
    const isPasswordValid = await user.comparePassword(password);

    if (!isPasswordValid) {
      return NextResponse.json(
        { error: 'Invalid credentials' },
        { status: 401 }
      );
    }

    // Update last login
    await user.updateLastLogin();

    // Generate JWT token
    const token = await generateToken(user._id.toString(), 'user');

    // Create response with token in cookie
    const response = NextResponse.json(
      {
        success: true,
        user: {
          id: user._id,
          username: user.username,
          name: user.name,
          company: user.company,
          plan: user.plan,
          planStatus: user.planStatus,
        },
      },
      { status: 200 }
    );

    // Set HTTP-only cookie
    response.cookies.set('userToken', token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      maxAge: 60 * 60 * 24 * 7, // 7 days
      path: '/',
    });

    return response;
  } catch (error) {
    console.error('Login error:', error);
    // Return more specific error messages for debugging
    const errorMessage = error.message || 'Internal server error';
    return NextResponse.json(
      { 
        error: process.env.NODE_ENV === 'development' 
          ? `Login failed: ${errorMessage}` 
          : 'Internal server error',
        details: process.env.NODE_ENV === 'development' ? error.stack : undefined
      },
      { status: 500 }
    );
  }
}

