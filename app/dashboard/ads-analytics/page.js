'use client';

import { useEffect, useState, useCallback } from 'react';
import {
  LineChart,
  Line,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
} from 'recharts';

export default function AdsAnalyticsPage() {
  const [adAccounts, setAdAccounts] = useState([]);
  const [selectedAccountId, setSelectedAccountId] = useState('');
  const [insights, setInsights] = useState(null);
  const [timeSeries, setTimeSeries] = useState([]);
  const [datePreset, setDatePreset] = useState('last_7_days');
  const [loading, setLoading] = useState(true);
  const [loadingInsights, setLoadingInsights] = useState(false);
  const [error, setError] = useState('');

  const metaAccountId = selectedAccountId
    ? (adAccounts.find((a) => a._id === selectedAccountId)?.accountId || '').replace(/^act_/, '')
    : '';

  const fetchAdAccounts = useCallback(async () => {
    try {
      const res = await fetch('/api/ad-accounts');
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Failed to load ad accounts');
        setAdAccounts([]);
        return;
      }
      const meta = (data.adAccounts || []).filter((a) => a.platform === 'meta');
      setAdAccounts(meta);
      if (meta.length > 0 && !selectedAccountId) {
        setSelectedAccountId(meta[0]._id);
      }
    } catch (err) {
      console.error(err);
      setError('Failed to load ad accounts');
      setAdAccounts([]);
    } finally {
      setLoading(false);
    }
  }, [selectedAccountId]);

  const fetchInsights = useCallback(async () => {
    if (!metaAccountId) {
      setInsights(null);
      setTimeSeries([]);
      return;
    }
    setLoadingInsights(true);
    setError('');
    try {
      const params = new URLSearchParams({ date_preset: datePreset });
      const res = await fetch(`/api/meta/insights/account/${metaAccountId}?${params}`);
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Failed to load insights');
        setInsights(null);
        setTimeSeries([]);
        return;
      }
      setInsights({
        impressions: data.impressions ?? 0,
        reach: data.reach ?? 0,
        clicks: data.clicks ?? 0,
        ctr: data.ctr ?? 0,
        cpc: data.cpc ?? 0,
        spend: data.spend ?? 0,
        actions: data.actions ?? [],
      });
      const series = (data.timeSeries || []).map((d) => ({
        date: d.date_start || d.date_stop || '',
        spend: Number(d.spend) || 0,
        clicks: Number(d.clicks) || 0,
        impressions: Number(d.impressions) || 0,
      }));
      setTimeSeries(series);
    } catch (err) {
      console.error(err);
      setError('Failed to load insights');
      setInsights(null);
      setTimeSeries([]);
    } finally {
      setLoadingInsights(false);
    }
  }, [metaAccountId, datePreset]);

  useEffect(() => {
    fetchAdAccounts();
  }, [fetchAdAccounts]);

  useEffect(() => {
    if (metaAccountId) fetchInsights();
    else {
      setInsights(null);
      setTimeSeries([]);
    }
  }, [metaAccountId, fetchInsights]);

  const resultsCount =
    insights?.actions?.reduce((acc, a) => acc + (parseInt(a.value, 10) || 0), 0) ?? 0;

  if (loading) {
    return (
      <div className="flex items-center justify-center py-24">
        <div className="text-gray-500">Loading ad accounts...</div>
      </div>
    );
  }

  return (
    <div>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold text-gray-900">Meta Ads Analytics</h1>
          <p className="mt-2 text-gray-600">
            Campaign performance, spend over time, and key metrics from Meta
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <label className="text-sm font-medium text-gray-700">Ad account</label>
          <select
            value={selectedAccountId}
            onChange={(e) => setSelectedAccountId(e.target.value)}
            className="rounded-lg border border-gray-300 px-3 py-2 text-sm"
          >
            <option value="">Select account</option>
            {adAccounts.map((acc) => (
              <option key={acc._id} value={acc._id}>
                {acc.accountName || acc.accountId || acc._id}
              </option>
            ))}
          </select>
          <label className="text-sm font-medium text-gray-700">Period</label>
          <select
            value={datePreset}
            onChange={(e) => setDatePreset(e.target.value)}
            className="rounded-lg border border-gray-300 px-3 py-2 text-sm"
          >
            <option value="last_7_days">Last 7 days</option>
            <option value="last_14d">Last 14 days</option>
            <option value="last_30d">Last 30 days</option>
            <option value="last_90d">Last 90 days</option>
          </select>
          <button
            type="button"
            onClick={() => fetchInsights()}
            disabled={loadingInsights || !metaAccountId}
            className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
          >
            {loadingInsights ? 'Loading...' : 'Refresh'}
          </button>
        </div>
      </div>

      {error && (
        <div className="mb-6 rounded-lg border border-red-200 bg-red-50 p-4 text-red-800">
          {error}
        </div>
      )}

      {!metaAccountId && !loading && (
        <div className="rounded-lg border border-amber-200 bg-amber-50 p-6 text-amber-800">
          Connect a Meta ad account in Ad Accounts to see insights here.
        </div>
      )}

      {metaAccountId && loadingInsights && !insights && (
        <div className="flex items-center justify-center py-24">
          <div className="text-gray-500">Loading insights...</div>
        </div>
      )}

      {metaAccountId && insights && !loadingInsights && (
        <>
          <div className="mb-8 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-6">
            <div className="rounded-lg bg-white p-5 shadow">
              <div className="text-sm font-medium text-gray-500">Impressions</div>
              <div className="mt-1 text-2xl font-bold text-gray-900">
                {Number(insights.impressions).toLocaleString()}
              </div>
            </div>
            <div className="rounded-lg bg-white p-5 shadow">
              <div className="text-sm font-medium text-gray-500">Clicks</div>
              <div className="mt-1 text-2xl font-bold text-gray-900">
                {Number(insights.clicks).toLocaleString()}
              </div>
            </div>
            <div className="rounded-lg bg-white p-5 shadow">
              <div className="text-sm font-medium text-gray-500">CTR</div>
              <div className="mt-1 text-2xl font-bold text-gray-900">
                {Number(insights.ctr).toFixed(2)}%
              </div>
            </div>
            <div className="rounded-lg bg-white p-5 shadow">
              <div className="text-sm font-medium text-gray-500">CPC</div>
              <div className="mt-1 text-2xl font-bold text-gray-900">
                ${Number(insights.cpc).toFixed(2)}
              </div>
            </div>
            <div className="rounded-lg bg-white p-5 shadow">
              <div className="text-sm font-medium text-gray-500">Total Spend</div>
              <div className="mt-1 text-2xl font-bold text-gray-900">
                ${Number(insights.spend).toFixed(2)}
              </div>
            </div>
            <div className="rounded-lg bg-white p-5 shadow">
              <div className="text-sm font-medium text-gray-500">Results</div>
              <div className="mt-1 text-2xl font-bold text-gray-900">
                {resultsCount.toLocaleString()}
              </div>
            </div>
          </div>

          <div className="mb-8 grid grid-cols-1 gap-6 lg:grid-cols-2">
            <div className="rounded-lg bg-white p-6 shadow">
              <h2 className="mb-4 text-lg font-semibold text-gray-900">Spend over time</h2>
              {timeSeries.length > 0 ? (
                <ResponsiveContainer width="100%" height={300}>
                  <LineChart data={timeSeries}>
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis dataKey="date" />
                    <YAxis />
                    <Tooltip />
                    <Legend />
                    <Line type="monotone" dataKey="spend" stroke="#6366f1" name="Spend ($)" />
                  </LineChart>
                </ResponsiveContainer>
              ) : (
                <p className="py-8 text-center text-gray-500">No time series data for this period.</p>
              )}
            </div>
            <div className="rounded-lg bg-white p-6 shadow">
              <h2 className="mb-4 text-lg font-semibold text-gray-900">Clicks vs Impressions</h2>
              {timeSeries.length > 0 ? (
                <ResponsiveContainer width="100%" height={300}>
                  <BarChart data={timeSeries}>
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis dataKey="date" />
                    <YAxis />
                    <Tooltip />
                    <Legend />
                    <Bar dataKey="impressions" fill="#818cf8" name="Impressions" />
                    <Bar dataKey="clicks" fill="#34d399" name="Clicks" />
                  </BarChart>
                </ResponsiveContainer>
              ) : (
                <p className="py-8 text-center text-gray-500">No time series data for this period.</p>
              )}
            </div>
          </div>

          <div className="rounded-lg bg-white p-6 shadow">
            <h2 className="mb-4 text-lg font-semibold text-gray-900">Daily performance</h2>
            {timeSeries.length > 0 ? (
              <div className="overflow-x-auto">
                <table className="min-w-full divide-y divide-gray-200">
                  <thead className="bg-gray-50">
                    <tr>
                      <th className="px-4 py-2 text-left text-xs font-medium uppercase text-gray-500">
                        Date
                      </th>
                      <th className="px-4 py-2 text-right text-xs font-medium uppercase text-gray-500">
                        Impressions
                      </th>
                      <th className="px-4 py-2 text-right text-xs font-medium uppercase text-gray-500">
                        Clicks
                      </th>
                      <th className="px-4 py-2 text-right text-xs font-medium uppercase text-gray-500">
                        CTR
                      </th>
                      <th className="px-4 py-2 text-right text-xs font-medium uppercase text-gray-500">
                        Spend
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-200 bg-white">
                    {timeSeries.map((row) => (
                      <tr key={row.date}>
                        <td className="whitespace-nowrap px-4 py-3 text-sm text-gray-900">
                          {row.date}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-right text-sm text-gray-600">
                          {Number(row.impressions).toLocaleString()}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-right text-sm text-gray-600">
                          {Number(row.clicks).toLocaleString()}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-right text-sm text-gray-600">
                          {row.impressions
                            ? ((row.clicks / row.impressions) * 100).toFixed(2)
                            : '0.00'}
                          %
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-right text-sm text-gray-600">
                          ${Number(row.spend).toFixed(2)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="py-6 text-center text-gray-500">No daily breakdown for this period.</p>
            )}
          </div>
        </>
      )}
    </div>
  );
}
