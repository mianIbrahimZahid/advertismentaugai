import { NextResponse } from 'next/server';

export async function POST() {
  const response = NextResponse.json({ success: true }, { status: 200 });

  // Clear both user and admin token cookies
  response.cookies.delete('userToken');
  response.cookies.delete('adminToken');

  return response;
}

