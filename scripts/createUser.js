/**
 * Script to create a user account
 * Usage: node scripts/createUser.js [email] [password] [name] [company]
 * 
 * Example: node scripts/createUser.js user@example.com mypassword "User Name" "Company Name"
 * 
 * Make sure to set MONGODB_URI in your .env.local file
 */

import User from '../models/User.js';
import connectDB from '../lib/mongodb.js';
import { config } from 'dotenv';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

// Get current directory for ES modules
const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

// Load environment variables
config({ path: join(__dirname, '..', '.env.local') });

async function createUser() {
  try {
    await connectDB();
    console.log('✅ Connected to MongoDB');

    const email = process.argv[2];
    const password = process.argv[3];
    const name = process.argv[4] || 'User';
    const company = process.argv[5] || '';

    if (!email || !password) {
      console.error('❌ Error: Email and password are required');
      console.log('\nUsage: node scripts/createUser.js [email] [password] [name] [company]');
      console.log('Example: node scripts/createUser.js user@example.com mypassword123 "John Doe" "My Company"');
      process.exit(1);
    }

    // Validate email format
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email)) {
      console.error('❌ Error: Invalid email format');
      process.exit(1);
    }

    // Validate password length
    if (password.length < 8) {
      console.error('❌ Error: Password must be at least 8 characters long');
      process.exit(1);
    }

    // Check if user already exists
    const existingUser = await User.findOne({ email: email.toLowerCase() });
    if (existingUser) {
      console.log('⚠️  User already exists with this email:', email);
      console.log('   User ID:', existingUser._id);
      process.exit(0);
    }

    // Create new user
    const user = new User({
      email: email.toLowerCase(),
      password, // Will be hashed by pre-save hook
      name,
      company: company || '',
      plan: 'free',
      planStatus: 'trial',
    });

    await user.save();
    console.log('\n✅ User created successfully!');
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    console.log('📧 Email:', email);
    console.log('👤 Name:', name);
    if (company) {
      console.log('🏢 Company:', company);
    }
    console.log('🔑 Password:', password);
    console.log('📦 Plan: Free (Trial)');
    console.log('🆔 User ID:', user._id);
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    console.log('\n⚠️  Please save these credentials securely!');
    console.log('💡 You can now login at: http://localhost:3000/login');
    
    process.exit(0);
  } catch (error) {
    console.error('\n❌ Error creating user:', error.message);
    if (error.code === 11000) {
      console.error('   This email is already registered');
    }
    process.exit(1);
  }
}

createUser();

