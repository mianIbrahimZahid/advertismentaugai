'use client';

import { useEffect, useState } from 'react';

export default function ConnectionsPage() {
  const [adAccounts, setAdAccounts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState(null);
  const [showAddPageModal, setShowAddPageModal] = useState(false);
  const [selectedAccountId, setSelectedAccountId] = useState(null);
  const [pageId, setPageId] = useState('');
  const [pageName, setPageName] = useState('');
  const [addingPage, setAddingPage] = useState(false);
  const [catalogData, setCatalogData] = useState({}); // { [adAccountId]: { catalogs: [], businesses: [], loading, error, selectedId } }
  const [savingCatalogId, setSavingCatalogId] = useState(null);
  const [showCreateCatalogModal, setShowCreateCatalogModal] = useState(false);
  const [createCatalogAccountId, setCreateCatalogAccountId] = useState(null);
  const [newCatalogName, setNewCatalogName] = useState('');
  const [newCatalogBusinessId, setNewCatalogBusinessId] = useState('');
  const [newCatalogVertical, setNewCatalogVertical] = useState('commerce');
  const [creatingCatalog, setCreatingCatalog] = useState(false);

  useEffect(() => {
    fetchAdAccounts();
    
    // Check for success/error messages in URL
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      const success = params.get('success');
      const error = params.get('error');
      
      if (success) {
        if (success === 'meta_connected') {
          setMessage({ type: 'success', text: 'Meta Ads account connected successfully!' });
        } else if (success === 'google_connected') {
          setMessage({ type: 'success', text: 'Google Ads account connected successfully!' });
        }
        // Clear message after 5 seconds
        setTimeout(() => setMessage(null), 5000);
        // Clean URL
        window.history.replaceState({}, '', '/dashboard/connections');
      }
      
      if (error) {
        if (error === 'oauth_failed') {
          setMessage({ type: 'error', text: 'OAuth authentication failed. Please try again.' });
        } else if (error === 'token_exchange_failed') {
          setMessage({ type: 'error', text: 'Failed to exchange authorization code. Please try again.' });
        } else if (error === 'user_info_failed') {
          setMessage({ type: 'error', text: 'Failed to fetch user information. Please try again.' });
        } else if (error === 'oauth_error') {
          setMessage({ type: 'error', text: 'An error occurred during OAuth. Please try again.' });
        }
        // Clear message after 5 seconds
        setTimeout(() => setMessage(null), 5000);
        // Clean URL
        window.history.replaceState({}, '', '/dashboard/connections');
      }
    }
  }, []);

  const fetchAdAccounts = async () => {
    try {
      const response = await fetch('/api/ad-accounts');
      const data = await response.json();

      if (response.ok) {
        setAdAccounts(data.adAccounts || []);
      }
    } catch (err) {
      console.error('Error fetching ad accounts:', err);
    } finally {
      setLoading(false);
    }
  };

  const fetchCatalogs = async (accountId, forceRefetch = false) => {
    if (!forceRefetch && catalogData[accountId]?.catalogs) return undefined;
    setCatalogData((prev) => ({
      ...prev,
      [accountId]: { ...prev[accountId], loading: true, error: null },
    }));
    try {
      const response = await fetch(`/api/ad-accounts/${accountId}/catalogs`);
      const data = await response.json();
      if (response.ok) {
        const payload = {
          catalogs: data.catalogs || [],
          businesses: data.businesses || [],
          loading: false,
          error: null,
          selectedId: data.selectedCatalogId || null,
          permission_hint: data.permission_hint || null,
        };
        setCatalogData((prev) => ({ ...prev, [accountId]: payload }));
        return data;
      } else {
        setCatalogData((prev) => ({
          ...prev,
          [accountId]: {
            ...prev[accountId],
            loading: false,
            error: data.error || 'Failed to load catalogs',
          },
        }));
        return undefined;
      }
    } catch (err) {
      setCatalogData((prev) => ({
        ...prev,
        [accountId]: {
          ...prev[accountId],
          loading: false,
          error: 'Failed to load catalogs',
        },
      }));
      return undefined;
    }
  };

  const handleCatalogSelect = async (accountId, catalogId) => {
    setSavingCatalogId(accountId);
    try {
      const response = await fetch(`/api/ad-accounts/${accountId}/catalog`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ catalog_id: catalogId || null }),
      });
      const data = await response.json();
      if (response.ok) {
        setCatalogData((prev) => ({
          ...prev,
          [accountId]: { ...prev[accountId], selectedId: data.catalog_id || null },
        }));
        await fetchAdAccounts();
        setMessage({ type: 'success', text: data.message || 'Catalog saved' });
        setTimeout(() => setMessage(null), 3000);
      } else {
        setMessage({ type: 'error', text: data.error || 'Failed to save catalog' });
        setTimeout(() => setMessage(null), 5000);
      }
    } catch (err) {
      setMessage({ type: 'error', text: 'Failed to save catalog' });
      setTimeout(() => setMessage(null), 5000);
    } finally {
      setSavingCatalogId(null);
    }
  };

  const handleAddPageClick = (accountId) => {
    setSelectedAccountId(accountId);
    setPageId('');
    setPageName('');
    setShowAddPageModal(true);
  };

  const handleCreateCatalogClick = (accountId, businessesFromFetch) => {
    setCreateCatalogAccountId(accountId);
    const businesses = businessesFromFetch ?? catalogData[accountId]?.businesses ?? [];
    setNewCatalogName('');
    setNewCatalogBusinessId(businesses[0]?.id || '');
    setNewCatalogVertical('commerce');
    setShowCreateCatalogModal(true);
  };

  const handleCreateCatalog = async (e) => {
    e.preventDefault();
    if (!createCatalogAccountId || !newCatalogName.trim()) return;
    if (!newCatalogBusinessId.trim()) {
      setMessage({ type: 'error', text: 'Please select a Business' });
      return;
    }
    setCreatingCatalog(true);
    try {
      const response = await fetch(`/api/ad-accounts/${createCatalogAccountId}/catalogs`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: newCatalogName.trim(),
          business_id: newCatalogBusinessId.trim(),
          vertical: newCatalogVertical || 'commerce',
        }),
      });
      const data = await response.json();
      if (response.ok) {
        setMessage({ type: 'success', text: data.message || 'Catalog created and assigned' });
        setTimeout(() => setMessage(null), 4000);
        setShowCreateCatalogModal(false);
        setCreateCatalogAccountId(null);
        setNewCatalogName('');
        setNewCatalogBusinessId('');
        await fetchCatalogs(createCatalogAccountId, true);
        await fetchAdAccounts();
      } else {
        setMessage({ type: 'error', text: data.error || 'Failed to create catalog' });
        setTimeout(() => setMessage(null), 5000);
      }
    } catch (err) {
      setMessage({ type: 'error', text: 'Failed to create catalog' });
      setTimeout(() => setMessage(null), 5000);
    } finally {
      setCreatingCatalog(false);
    }
  };

  const handleAddPage = async (e) => {
    e.preventDefault();
    
    if (!pageId.trim() || !pageName.trim()) {
      setMessage({ type: 'error', text: 'Please enter both Page ID and Page Name' });
      return;
    }

    setAddingPage(true);
    try {
      const response = await fetch(`/api/ad-accounts/${selectedAccountId}/add-page`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          pageId: pageId.trim(),
          pageName: pageName.trim(),
        }),
      });

      const data = await response.json();

      if (response.ok) {
        setMessage({ type: 'success', text: data.message || 'Facebook Page added successfully!' });
        setShowAddPageModal(false);
        setPageId('');
        setPageName('');
        // Refresh ad accounts
        await fetchAdAccounts();
        setTimeout(() => setMessage(null), 5000);
      } else {
        setMessage({ type: 'error', text: data.error || 'Failed to add Facebook Page' });
        setTimeout(() => setMessage(null), 5000);
      }
    } catch (err) {
      console.error('Error adding Facebook Page:', err);
      setMessage({ type: 'error', text: 'An error occurred while adding Facebook Page' });
      setTimeout(() => setMessage(null), 5000);
    } finally {
      setAddingPage(false);
    }
  };

  const handleConnect = async (platform) => {
    try {
      let endpoint;
      switch (platform) {
        case 'google':
          endpoint = '/api/auth/google-ads/connect';
          break;
        case 'meta':
          endpoint = '/api/auth/meta-ads/connect';
          break;
        case 'tiktok':
          endpoint = '/api/auth/tiktok-ads/connect';
          break;
        default:
          return;
      }

      const response = await fetch(endpoint);
      const data = await response.json();

      if (response.ok && data.authUrl) {
        window.location.href = data.authUrl;
      } else {
        alert(data.error || 'Failed to initiate OAuth flow');
      }
    } catch (err) {
      alert('An error occurred');
    }
  };

  const handleDisconnect = async (accountId) => {
    if (!confirm('Are you sure you want to disconnect this account? You will need to reconnect to create campaigns.')) {
      return;
    }

    try {
      const response = await fetch(`/api/ad-accounts?id=${accountId}`, {
        method: 'DELETE',
      });

      const data = await response.json();

      if (response.ok) {
        setMessage({ type: 'success', text: 'Account disconnected successfully!' });
        await fetchAdAccounts();
        setTimeout(() => setMessage(null), 5000);
      } else {
        setMessage({ type: 'error', text: data.error || 'Failed to disconnect account' });
        setTimeout(() => setMessage(null), 5000);
      }
    } catch (err) {
      console.error('Error disconnecting account:', err);
      setMessage({ type: 'error', text: 'An error occurred while disconnecting account' });
      setTimeout(() => setMessage(null), 5000);
    }
  };

  const getPlatformIcon = (platform) => {
    switch (platform) {
      case 'google':
        return '🔵';
      case 'meta':
        return '🔷';
      case 'tiktok':
        return '🎵';
      default:
        return '🔗';
    }
  };

  const getPlatformName = (platform) => {
    switch (platform) {
      case 'google':
        return 'Google Ads';
      case 'meta':
        return 'Meta Ads (Facebook & Instagram)';
      case 'tiktok':
        return 'TikTok Ads';
      default:
        return platform;
    }
  };

  if (loading) {
    return <div className="text-center py-12">Loading connections...</div>;
  }

  const platforms = ['google', 'meta', 'tiktok'];
  const connectedPlatforms = adAccounts.map((acc) => acc.platform);

  return (
    <div>
      <div className="mb-6">
        <h1 className="text-3xl font-bold text-gray-900">Ad Account Connections</h1>
        <p className="text-gray-600 mt-2">Connect your advertising platform accounts</p>
      </div>

      {message && (
        <div
          className={`mb-4 p-4 rounded-lg ${
            message.type === 'success'
              ? 'bg-green-100 border border-green-400 text-green-700'
              : 'bg-red-100 border border-red-400 text-red-700'
          }`}
        >
          {message.text}
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8">
        {platforms.map((platform) => {
          const isConnected = connectedPlatforms.includes(platform);
          const account = adAccounts.find((acc) => acc.platform === platform);

          return (
            <div key={platform} className="bg-white rounded-lg shadow p-6">
              <div className="flex items-center justify-between mb-4">
                <div className="flex items-center">
                  <span className="text-3xl mr-3">{getPlatformIcon(platform)}</span>
                  <div>
                    <h3 className="text-lg font-semibold text-gray-900">
                      {getPlatformName(platform)}
                    </h3>
                    {isConnected && account && (
                      <p className="text-sm text-gray-500">{account.accountName}</p>
                    )}
                  </div>
                </div>
                {isConnected && (
                  <span className="px-2 py-1 text-xs font-medium rounded bg-green-100 text-green-800">
                    Connected
                  </span>
                )}
              </div>

              {isConnected ? (
                <div className="space-y-3">
                  <div className="space-y-2">
                    <p className="text-sm text-gray-600">
                      Account ID: <span className="font-mono">{account.accountId}</span>
                    </p>
                    <p className="text-sm text-gray-600">
                      Connected: {new Date(account.createdAt).toLocaleDateString()}
                    </p>
                    {account.expiresAt && (
                      <p className="text-sm text-gray-600">
                        Expires: {new Date(account.expiresAt).toLocaleDateString()}
                      </p>
                    )}
                  </div>
                  
                  <button
                    onClick={() => handleDisconnect(account._id)}
                    className="w-full bg-red-600 text-white px-4 py-2 rounded-lg hover:bg-red-700 text-sm font-medium"
                  >
                    Disconnect
                  </button>
                  
                  {/* Facebook Pages Section - Only for Meta */}
                  {platform === 'meta' && (
                    <div className="border-t pt-3 mt-3">
                      <div className="flex items-center justify-between mb-2">
                        <h4 className="text-sm font-semibold text-gray-700">Facebook Pages</h4>
                        <button
                          onClick={() => handleAddPageClick(account._id)}
                          className="text-xs text-indigo-600 hover:text-indigo-800 font-medium"
                        >
                          + Add Page
                        </button>
                      </div>
                      {account.facebookPageIds && account.facebookPageIds.length > 0 ? (
                        <div className="space-y-1">
                          {account.facebookPageIds.map((page, idx) => (
                            <div key={idx} className="flex items-center justify-between text-xs bg-gray-50 p-2 rounded">
                              <div>
                                <span className="font-medium text-gray-700">{page.pageName}</span>
                                {page.isPrimary && (
                                  <span className="ml-2 px-1.5 py-0.5 bg-blue-100 text-blue-700 rounded text-xs">
                                    Primary
                                  </span>
                                )}
                              </div>
                              <span className="text-gray-500 font-mono">{page.pageId}</span>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <div className="text-xs text-gray-500 bg-yellow-50 p-2 rounded border border-yellow-200">
                          <p className="mb-1">⚠️ No Facebook Page linked</p>
                          <p className="text-xs">Add a Facebook Page to create Meta Ads campaigns</p>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Product catalog – only for Meta */}
                  {platform === 'meta' && (
                    <div className="border-t pt-3 mt-3">
                      <h4 className="text-sm font-semibold text-gray-700 mb-2">Product catalog</h4>
                      <p className="text-xs text-gray-500 mb-2">Select a catalog for product ads, or create one.</p>
                      <div
                        className="text-xs"
                        onFocus={() => fetchCatalogs(account._id)}
                      >
                        <div className="flex gap-2 mb-1">
                          <select
                            value={catalogData[account._id]?.selectedId ?? account.metaCatalogId ?? ''}
                            onChange={(e) => handleCatalogSelect(account._id, e.target.value || null)}
                            disabled={savingCatalogId === account._id}
                            className="flex-1 px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 text-gray-900 bg-white disabled:opacity-50"
                          >
                            <option value="">
                              {catalogData[account._id]?.loading
                                ? 'Loading catalogs...'
                                : catalogData[account._id]?.error
                                  ? catalogData[account._id].error
                                  : Array.isArray(catalogData[account._id]?.catalogs) && catalogData[account._id].catalogs.length === 0
                                    ? 'No catalogs found'
                                    : 'Select a catalog'}
                            </option>
                            {(catalogData[account._id]?.catalogs || []).map((c) => (
                              <option key={c.id} value={c.id}>
                                {c.name || c.id}
                              </option>
                            ))}
                          </select>
                          <button
                            type="button"
                            onClick={() => fetchCatalogs(account._id, true).then((data) => handleCreateCatalogClick(account._id, data?.businesses))}
                            className="px-3 py-2 whitespace-nowrap rounded-lg border border-indigo-600 text-indigo-600 hover:bg-indigo-50 font-medium"
                          >
                            Create catalog
                          </button>
                        </div>
                        {catalogData[account._id]?.error && (
                          <p className="mt-1 text-red-600">{catalogData[account._id].error}</p>
                        )}
                        {catalogData[account._id]?.permission_hint && (
                          <p className="mt-2 text-xs text-amber-700 bg-amber-50 p-2 rounded border border-amber-200">
                            {catalogData[account._id].permission_hint}
                          </p>
                        )}
                        {(account.metaCatalogId || catalogData[account._id]?.selectedId) && (
                          <p className="mt-1 text-gray-500">
                            Saved: <span className="font-mono">{account.metaCatalogId || catalogData[account._id]?.selectedId}</span>
                          </p>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                <button
                  onClick={() => handleConnect(platform)}
                  className="w-full bg-indigo-600 text-white px-4 py-2 rounded-lg hover:bg-indigo-700"
                >
                  Connect Account
                </button>
              )}
            </div>
          );
        })}
      </div>

      {adAccounts.length > 0 && (
        <div className="bg-white rounded-lg shadow p-6">
          <h2 className="text-xl font-bold text-gray-900 mb-4">Connected Accounts</h2>
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-gray-200">
              <thead className="bg-gray-50">
                <tr>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Platform</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Account Name</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Account ID</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Catalog</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Status</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Connected</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Actions</th>
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-gray-200">
                {adAccounts.map((account) => (
                  <tr key={account._id}>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <span className="px-2 py-1 text-xs font-medium rounded bg-indigo-100 text-indigo-800">
                        {account.platform}
                      </span>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                      {account.accountName}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500 font-mono">
                      {account.accountId}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500 font-mono">
                      {account.platform === 'meta' && (account.metaCatalogId || '—')}
                      {account.platform !== 'meta' && '—'}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <span
                        className={`px-2 py-1 text-xs font-medium rounded ${
                          account.isActive
                            ? 'bg-green-100 text-green-800'
                            : 'bg-red-100 text-red-800'
                        }`}
                      >
                        {account.isActive ? 'Active' : 'Inactive'}
                      </span>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                      {new Date(account.createdAt).toLocaleDateString()}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm">
                      <button
                        onClick={() => handleDisconnect(account._id)}
                        className="text-red-600 hover:text-red-800 font-medium"
                      >
                        Disconnect
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Add Facebook Page Modal */}
      {showAddPageModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg shadow-xl p-6 max-w-md w-full mx-4">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-xl font-bold text-gray-900">Add Facebook Page</h3>
              <button
                onClick={() => {
                  setShowAddPageModal(false);
                  setPageId('');
                  setPageName('');
                }}
                className="text-gray-400 hover:text-gray-600"
              >
                <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>

            <form onSubmit={handleAddPage} className="space-y-4">
              <div>
                <label htmlFor="pageId" className="block text-sm font-medium text-gray-700 mb-1">
                  Facebook Page ID <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  id="pageId"
                  value={pageId}
                  onChange={(e) => setPageId(e.target.value)}
                  placeholder="123456789012345"
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 text-gray-900 placeholder-gray-400 bg-white"
                  required
                />
                <p className="mt-1 text-xs text-gray-500">
                  Find Page ID: Facebook.com → Your Page → Settings → About → Page ID
                </p>
              </div>

              <div>
                <label htmlFor="pageName" className="block text-sm font-medium text-gray-700 mb-1">
                  Page Name <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  id="pageName"
                  value={pageName}
                  onChange={(e) => setPageName(e.target.value)}
                  placeholder="My Business Page"
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 text-gray-900 placeholder-gray-400 bg-white"
                  required
                />
              </div>

              <div className="flex gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setShowAddPageModal(false);
                    setPageId('');
                    setPageName('');
                  }}
                  className="flex-1 px-4 py-2 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50"
                  disabled={addingPage}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="flex-1 px-4 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed"
                  disabled={addingPage}
                >
                  {addingPage ? 'Adding...' : 'Add Page'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Create Product Catalog Modal */}
      {showCreateCatalogModal && createCatalogAccountId && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg shadow-xl p-6 max-w-md w-full mx-4">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-xl font-bold text-gray-900">Create Product Catalog</h3>
              <button
                onClick={() => {
                  setShowCreateCatalogModal(false);
                  setCreateCatalogAccountId(null);
                  setNewCatalogName('');
                  setNewCatalogBusinessId('');
                }}
                className="text-gray-400 hover:text-gray-600"
                disabled={creatingCatalog}
              >
                <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>

            <form onSubmit={handleCreateCatalog} className="space-y-4">
              <div>
                <label htmlFor="catalogName" className="block text-sm font-medium text-gray-700 mb-1">
                  Catalog name <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  id="catalogName"
                  value={newCatalogName}
                  onChange={(e) => setNewCatalogName(e.target.value)}
                  placeholder="e.g. My Store Catalog"
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 text-gray-900 placeholder-gray-400 bg-white"
                  required
                />
              </div>

              <div>
                <label htmlFor="catalogBusiness" className="block text-sm font-medium text-gray-700 mb-1">
                  Business <span className="text-red-500">*</span>
                </label>
                <select
                  id="catalogBusiness"
                  value={newCatalogBusinessId}
                  onChange={(e) => setNewCatalogBusinessId(e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 text-gray-900 bg-white"
                  required
                >
                  <option value="">Select a business</option>
                  {(catalogData[createCatalogAccountId]?.businesses || []).map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name || b.id}
                    </option>
                  ))}
                </select>
                {(catalogData[createCatalogAccountId]?.businesses || []).length === 0 && !catalogData[createCatalogAccountId]?.loading && (
                  <p className="mt-1 text-amber-600 text-xs">No Business Manager found. Add your business in Meta Business Manager and reconnect, or grant business_management permission.</p>
                )}
              </div>

              <div>
                <label htmlFor="catalogVertical" className="block text-sm font-medium text-gray-700 mb-1">
                  Vertical
                </label>
                <select
                  id="catalogVertical"
                  value={newCatalogVertical}
                  onChange={(e) => setNewCatalogVertical(e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 text-gray-900 bg-white"
                >
                  <option value="commerce">Commerce (ecommerce)</option>
                  <option value="travel">Travel</option>
                  <option value="automotive">Automotive</option>
                  <option value="real_estate">Real estate</option>
                </select>
              </div>

              <div className="flex gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setShowCreateCatalogModal(false);
                    setCreateCatalogAccountId(null);
                    setNewCatalogName('');
                    setNewCatalogBusinessId('');
                  }}
                  className="flex-1 px-4 py-2 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50"
                  disabled={creatingCatalog}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="flex-1 px-4 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed"
                  disabled={creatingCatalog || (catalogData[createCatalogAccountId]?.businesses || []).length === 0}
                >
                  {creatingCatalog ? 'Creating...' : 'Create catalog'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

