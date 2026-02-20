import mongoose from 'mongoose';

const MONGODB_URI = process.env.MONGODB_URI;

if (!MONGODB_URI) {
  throw new Error('Please define the MONGODB_URI environment variable inside .env.local');
}

function validateMongoUriHasDbName(uri) {
  const withoutQuery = uri.split('?')[0];
  const withoutScheme = withoutQuery.replace(/^mongodb(\+srv)?:\/\//, '');
  const slashIndex = withoutScheme.indexOf('/');
  const dbName = slashIndex === -1 ? '' : withoutScheme.slice(slashIndex + 1);

  if (!slashIndex || slashIndex === -1 || !dbName) {
    throw new Error(
      'MONGODB_URI must include a database name. Example: mongodb+srv://user:pass@cluster.mongodb.net/your-db-name?retryWrites=true&w=majority'
    );
  }
}

validateMongoUriHasDbName(MONGODB_URI);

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
  const u = uri.toLowerCase();
  return u.includes('mongodb+srv://') || u.includes('.mongodb.net');
}

let cached = global.mongoose;

if (!cached) {
  cached = global.mongoose = { conn: null, promise: null };
}

async function connectDB() {
  if (cached.conn) {
    return cached.conn;
  }

  if (!cached.promise) {
    const opts = {
      bufferCommands: false,
      serverSelectionTimeoutMS: 5000, // Timeout after 5s instead of 30s
    };

    cached.promise = mongoose.connect(MONGODB_URI, opts).then((mongoose) => {
      console.log('✅ MongoDB connected successfully');
      console.log(`📊 Database: ${mongoose.connection.db.databaseName}`);
      return mongoose;
    }).catch((error) => {
      console.error('❌ MongoDB connection failed:', error.message);

      const msg = (error?.message || '').toLowerCase();
      const atlas = looksLikeAtlas(MONGODB_URI);

      if (msg.includes('bad auth') || msg.includes('authentication failed') || msg.includes('auth failed')) {
        console.error('💡 Fix checklist (authentication):');
        console.error('   1. Re-check the database username/password in MONGODB_URI');
        console.error('   2. Ensure the DB user has permissions for this database');
        console.error('   3. URL-encode special characters in password (e.g., @ => %40, : => %3A, / => %2F)');
      } else if (atlas && isServerSelectionError(error)) {
        console.error('💡 Fix checklist (MongoDB Atlas connectivity):');
        console.error('   1. Atlas → Network Access → IP Access List → Add your CURRENT public IP');
        console.error('      - For quick local dev, you can temporarily add 0.0.0.0/0 (NOT recommended for production)');
        console.error('   2. If you are on VPN/proxy/corporate network, Atlas must whitelist that egress IP');
        console.error('   3. Wait ~1-2 minutes after whitelisting, then retry');
        console.error('   4. Verify your cluster hostname is correct (mongodb+srv) and DNS is working');
      } else if (isServerSelectionError(error)) {
        console.error('💡 Fix checklist (connectivity):');
        console.error('   1. Verify MongoDB is running/reachable from this machine');
        console.error('   2. Check firewall/proxy/VPN settings');
        console.error('   3. Confirm the hostname and port are correct');
      }

      throw error;
    });
  }

  try {
    cached.conn = await cached.promise;
  } catch (e) {
    cached.promise = null;
    console.error('❌ MongoDB connection error:', e.message);
    throw e;
  }

  return cached.conn;
}

export default connectDB;

