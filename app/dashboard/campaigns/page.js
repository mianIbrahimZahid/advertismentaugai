'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';

export default function CampaignsPage() {
  const [campaigns, setCampaigns] = useState([]);
  const [adAccountId, setAdAccountId] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    fetchCampaigns();
  }, []);

  const fetchCampaigns = async () => {
    setError('');
    try {
      const accountsRes = await fetch('/api/ad-accounts');
      const accountsData = await accountsRes.json();
      if (!accountsRes.ok) {
        setError(accountsData.error || 'Failed to load ad accounts');
        setLoading(false);
        return;
      }
      const meta = (accountsData.adAccounts || []).find((acc) => acc.platform === 'meta' && acc.metaCatalogId);
      if (!meta) {
        setCampaigns([]);
        setAdAccountId(null);
        setLoading(false);
        return;
      }
      const campaignsRes = await fetch(`/api/ad-accounts/${meta._id}/campaigns`);
      const campaignsData = await campaignsRes.json();
      if (!campaignsRes.ok) {
        setError(campaignsData.error || 'Failed to load campaigns from Meta');
        setCampaigns([]);
        setLoading(false);
        return;
      }
      setCampaigns(campaignsData.campaigns || []);
      setAdAccountId(campaignsData.adAccountId || meta._id);
    } catch (err) {
      console.error('Error fetching campaigns:', err);
      setError('Failed to load campaigns');
      setCampaigns([]);
    } finally {
      setLoading(false);
    }
  };

  const getStatusColor = (status) => {
    const s = (status || '').toLowerCase();
    if (s === 'active') return 'bg-green-100 text-green-800';
    if (s === 'paused' || s === 'deleted') return 'bg-yellow-100 text-yellow-800';
    if (s === 'archived' || s === 'completed') return 'bg-blue-100 text-blue-800';
    return 'bg-gray-100 text-gray-800';
  };

  const formatBudget = (c) => {
    const daily = c.daily_budget != null ? Number(c.daily_budget) / 100 : null;
    const lifetime = c.lifetime_budget != null ? Number(c.lifetime_budget) / 100 : null;
    if (daily != null) return `$${daily.toFixed(2)}/day`;
    if (lifetime != null) return `$${lifetime.toFixed(2)} total`;
    return '—';
  };

  if (loading) {
    return <div className="text-center py-12">Loading campaigns from Meta...</div>;
  }

  return (
    <div>
      <div className="flex justify-between items-center mb-6">
        <div>
          <h1 className="text-3xl font-bold text-gray-900">Campaigns</h1>
          <p className="text-gray-600 mt-2">Campaigns from your Meta ad account (Meta API only)</p>
        </div>
        <Link
          href="/dashboard/campaigns/new"
          className="bg-indigo-600 text-white px-4 py-2 rounded-lg hover:bg-indigo-700"
        >
          + New Campaign
        </Link>
      </div>

      {error && (
        <div className="mb-4 p-3 bg-amber-50 border border-amber-200 text-amber-800 rounded">
          {error}
        </div>
      )}

      {campaigns.length === 0 ? (
        <div className="bg-white rounded-lg shadow p-12 text-center">
          <p className="text-gray-600 mb-4">No campaigns yet. Create one to run ads on Meta.</p>
          <Link
            href="/dashboard/campaigns/new"
            className="text-indigo-600 hover:text-indigo-700 font-medium"
          >
            Create your first campaign →
          </Link>
        </div>
      ) : (
        <div className="bg-white rounded-lg shadow overflow-hidden">
          <table className="min-w-full divide-y divide-gray-200">
            <thead className="bg-gray-50">
              <tr>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Name
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Objective
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Status
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Budget
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody className="bg-white divide-y divide-gray-200">
              {campaigns.map((campaign) => (
                <tr key={campaign.id}>
                  <td className="px-6 py-4 whitespace-nowrap">
                    <div className="text-sm font-medium text-gray-900">{campaign.name}</div>
                    <div className="text-xs text-gray-500">{campaign.id}</div>
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                    {campaign.objective || '—'}
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap">
                    <span className={`px-2 py-1 text-xs font-medium rounded ${getStatusColor(campaign.effective_status || campaign.status)}`}>
                      {campaign.effective_status || campaign.status || '—'}
                    </span>
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                    {formatBudget(campaign)}
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm font-medium">
                    <Link
                      href={`/dashboard/campaigns/${campaign.id}${adAccountId ? `?ad_account_id=${adAccountId}` : ''}`}
                      className="text-indigo-600 hover:text-indigo-900"
                    >
                      View
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
