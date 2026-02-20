'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';

export default function CampaignsPage() {
  const [campaigns, setCampaigns] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchCampaigns();
  }, []);

  const fetchCampaigns = async () => {
    try {
      const response = await fetch('/api/campaigns');
      const data = await response.json();

      if (response.ok) {
        setCampaigns(data.campaigns || []);
      }
    } catch (err) {
      console.error('Error fetching campaigns:', err);
    } finally {
      setLoading(false);
    }
  };

  const handlePublish = async (campaignId) => {
    if (!confirm('Publish this campaign to all selected platforms?')) {
      return;
    }

    try {
      const response = await fetch(`/api/campaigns/${campaignId}/publish`, {
        method: 'POST',
      });

      const data = await response.json();

      if (!response.ok) {
        alert(data.error || 'Failed to publish campaign');
        return;
      }

      // Show detailed results
      const { execution } = data;
      let message = `Campaign published!\n\n`;
      message += `Success: ${execution.success}\n`;
      message += `Failed: ${execution.failed}\n`;
      message += `Skipped: ${execution.skipped}\n\n`;
      
      if (execution.results.failed.length > 0) {
        message += `Failed platforms:\n`;
        execution.results.failed.forEach((r) => {
          message += `- ${r.platform}: ${r.error}\n`;
        });
      }
      
      if (execution.results.skipped.length > 0) {
        message += `\nSkipped platforms:\n`;
        execution.results.skipped.forEach((r) => {
          message += `- ${r.platform}: ${r.reason}\n`;
        });
      }

      alert(message);
      fetchCampaigns();
    } catch (err) {
      alert('An error occurred');
    }
  };

  if (loading) {
    return <div className="text-center py-12">Loading campaigns...</div>;
  }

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

  return (
    <div>
      <div className="flex justify-between items-center mb-6">
        <div>
          <h1 className="text-3xl font-bold text-gray-900">Campaigns</h1>
          <p className="text-gray-600 mt-2">Manage your advertising campaigns</p>
        </div>
        <Link
          href="/dashboard/campaigns/new"
          className="bg-indigo-600 text-white px-4 py-2 rounded-lg hover:bg-indigo-700"
        >
          + New Campaign
        </Link>
      </div>

      {campaigns.length === 0 ? (
        <div className="bg-white rounded-lg shadow p-12 text-center">
          <p className="text-gray-600 mb-4">No campaigns yet</p>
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
                  Platforms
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
                <tr key={campaign._id}>
                  <td className="px-6 py-4 whitespace-nowrap">
                    <div className="text-sm font-medium text-gray-900">{campaign.name}</div>
                    <div className="text-sm text-gray-500">
                      {campaign.advertisement?.title}
                    </div>
                  </td>
                  <td className="px-6 py-4">
                    <div className="flex flex-wrap gap-1">
                      {/* Multi-platform campaigns */}
                      {campaign.platforms && campaign.platforms.length > 0 ? (
                        campaign.platforms.map((platform) => {
                          const platformCampaign = campaign.platformCampaigns?.find(
                            (pc) => pc.platform === platform
                          );
                          const status = platformCampaign?.status || 'pending';
                          
                          let statusColor = 'bg-gray-100 text-gray-800';
                          if (status === 'success') statusColor = 'bg-green-100 text-green-800';
                          if (status === 'failed') statusColor = 'bg-red-100 text-red-800';
                          if (status === 'skipped') statusColor = 'bg-yellow-100 text-yellow-800';
                          
                          return (
                            <span
                              key={platform}
                              className={`px-2 py-1 text-xs font-medium rounded ${statusColor}`}
                              title={platformCampaign?.failureReason || status}
                            >
                              {platform}
                              {status === 'success' && ' ✓'}
                              {status === 'failed' && ' ✗'}
                              {status === 'skipped' && ' ⊘'}
                            </span>
                          );
                        })
                      ) : (
                        /* Legacy single-platform */
                        <span className="px-2 py-1 text-xs font-medium rounded bg-indigo-100 text-indigo-800">
                          {campaign.platform}
                        </span>
                      )}
                    </div>
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                    {campaign.objective}
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap">
                    <span className={`px-2 py-1 text-xs font-medium rounded ${getStatusColor(campaign.status)}`}>
                      {campaign.status}
                    </span>
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                    ${campaign.budget?.daily || campaign.budget?.lifetime || 0} /{' '}
                    {campaign.budget?.budgetType}
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm font-medium">
                    {campaign.status === 'draft' && (
                      <button
                        onClick={() => handlePublish(campaign._id)}
                        className="text-indigo-600 hover:text-indigo-900 mr-4"
                      >
                        Publish
                      </button>
                    )}
                    <Link
                      href={`/dashboard/campaigns/${campaign._id}`}
                      className="text-gray-600 hover:text-gray-900"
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

