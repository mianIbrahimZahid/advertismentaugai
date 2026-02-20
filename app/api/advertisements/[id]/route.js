import { NextResponse } from 'next/server';
import connectDB from '@/lib/mongodb';
import Advertisement from '@/models/Advertisement';
import { verifyToken } from '@/lib/jwt';

// Get single advertisement for the authenticated user
export async function GET(request, { params }) {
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

    const advertisement = await Advertisement.findById(params.id).populate(
      'createdBy',
      'name email'
    );

    if (!advertisement) {
      return NextResponse.json(
        { error: 'Advertisement not found' },
        { status: 404 }
      );
    }

    // Verify advertisement belongs to user
    if (advertisement.createdBy.toString() !== userId) {
      return NextResponse.json(
        { error: 'Unauthorized. This advertisement does not belong to you.' },
        { status: 403 }
      );
    }

    return NextResponse.json({ advertisement });
  } catch (error) {
    console.error('Get advertisement error:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}

// Update advertisement for the authenticated user
export async function PUT(request, { params }) {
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
    const { title, description, destinationUrl, images, videos, status } = body;

    const advertisement = await Advertisement.findById(params.id);

    if (!advertisement) {
      return NextResponse.json(
        { error: 'Advertisement not found' },
        { status: 404 }
      );
    }

    // Verify advertisement belongs to user
    if (advertisement.createdBy.toString() !== userId) {
      return NextResponse.json(
        { error: 'Unauthorized. This advertisement does not belong to you.' },
        { status: 403 }
      );
    }

    if (title) advertisement.title = title;
    if (description) advertisement.description = description;
    if (destinationUrl) advertisement.destinationUrl = destinationUrl;
    if (images !== undefined) advertisement.images = images;
    if (videos !== undefined) advertisement.videos = videos;
    if (status) advertisement.status = status;

    await advertisement.save();

    return NextResponse.json({ advertisement });
  } catch (error) {
    console.error('Update advertisement error:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}

// Delete advertisement for the authenticated user
export async function DELETE(request, { params }) {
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

    // Find and verify ownership before deleting
    const advertisement = await Advertisement.findById(params.id);

    if (!advertisement) {
      return NextResponse.json(
        { error: 'Advertisement not found' },
        { status: 404 }
      );
    }

    // Verify advertisement belongs to user
    if (advertisement.createdBy.toString() !== userId) {
      return NextResponse.json(
        { error: 'Unauthorized. This advertisement does not belong to you.' },
        { status: 403 }
      );
    }

    // Delete the advertisement
    await Advertisement.findByIdAndDelete(params.id);

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Delete advertisement error:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}

