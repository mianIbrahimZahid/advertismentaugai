'use client';

import { useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';

export default function CampaignDetailPage() {
  const params = useParams();
  const router = useRouter();
  const [campaign, setCampaign] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    const id = params?.id;
    if (!id) {
      setLoading(false);
      setError('Invalid campaign ID');
      return;
    }
    fetchCampaign(id);
  }, [params?.id]);

  const fetchCampaign = async (id) => {
    try {
      setError('');
      const response = await fetch(`/api/campaigns/${id}`);
      const data = await response.json();

      if (!response.ok) {
        setError(data.error || 'Failed to load campaign');
        setCampaign(null);
        return;
      }
      setCampaign(data.campaign);
    } catch (err) {
      console.error('Error fetching campaign:', err);
      setError('Failed to load campaign');
      setCampaign(null);
    } finally {
      setLoading(false);
    }
  };

  const getStatusColor = (status) => {
    const colors = {
      draft: 'bg-gray-100 text-gray-800',
      active: 'bg-green-100 text-green-800',
      paused: 'bg-yellow-100 text-yellow-800',
      completed: 'bg-blue-100 text-blue-800',
      archived: 'bg-red-100 text-red-800',
    };
    return colors[status] || colors.draft;
  };

  if (loading) {
    return (
      <div className="text-center py-12">Loading campaign...</div>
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
          <span className={`px-2 py-1 text-xs font-medium rounded ${getStatusColor(campaign.status)}`}>
            {campaign.status}
          </span>
        </div>
      </div>

      <div className="grid gap-6">
        <div className="bg-white rounded-lg shadow overflow-hidden">
          <div className="px-6 py-4 border-b border-gray-200">
            <h2 className="text-lg font-semibold text-gray-900">Details</h2>
          </div>
          <div className="px-6 py-4 space-y-3">
            <div className="flex">
              <span className="text-sm font-medium text-gray-500 w-32">Objective</span>
              <span className="text-sm text-gray-900 capitalize">{campaign.objective}</span>
            </div>
            <div className="flex">
              <span className="text-sm font-medium text-gray-500 w-32">Budget</span>
              <span className="text-sm text-gray-900">
                ${campaign.budget?.daily ?? campaign.budget?.lifetime ?? 0} / {campaign.budget?.budgetType || 'daily'}
              </span>
            </div>
            <div className="flex">
              <span className="text-sm font-medium text-gray-500 w-32">Dates</span>
              <span className="text-sm text-gray-900">
                {campaign.startDate ? new Date(campaign.startDate).toLocaleDateString() : '—'}
                {campaign.endDate ? ` – ${new Date(campaign.endDate).toLocaleDateString()}` : ''}
              </span>
            </div>
          </div>
        </div>

        <div className="bg-white rounded-lg shadow overflow-hidden">
          <div className="px-6 py-4 border-b border-gray-200">
            <h2 className="text-lg font-semibold text-gray-900">Platforms</h2>
          </div>
          <div className="px-6 py-4">
            {campaign.platforms && campaign.platforms.length > 0 ? (
              <div className="flex flex-wrap gap-2">
                {campaign.platforms.map((platform) => {
                  const pc = campaign.platformCampaigns?.find((p) => p.platform === platform);
                  const status = pc?.status || 'pending';
                  let statusColor = 'bg-gray-100 text-gray-800';
                  if (status === 'success') statusColor = 'bg-green-100 text-green-800';
                  if (status === 'failed') statusColor = 'bg-red-100 text-red-800';
                  if (status === 'skipped') statusColor = 'bg-yellow-100 text-yellow-800';
                  return (
                    <div
                      key={platform}
                      className={`px-3 py-2 rounded text-sm font-medium ${statusColor}`}
                      title={pc?.failureReason || status}
                    >
                      {platform}
                      {status === 'success' && ' ✓'}
                      {status === 'failed' && ' ✗'}
                      {status === 'skipped' && ' ⊘'}
                    </div>
                  );
                })}
              </div>
            ) : (
              <span className="text-sm text-gray-500">
                {campaign.platform ? campaign.platform : 'No platforms selected'}
              </span>
            )}
          </div>
        </div>

        {campaign.advertisement && (
          <div className="bg-white rounded-lg shadow overflow-hidden">
            <div className="px-6 py-4 border-b border-gray-200">
              <h2 className="text-lg font-semibold text-gray-900">Advertisement</h2>
            </div>
            <div className="px-6 py-4 space-y-2">
              <p className="text-sm font-medium text-gray-900">{campaign.advertisement.title}</p>
              {campaign.advertisement.description && (
                <p className="text-sm text-gray-600 line-clamp-3">{campaign.advertisement.description}</p>
              )}
              {campaign.advertisement.destinationUrl && (
                <a
                  href={campaign.advertisement.destinationUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-sm text-indigo-600 hover:text-indigo-700"
                >
                  {campaign.advertisement.destinationUrl}
                </a>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
