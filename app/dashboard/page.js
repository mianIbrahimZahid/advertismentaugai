'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';

export default function DashboardPage() {
  const [stats, setStats] = useState({
    advertisements: 0,
    campaigns: 0,
    activeCampaigns: 0,
    totalSpend: 0,
  });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchStats();
  }, []);

  const fetchStats = async () => {
    try {
      const [adsRes, campaignsRes, analyticsRes] = await Promise.all([
        fetch('/api/advertisements').catch(() => ({ ok: false })),
        fetch('/api/campaigns').catch(() => ({ ok: false })),
        fetch('/api/analytics').catch(() => ({ ok: false })),
      ]);

      const [adsData, campaignsData, analyticsData] = await Promise.all([
        adsRes.ok ? adsRes.json() : { advertisements: [] },
        campaignsRes.ok ? campaignsRes.json() : { campaigns: [] },
        analyticsRes.ok ? analyticsRes.json() : { aggregated: { spend: 0 } },
      ]);

      setStats({
        advertisements: adsData.advertisements?.length || 0,
        campaigns: campaignsData.campaigns?.length || 0,
        activeCampaigns:
          campaignsData.campaigns?.filter((c) => c.status === 'active').length || 0,
        totalSpend: analyticsData.aggregated?.spend || 0,
      });
    } catch (error) {
      console.error('Error fetching stats:', error);
      // Set default stats when API fails (no database)
      setStats({
        advertisements: 0,
        campaigns: 0,
        activeCampaigns: 0,
        totalSpend: 0,
      });
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return <div className="text-center py-12">Loading dashboard...</div>;
  }

  const statCards = [
    {
      title: 'Advertisements',
      value: stats.advertisements,
      icon: '📢',
      href: '/dashboard/advertisements',
      color: 'bg-blue-500',
    },
    {
      title: 'Total Campaigns',
      value: stats.campaigns,
      icon: '🎯',
      href: '/dashboard/campaigns',
      color: 'bg-green-500',
    },
    {
      title: 'Active Campaigns',
      value: stats.activeCampaigns,
      icon: '🚀',
      href: '/dashboard/campaigns?status=active',
      color: 'bg-purple-500',
    },
    {
      title: 'Total Spend',
      value: `$${stats.totalSpend.toFixed(2)}`,
      icon: '💰',
      href: '/dashboard/analytics',
      color: 'bg-orange-500',
    },
  ];

  return (
    <div>
      <div className="mb-8">
        <h1 className="text-3xl font-bold text-gray-900">Dashboard</h1>
        <p className="text-gray-600 mt-2">Welcome to your advertising management system</p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-8">
        {statCards.map((stat) => (
          <Link
            key={stat.title}
            href={stat.href}
            className="bg-white rounded-lg shadow p-6 hover:shadow-lg transition-shadow"
          >
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-gray-600">{stat.title}</p>
                <p className="text-2xl font-bold text-gray-900 mt-2">{stat.value}</p>
              </div>
              <div className={`${stat.color} rounded-full p-3 text-2xl`}>
                {stat.icon}
              </div>
            </div>
          </Link>
        ))}
      </div>

      <div className="bg-white rounded-lg shadow p-6">
        <h2 className="text-xl font-bold text-gray-900 mb-4">Quick Actions</h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <Link
            href="/dashboard/advertisements/new"
            className="p-4 border-2 border-dashed border-gray-300 rounded-lg hover:border-indigo-500 hover:bg-indigo-50 transition-colors text-center"
          >
            <div className="text-2xl mb-2">➕</div>
            <div className="font-medium text-gray-700">Create Advertisement</div>
          </Link>
          <Link
            href="/dashboard/campaigns/new"
            className="p-4 border-2 border-dashed border-gray-300 rounded-lg hover:border-indigo-500 hover:bg-indigo-50 transition-colors text-center"
          >
            <div className="text-2xl mb-2">🎯</div>
            <div className="font-medium text-gray-700">Create Campaign</div>
          </Link>
          <Link
            href="/dashboard/connections"
            className="p-4 border-2 border-dashed border-gray-300 rounded-lg hover:border-indigo-500 hover:bg-indigo-50 transition-colors text-center"
          >
            <div className="text-2xl mb-2">🔗</div>
            <div className="font-medium text-gray-700">Connect Ad Account</div>
          </Link>
        </div>
      </div>
    </div>
  );
}

