/**
 * Script to create an admin user
 * Usage: node scripts/createAdmin.js [email] [password] [name]
 * 
 * Example: node scripts/createAdmin.js admin@example.com mypassword "Admin Name"
 * 
 * Make sure to set MONGODB_URI in your environment or .env.local file
 */

import mongoose from 'mongoose';
import Admin from '../models/Admin.js';
import connectDB from '../lib/mongodb.js';
import { config } from 'dotenv';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

// Get current directory for ES modules
const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

// Load environment variables
config({ path: join(__dirname, '..', '.env.local') });

async function createAdmin() {
  try {
    await connectDB();
    console.log('Connected to MongoDB');

    const email = process.argv[2] || 'admin@example.com';
    const password = process.argv[3] || 'admin123';
    const name = process.argv[4] || 'Admin User';

    // Check if admin already exists
    const existingAdmin = await Admin.findOne({ email });
    if (existingAdmin) {
      console.log('Admin user already exists with this email:', email);
      process.exit(0);
    }

    // Create new admin
    const admin = new Admin({
      email,
      password, // Will be hashed by pre-save hook
      name,
    });

    await admin.save();
    console.log('Admin created successfully!');
    console.log('Email:', email);
    console.log('Name:', name);
    console.log('Password:', password);
    console.log('\n⚠️  Please change the default password after first login!');
    
    process.exit(0);
  } catch (error) {
    console.error('Error creating admin:', error);
    process.exit(1);
  }
}

createAdmin();

