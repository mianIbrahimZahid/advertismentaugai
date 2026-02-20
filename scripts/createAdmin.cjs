/**
 * Script to create an admin user
 * Usage: node scripts/createAdmin.cjs [email] [password] [name]
 * 
 * Example: node scripts/createAdmin.cjs admin@example.com mypassword "Admin Name"
 * 
 * Make sure to set MONGODB_URI in your environment or .env.local file
 */

require('dotenv').config({ path: '.env.local' });

const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const adminSchema = new mongoose.Schema(
  {
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },
    password: {
      type: String,
      required: true,
    },
    name: {
      type: String,
      required: true,
    },
  },
  {
    timestamps: true,
  }
);

// Hash password before saving
adminSchema.pre('save', async function (next) {
  if (!this.isModified('password')) {
    return next();
  }

  try {
    const salt = await bcrypt.genSalt(10);
    this.password = await bcrypt.hash(this.password, salt);
    next();
  } catch (error) {
    next(error);
  }
});

const Admin = mongoose.models.Admin || mongoose.model('Admin', adminSchema);

async function createAdmin() {
  try {
    const MONGODB_URI = process.env.MONGODB_URI;

    if (!MONGODB_URI) {
      console.error('Error: MONGODB_URI environment variable is not set');
      console.error('Please set it in .env.local file');
      process.exit(1);
    }

    await mongoose.connect(MONGODB_URI);
    console.log('Connected to MongoDB');

    const email = process.argv[2] || 'admin@example.com';
    const password = process.argv[3] || 'admin123';
    const name = process.argv[4] || 'Admin User';

    // Check if admin already exists
    const existingAdmin = await Admin.findOne({ email: email.toLowerCase() });
    if (existingAdmin) {
      console.log('Admin user already exists with this email:', email);
      await mongoose.disconnect();
      process.exit(0);
    }

    // Create new admin
    const admin = new Admin({
      email: email.toLowerCase(),
      password, // Will be hashed by pre-save hook
      name,
    });

    await admin.save();
    console.log('\n✅ Admin created successfully!');
    console.log('Email:', email);
    console.log('Name:', name);
    console.log('Password:', password);
    console.log('\n⚠️  Please change the default password after first login!');
    
    await mongoose.disconnect();
    process.exit(0);
  } catch (error) {
    console.error('Error creating admin:', error.message);
    if (error.code === 11000) {
      console.error('An admin with this email already exists.');
    }
    process.exit(1);
  }
}

createAdmin();

