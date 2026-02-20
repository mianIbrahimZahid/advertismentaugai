import { NextResponse } from 'next/server';
import connectDB from '@/lib/mongodb';
import User from '@/models/User';
import AdAccount from '@/models/AdAccount';
import Campaign from '@/models/Campaign';
import Advertisement from '@/models/Advertisement';
import Analytics from '@/models/Analytics';
import { verifyToken } from '@/lib/jwt';

export async function DELETE(request) {
  try {
    // Verify user authentication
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

    // Get password from request body
    const { password } = await request.json();

    if (!password) {
      return NextResponse.json(
        { error: 'Password is required to delete account' },
        { status: 400 }
      );
    }

    await connectDB();

    // Find user and verify password
    const user = await User.findById(userId);

    if (!user) {
      return NextResponse.json(
        { error: 'User not found' },
        { status: 404 }
      );
    }

    // Verify password
    const isPasswordValid = await user.comparePassword(password);

    if (!isPasswordValid) {
      return NextResponse.json(
        { error: 'Invalid password' },
        { status: 401 }
      );
    }

    // Delete all related data
    try {
      // 1. Delete all AdAccounts connected by this user
      const adAccounts = await AdAccount.find({ connectedBy: userId });
      const adAccountIds = adAccounts.map(acc => acc._id);
      
      await AdAccount.deleteMany({ connectedBy: userId });
      console.log(`Deleted ${adAccounts.length} ad account(s) for user ${userId}`);

      // 2. Delete all Advertisements created by this user
      const advertisements = await Advertisement.find({ createdBy: userId });
      const advertisementIds = advertisements.map(adv => adv._id);
      
      await Advertisement.deleteMany({ createdBy: userId });
      console.log(`Deleted ${advertisements.length} advertisement(s) for user ${userId}`);

      // 3. Delete all Campaigns created by this user
      const campaigns = await Campaign.find({ createdBy: userId });
      const campaignIds = campaigns.map(camp => camp._id);
      
      await Campaign.deleteMany({ createdBy: userId });
      console.log(`Deleted ${campaigns.length} campaign(s) for user ${userId}`);

      // 4. Delete all Analytics linked to campaigns created by this user
      const analyticsCount = await Analytics.deleteMany({
        campaign: { $in: campaignIds }
      });
      console.log(`Deleted ${analyticsCount.deletedCount} analytics record(s) for user ${userId}`);

      // 5. Finally, delete the user account
      await User.findByIdAndDelete(userId);
      console.log(`Deleted user account ${userId}`);

      // Create response
      const response = NextResponse.json(
        {
          success: true,
          message: 'Account and all associated data have been permanently deleted',
          deleted: {
            adAccounts: adAccounts.length,
            advertisements: advertisements.length,
            campaigns: campaigns.length,
            analytics: analyticsCount.deletedCount,
          },
        },
        { status: 200 }
      );

      // Clear the user token cookie
      response.cookies.set('userToken', '', {
        httpOnly: true,
        secure: process.env.NODE_ENV === 'production',
        sameSite: 'lax',
        maxAge: 0,
        path: '/',
      });

      return response;
    } catch (deleteError) {
      console.error('Error deleting user data:', deleteError);
      return NextResponse.json(
        { error: 'Failed to delete account. Please try again or contact support.' },
        { status: 500 }
      );
    }
  } catch (error) {
    console.error('Delete account error:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}
