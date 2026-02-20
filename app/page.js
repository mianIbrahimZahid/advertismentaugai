'use client';

import Link from 'next/link';

export default function LandingPage() {
  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 via-indigo-50 to-purple-50">
      {/* Header */}
      <header className="bg-white shadow-sm">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4">
          <div className="flex justify-between items-center">
            <h1 className="text-2xl font-bold text-indigo-600">Ad Manager</h1>
            <Link
              href="/dashboard"
              className="bg-indigo-600 text-white px-6 py-2 rounded-lg hover:bg-indigo-700 transition-colors"
            >
              Go to Dashboard
            </Link>
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-20">
        <div className="text-center">
          <h1 className="text-5xl font-bold text-gray-900 mb-6">
            Multi-Platform Advertising
            <span className="text-indigo-600"> Management System</span>
          </h1>
          <p className="text-xl text-gray-600 mb-8 max-w-2xl mx-auto">
            Manage your advertising campaigns across Google Ads, Meta Ads, TikTok Ads, and YouTube Ads
            from a single, unified dashboard.
          </p>
          <div className="flex gap-4 justify-center">
            <Link
              href="/dashboard"
              className="bg-indigo-600 text-white px-8 py-3 rounded-lg text-lg font-semibold hover:bg-indigo-700 transition-colors"
            >
              Get Started
            </Link>
            <Link
              href="/dashboard/campaigns"
              className="bg-white text-indigo-600 px-8 py-3 rounded-lg text-lg font-semibold border-2 border-indigo-600 hover:bg-indigo-50 transition-colors"
            >
              View Campaigns
            </Link>
          </div>
        </div>

        {/* Features Grid */}
        <div className="mt-20 grid grid-cols-1 md:grid-cols-3 gap-8">
          <div className="bg-white rounded-lg shadow-lg p-6">
            <div className="text-4xl mb-4">📢</div>
            <h3 className="text-xl font-bold text-gray-900 mb-2">Multi-Platform Support</h3>
            <p className="text-gray-600">
              Connect and manage campaigns across Google Ads, Meta Ads, TikTok Ads, and YouTube Ads
              all in one place.
            </p>
          </div>

          <div className="bg-white rounded-lg shadow-lg p-6">
            <div className="text-4xl mb-4">📊</div>
            <h3 className="text-xl font-bold text-gray-900 mb-2">Unified Analytics</h3>
            <p className="text-gray-600">
              Get comprehensive insights and performance metrics from all your advertising platforms
              in a single dashboard.
            </p>
          </div>

          <div className="bg-white rounded-lg shadow-lg p-6">
            <div className="text-4xl mb-4">🚀</div>
            <h3 className="text-xl font-bold text-gray-900 mb-2">Easy Campaign Management</h3>
            <p className="text-gray-600">
              Create, manage, and optimize your advertising campaigns with an intuitive interface
              designed for efficiency.
            </p>
          </div>
        </div>

        {/* Quick Links */}
        <div className="mt-20 text-center">
          <h2 className="text-3xl font-bold text-gray-900 mb-8">Quick Access</h2>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <Link
              href="/dashboard"
              className="bg-white rounded-lg shadow p-6 hover:shadow-lg transition-shadow"
            >
              <div className="text-3xl mb-2">📊</div>
              <div className="font-semibold text-gray-900">Dashboard</div>
            </Link>
            <Link
              href="/dashboard/advertisements"
              className="bg-white rounded-lg shadow p-6 hover:shadow-lg transition-shadow"
            >
              <div className="text-3xl mb-2">📢</div>
              <div className="font-semibold text-gray-900">Advertisements</div>
            </Link>
            <Link
              href="/dashboard/campaigns"
              className="bg-white rounded-lg shadow p-6 hover:shadow-lg transition-shadow"
            >
              <div className="text-3xl mb-2">🎯</div>
              <div className="font-semibold text-gray-900">Campaigns</div>
            </Link>
            <Link
              href="/dashboard/connections"
              className="bg-white rounded-lg shadow p-6 hover:shadow-lg transition-shadow"
            >
              <div className="text-3xl mb-2">🔗</div>
              <div className="font-semibold text-gray-900">Connections</div>
            </Link>
          </div>
        </div>
      </main>

      {/* Footer */}
      <footer className="bg-white border-t mt-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 text-center text-gray-600">
          <p>© 2024 Ad Manager. All rights reserved.</p>
        </div>
      </footer>
    </div>
  );
}
