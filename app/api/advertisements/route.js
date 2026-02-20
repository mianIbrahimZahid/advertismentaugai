import { NextResponse } from 'next/server';
import connectDB from '../../../lib/mongodb';
import Advertisement from '../../../models/Advertisement';
import { verifyToken } from '../../../lib/jwt';

// Get all advertisements for the authenticated user
export async function GET(request) {
  try {
    const token = request.cookies.get('userToken')?.value;

    if (!token) {
      return NextResponse.json(
        { error: 'Unauthorized. Please login first.' },
        { status: 401 }
      );
    }

    const decoded = await verifyToken(token);
    if (!decoded || decoded.type !== 'user') {
      return NextResponse.json(
        { error: 'Invalid token' },
        { status: 401 }
      );
    }

    const userId = decoded.userId;

    await connectDB();

    const { searchParams } = new URL(request.url);
    const status = searchParams.get('status');
    const page = parseInt(searchParams.get('page') || '1');
    const limit = parseInt(searchParams.get('limit') || '10');

    // Only get advertisements created by this user
    const query = { createdBy: userId };
    if (status) {
      query.status = status;
    }

    const skip = (page - 1) * limit;

    const advertisements = await Advertisement.find(query)
      .populate('createdBy', 'name email')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit);

    const total = await Advertisement.countDocuments(query);

    return NextResponse.json({
      advertisements,
      pagination: {
        page,
        limit,
        total,
        pages: Math.ceil(total / limit),
      },
    });
  } catch (error) {
    console.error('Get advertisements error:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}

// Create new advertisement for the authenticated user
export async function POST(request) {
  try {
    const token = request.cookies.get('userToken')?.value;

    if (!token) {
      return NextResponse.json(
        { error: 'Unauthorized. Please login first.' },
        { status: 401 }
      );
    }

    const decoded = await verifyToken(token);
    if (!decoded || decoded.type !== 'user') {
      return NextResponse.json(
        { error: 'Invalid token' },
        { status: 401 }
      );
    }

    const userId = decoded.userId;

    await connectDB();

    const body = await request.json();
    const { 
      title, 
      description, 
      productName, 
      productDescription, 
      mainCategory, 
      basePrice, 
      stockQuantity,
      destinationUrl, 
      images, 
      videos, 
      status 
    } = body;

    // Validate required product fields
    if (!productName || !productDescription || !mainCategory || basePrice === undefined || basePrice === null || stockQuantity === undefined || stockQuantity === null || !destinationUrl) {
      return NextResponse.json(
        { error: 'Product name, product description, main category, base price, stock quantity, and destination URL are required' },
        { status: 400 }
      );
    }

    // Validate that at least one image is provided
    if (!images || images.length === 0) {
      return NextResponse.json(
        { error: 'At least one product image is required' },
        { status: 400 }
      );
    }

    // Validate price and stock are non-negative
    if (basePrice < 0 || stockQuantity < 0) {
      return NextResponse.json(
        { error: 'Base price and stock quantity must be non-negative' },
        { status: 400 }
      );
    }

    const advertisement = new Advertisement({
      title: title || productName, // Use productName as fallback for title
      description: description || productDescription, // Use productDescription as fallback for description
      productName,
      productDescription,
      mainCategory,
      basePrice: parseFloat(basePrice),
      stockQuantity: parseInt(stockQuantity),
      destinationUrl,
      images: images || [],
      videos: videos || [],
      status: status || 'active',
      createdBy: userId,
    });

    await advertisement.save();

    return NextResponse.json(
      { advertisement },
      { status: 201 }
    );
  } catch (error) {
    console.error('Create advertisement error:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}

