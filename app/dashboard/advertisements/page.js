'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';

export default function AdvertisementsPage() {
  const [advertisements, setAdvertisements] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [metaAccountsWithCatalog, setMetaAccountsWithCatalog] = useState([]);
  const [addingToCatalogId, setAddingToCatalogId] = useState(null);
  const [catalogMessage, setCatalogMessage] = useState(null);

  useEffect(() => {
    fetchAdvertisements();
    fetchMetaAccountsWithCatalog();
  }, []);

  const fetchMetaAccountsWithCatalog = async () => {
    try {
      const res = await fetch('/api/ad-accounts');
      const data = await res.json();
      if (res.ok && Array.isArray(data.adAccounts)) {
        const meta = data.adAccounts.filter(
          (acc) => acc.platform === 'meta' && acc.metaCatalogId
        );
        setMetaAccountsWithCatalog(meta);
      }
    } catch (_) {}
  };

  const fetchAdvertisements = async () => {
    try {
      const response = await fetch('/api/advertisements');
      const data = await response.json();

      if (!response.ok) {
        setError(data.error || 'Failed to fetch advertisements');
        return;
      }

      setAdvertisements(data.advertisements || []);
    } catch (err) {
      setError('An error occurred');
    } finally {
      setLoading(false);
    }
  };

  const handleAddToMetaCatalog = async (ad) => {
    const account = metaAccountsWithCatalog[0];
    if (!account?.metaCatalogId) {
      setCatalogMessage({ type: 'error', text: 'Connect a Meta account and select a catalog in Dashboard → Connections.' });
      setTimeout(() => setCatalogMessage(null), 5000);
      return;
    }
    setAddingToCatalogId(ad._id);
    setCatalogMessage(null);
    try {
      const res = await fetch(`/api/ad-accounts/${account._id}/catalogs/products`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          catalog_id: account.metaCatalogId,
          advertisement_id: ad._id,
        }),
      });
      const data = await res.json();
      if (res.ok) {
        setCatalogMessage({ type: 'success', text: data.message || 'Product added to Meta catalog' });
        setTimeout(() => setCatalogMessage(null), 4000);
      } else {
        setCatalogMessage({ type: 'error', text: data.error || 'Failed to add to catalog' });
        setTimeout(() => setCatalogMessage(null), 5000);
      }
    } catch (err) {
      setCatalogMessage({ type: 'error', text: 'Failed to add to catalog' });
      setTimeout(() => setCatalogMessage(null), 5000);
    } finally {
      setAddingToCatalogId(null);
    }
  };

  const handleDelete = async (id) => {
    if (!confirm('Are you sure you want to delete this advertisement?')) {
      return;
    }

    try {
      const response = await fetch(`/api/advertisements/${id}`, {
        method: 'DELETE',
      });

      if (!response.ok) {
        alert('Failed to delete advertisement');
        return;
      }

      fetchAdvertisements();
    } catch (err) {
      alert('An error occurred');
    }
  };

  if (loading) {
    return <div className="text-center py-12">Loading advertisements...</div>;
  }

  return (
    <div>
      <div className="flex justify-between items-center mb-6">
        <div>
          <h1 className="text-3xl font-bold text-gray-900">Advertisements</h1>
          <p className="text-gray-600 mt-2">Manage your advertising content</p>
        </div>
        <Link
          href="/dashboard/advertisements/new"
          className="bg-indigo-600 text-white px-4 py-2 rounded-lg hover:bg-indigo-700"
        >
          + New Advertisement
        </Link>
      </div>

      {error && (
        <div className="mb-4 p-3 bg-red-100 border border-red-400 text-red-700 rounded">
          {error}
        </div>
      )}

      {catalogMessage && (
        <div
          className={`mb-4 p-3 rounded ${
            catalogMessage.type === 'success'
              ? 'bg-green-100 border border-green-400 text-green-800'
              : 'bg-red-100 border border-red-400 text-red-700'
          }`}
        >
          {catalogMessage.text}
        </div>
      )}

      {advertisements.length === 0 ? (
        <div className="bg-white rounded-lg shadow p-12 text-center">
          <p className="text-gray-600 mb-4">No advertisements yet</p>
          <Link
            href="/dashboard/advertisements/new"
            className="text-indigo-600 hover:text-indigo-700 font-medium"
          >
            Create your first advertisement →
          </Link>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {advertisements.map((ad) => (
            <div key={ad._id} className="bg-white rounded-lg shadow p-6">
              <div className="flex justify-between items-start mb-4">
                <h3 className="text-lg font-semibold text-gray-900">{ad.title}</h3>
                <span
                  className={`px-2 py-1 text-xs rounded ${
                    ad.status === 'active'
                      ? 'bg-green-100 text-green-800'
                      : 'bg-gray-100 text-gray-800'
                  }`}
                >
                  {ad.status}
                </span>
              </div>
              <p className="text-gray-600 text-sm mb-4 line-clamp-2">{ad.description}</p>
              <div className="flex items-center justify-between">
                <a
                  href={ad.destinationUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-indigo-600 hover:text-indigo-700 text-sm"
                >
                  View URL →
                </a>
                <div className="flex flex-wrap gap-2 items-center">
                  {metaAccountsWithCatalog.length > 0 && (
                    <button
                      type="button"
                      onClick={() => handleAddToMetaCatalog(ad)}
                      disabled={addingToCatalogId === ad._id || !ad.images?.length || !ad.destinationUrl}
                      className="text-indigo-600 hover:text-indigo-800 text-sm disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      {addingToCatalogId === ad._id ? 'Adding…' : 'Add to Meta catalog'}
                    </button>
                  )}
                  <Link
                    href={`/dashboard/advertisements/${ad._id}/edit`}
                    className="text-gray-600 hover:text-gray-900 text-sm"
                  >
                    Edit
                  </Link>
                  <button
                    onClick={() => handleDelete(ad._id)}
                    className="text-red-600 hover:text-red-700 text-sm"
                  >
                    Delete
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

