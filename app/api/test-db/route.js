import { NextResponse } from 'next/server';
import connectDB from '@/lib/mongodb';
import mongoose from 'mongoose';

/**
 * Test MongoDB connection
 * GET /api/test-db
 */
async function getPublicIp() {
  try {
    const res = await fetch('https://api.ipify.org?format=json', { cache: 'no-store' });
    if (!res.ok) return null;
    const data = await res.json();
    return typeof data?.ip === 'string' ? data.ip : null;
  } catch {
    return null;
  }
}

function looksLikeAtlas(uri) {
  const u = (uri || '').toLowerCase();
  return u.includes('mongodb+srv://') || u.includes('.mongodb.net');
}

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

export async function GET() {
  try {
    // Check if MONGODB_URI is set
    const hasUri = !!process.env.MONGODB_URI;
    
    if (!hasUri) {
      return NextResponse.json(
        {
          connected: false,
          error: 'MONGODB_URI not found in environment variables',
          message: 'Please create .env.local file with MONGODB_URI',
        },
        { status: 500 }
      );
    }

    // Attempt connection
    await connectDB();

    // Get connection state
    const state = mongoose.connection.readyState;
    const states = {
      0: 'disconnected',
      1: 'connected',
      2: 'connecting',
      3: 'disconnecting',
    };

    // Test query
    const db = mongoose.connection.db;
    const collections = await db.listCollections().toArray();
    const collectionNames = collections.map((c) => c.name);

    return NextResponse.json({
      connected: true,
      state: states[state],
      database: db.databaseName,
      collections: collectionNames,
      message: 'MongoDB connection successful! ✅',
    });
  } catch (error) {
    console.error('Database test error:', error);

    // Provide helpful error messages
    const uri = process.env.MONGODB_URI || '';
    const publicIp = await getPublicIp();

    const msg = (error?.message || '').toLowerCase();
    let errorMessage = error.message || 'MongoDB connection failed';
    let action = undefined;

    if (msg.includes('authentication failed') || msg.includes('bad auth') || msg.includes('auth failed')) {
      errorMessage = 'Authentication failed. Check your database username/password in MONGODB_URI (and URL-encode special characters).';
    } else if (looksLikeAtlas(uri) && isServerSelectionError(error)) {
      errorMessage = 'Cannot reach your MongoDB Atlas cluster from this machine (most commonly: IP not whitelisted, VPN/proxy egress IP, or DNS/firewall).';
      action = {
        atlas: 'Atlas → Network Access → IP Access List → Add your CURRENT public IP (shown below).',
        quickDevOption: 'For quick local dev only: temporarily allow 0.0.0.0/0 (NOT recommended for production).',
        note: 'If you are on VPN/proxy/corporate network, whitelist that egress IP instead.',
      };
    } else if (msg.includes('enotfound') || msg.includes('getaddrinfo')) {
      errorMessage = 'Cannot resolve MongoDB hostname (DNS). Verify your cluster URL and network settings.';
    } else if (isServerSelectionError(error)) {
      errorMessage = 'Cannot reach MongoDB server. Check host/port, firewall, and that MongoDB is running.';
    }

    return NextResponse.json(
      {
        connected: false,
        error: errorMessage,
        publicIp: publicIp || undefined,
        action,
        message: 'MongoDB connection failed ❌',
      },
      { status: 500 }
    );
  }
}

