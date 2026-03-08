'use client';

import { useEffect, useState } from 'react';
import { useParams, useSearchParams } from 'next/navigation';
import Link from 'next/link';

export default function CampaignDetailPage() {
  const params = useParams();
  const searchParams = useSearchParams();
  const campaignId = params?.id;
  const adAccountId = searchParams?.get('ad_account_id');
  const [campaign, setCampaign] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!campaignId || !adAccountId) {
      setError(campaignId ? 'Missing ad account. Open this campaign from the campaigns list.' : 'Invalid campaign ID');
      setLoading(false);
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        setError('');
        const response = await fetch(`/api/ad-accounts/${adAccountId}/campaigns?campaign_id=${encodeURIComponent(campaignId)}`);
        const data = await response.json();
        if (cancelled) return;
        if (!response.ok) {
          setError(data.error || 'Failed to load campaign from Meta');
          setCampaign(null);
          return;
        }
        setCampaign(data.campaign);
      } catch (err) {
        if (cancelled) return;
        console.error('Error fetching campaign:', err);
        setError('Failed to load campaign');
        setCampaign(null);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [campaignId, adAccountId]);

  const getStatusColor = (status) => {
    const s = (status || '').toLowerCase();
    if (s === 'active') return 'bg-green-100 text-green-800';
    if (s === 'paused' || s === 'deleted') return 'bg-yellow-100 text-yellow-800';
    if (s === 'archived' || s === 'completed') return 'bg-blue-100 text-blue-800';
    return 'bg-gray-100 text-gray-800';
  };

  if (loading) {
    return (
      <div className="text-center py-12">Loading campaign from Meta...</div>
    );
  }

  if (error || !campaign) {
    return (
      <div className="max-w-2xl mx-auto">
        <div className="bg-white rounded-lg shadow p-6">
          <p className="text-red-600 mb-4">{error || 'Campaign not found'}</p>
          <Link
            href="/dashboard/campaigns"
            className="text-indigo-600 hover:text-indigo-700 font-medium"
          >
            ← Back to campaigns
          </Link>
        </div>
      </div>
    );
  }

  const dailyBudget = campaign.daily_budget != null ? Number(campaign.daily_budget) / 100 : null;
  const lifetimeBudget = campaign.lifetime_budget != null ? Number(campaign.lifetime_budget) / 100 : null;

  return (
    <div>
      <div className="mb-6 flex items-center justify-between">
        <div className="flex items-center gap-4">
          <Link
            href="/dashboard/campaigns"
            className="text-gray-600 hover:text-gray-900"
          >
            ← Back
          </Link>
          <h1 className="text-3xl font-bold text-gray-900">{campaign.name}</h1>
          <span className={`px-2 py-1 text-xs font-medium rounded ${getStatusColor(campaign.effective_status || campaign.status)}`}>
            {campaign.effective_status || campaign.status}
          </span>
        </div>
      </div>

      <div className="grid gap-6">
        <div className="bg-white rounded-lg shadow overflow-hidden">
          <div className="px-6 py-4 border-b border-gray-200">
            <h2 className="text-lg font-semibold text-gray-900">Details (from Meta API)</h2>
          </div>
          <div className="px-6 py-4 space-y-3">
            <div className="flex">
              <span className="text-sm font-medium text-gray-500 w-32">Campaign ID</span>
              <span className="text-sm text-gray-900">{campaign.id}</span>
            </div>
            <div className="flex">
              <span className="text-sm font-medium text-gray-500 w-32">Objective</span>
              <span className="text-sm text-gray-900">{campaign.objective || '—'}</span>
            </div>
            <div className="flex">
              <span className="text-sm font-medium text-gray-500 w-32">Budget</span>
              <span className="text-sm text-gray-900">
                {dailyBudget != null && `$${dailyBudget.toFixed(2)} / day`}
                {lifetimeBudget != null && dailyBudget == null && `$${lifetimeBudget.toFixed(2)} total`}
                {dailyBudget == null && lifetimeBudget == null && '—'}
              </span>
            </div>
            <div className="flex">
              <span className="text-sm font-medium text-gray-500 w-32">Created</span>
              <span className="text-sm text-gray-900">
                {campaign.created_time ? new Date(campaign.created_time).toLocaleString() : '—'}
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
