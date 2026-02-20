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
      if (process.env.NODE_ENV === 'development' && looksLikeAtlas(process.env.MONGODB_URI) && isServerSelectionError(dbError)) {
        return NextResponse.json(
          {
            error:
              'Signup failed: Cannot reach MongoDB Atlas from this machine. Most common fix: whitelist your public IP in Atlas Network Access.',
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

    const { username, password, name, company } = body;

    // Validation
    if (!username || !password || !name) {
      return NextResponse.json(
        { error: 'Username, password, and name are required' },
        { status: 400 }
      );
    }

    // Check username format
    const usernameRegex = /^[a-z0-9_]+$/;
    if (!usernameRegex.test(username.toLowerCase())) {
      return NextResponse.json(
        { error: 'Username can only contain lowercase letters, numbers, and underscores' },
        { status: 400 }
      );
    }

    // Check username length
    if (username.length < 3 || username.length > 30) {
      return NextResponse.json(
        { error: 'Username must be between 3 and 30 characters' },
        { status: 400 }
      );
    }

    // Check password strength
    if (password.length < 8) {
      return NextResponse.json(
        { error: 'Password must be at least 8 characters long' },
        { status: 400 }
      );
    }

    // Check if user already exists
    const existingUser = await User.findOne({ username: username.toLowerCase() });
    if (existingUser) {
      return NextResponse.json(
        { error: 'Username already taken' },
        { status: 409 }
      );
    }

    // Create new user
    const user = new User({
      username: username.toLowerCase(),
      password, // Will be hashed by pre-save hook
      name,
      company: company || '',
      plan: 'free',
      planStatus: 'trial',
    });

    await user.save();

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
      { status: 201 }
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
    console.error('Signup error:', error);
    // Return more specific error messages for debugging
    const errorMessage = error.message || 'Internal server error';
    
    // Handle MongoDB duplicate key error
    if (error.code === 11000) {
      const field = Object.keys(error.keyPattern)[0];
      return NextResponse.json(
        { error: `${field === 'username' ? 'Username' : 'Email'} already exists` },
        { status: 409 }
      );
    }
    
    // Handle validation errors
    if (error.name === 'ValidationError') {
      const validationErrors = Object.values(error.errors).map(err => err.message);
      return NextResponse.json(
        { error: validationErrors.join(', ') },
        { status: 400 }
      );
    }
    
    return NextResponse.json(
      { 
        error: process.env.NODE_ENV === 'development' 
          ? `Signup failed: ${errorMessage}` 
          : 'Internal server error',
        details: process.env.NODE_ENV === 'development' ? error.stack : undefined
      },
      { status: 500 }
    );
  }
}

