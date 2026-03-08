'use client';

import { useEffect, useState } from 'react';

export default function AdvertisementsPage() {
  const [metaAccount, setMetaAccount] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [message, setMessage] = useState(null);
  const [products, setProducts] = useState([]);
  const [productsLoading, setProductsLoading] = useState(false);
  const [productsError, setProductsError] = useState('');
  const [showAddForm, setShowAddForm] = useState(false);
  const [addForm, setAddForm] = useState({ name: '', description: '', url: '', image_url: '', price: '' });
  const [adding, setAdding] = useState(false);

  useEffect(() => {
    fetchMetaAccount();
  }, []);

  const fetchMetaAccount = async () => {
    try {
      const res = await fetch('/api/ad-accounts');
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Failed to load ad accounts');
        setLoading(false);
        return;
      }
      const meta = (data.adAccounts || []).find((acc) => acc.platform === 'meta' && acc.metaCatalogId);
      setMetaAccount(meta || null);
      if (!meta) setError('Connect a Meta account and select a catalog in Ad Account Connections.');
    } catch (err) {
      setError('Failed to load ad accounts');
    } finally {
      setLoading(false);
    }
  };

  const loadProducts = async () => {
    if (!metaAccount?.metaCatalogId) return;
    setProductsLoading(true);
    setProductsError('');
    try {
      const res = await fetch(
        `/api/ad-accounts/${metaAccount._id}/catalogs/products?catalog_id=${encodeURIComponent(metaAccount.metaCatalogId)}`
      );
      const data = await res.json();
      if (res.ok) {
        setProducts(data.products || []);
      } else {
        setProductsError(data.error || 'Failed to load products');
      }
    } catch (err) {
      setProductsError('Failed to load products');
    } finally {
      setProductsLoading(false);
    }
  };

  const handleAddProduct = async (e) => {
    e.preventDefault();
    if (!metaAccount?.metaCatalogId) return;
    if (!addForm.name.trim() || !addForm.url.trim() || !addForm.image_url.trim() || addForm.price === '') {
      setMessage({ type: 'error', text: 'Name, URL, image URL, and price are required' });
      setTimeout(() => setMessage(null), 4000);
      return;
    }
    setAdding(true);
    setMessage(null);
    try {
      const res = await fetch(`/api/ad-accounts/${metaAccount._id}/catalogs/products`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          catalog_id: metaAccount.metaCatalogId,
          name: addForm.name.trim(),
          description: addForm.description.trim() || undefined,
          url: addForm.url.trim(),
          image_url: addForm.image_url.trim(),
          price: parseFloat(addForm.price) || 0,
          currency: 'USD',
          availability: 'in stock',
        }),
      });
      const data = await res.json();
      if (res.ok) {
        setMessage({ type: 'success', text: data.message || 'Product added' });
        setShowAddForm(false);
        setAddForm({ name: '', description: '', url: '', image_url: '', price: '' });
        loadProducts();
        setTimeout(() => setMessage(null), 3000);
      } else {
        setMessage({ type: 'error', text: data.error || 'Failed to add product' });
        setTimeout(() => setMessage(null), 5000);
      }
    } catch (err) {
      setMessage({ type: 'error', text: 'Failed to add product' });
      setTimeout(() => setMessage(null), 5000);
    } finally {
      setAdding(false);
    }
  };

  if (loading) {
    return <div className="text-center py-12">Loading...</div>;
  }

  return (
    <div>
      <div className="mb-6">
        <h1 className="text-3xl font-bold text-gray-900">Advertisements</h1>
        <p className="text-gray-600 mt-2">Manage catalog products from your Meta account</p>
      </div>

      {message && (
        <div
          className={`mb-4 p-3 rounded ${
            message.type === 'success'
              ? 'bg-green-100 border border-green-400 text-green-800'
              : 'bg-red-100 border border-red-400 text-red-700'
          }`}
        >
          {message.text}
        </div>
      )}

      {error && (
        <div className="mb-4 p-3 bg-amber-50 border border-amber-200 text-amber-800 rounded">
          {error}
        </div>
      )}

      {metaAccount && (
        <div className="bg-white rounded-lg shadow p-6">
          <div className="flex flex-wrap items-center gap-3 mb-4">
            <button
              type="button"
              onClick={loadProducts}
              disabled={productsLoading}
              className="bg-indigo-600 text-white px-4 py-2 rounded-lg hover:bg-indigo-700 disabled:opacity-50"
            >
              {productsLoading ? 'Loading…' : 'Load products'}
            </button>
            <button
              type="button"
              onClick={() => { setShowAddForm(!showAddForm); if (showAddForm) setAddForm({ name: '', description: '', url: '', image_url: '', price: '' }); }}
              className="border border-indigo-600 text-indigo-600 px-4 py-2 rounded-lg hover:bg-indigo-50"
            >
              {showAddForm ? 'Cancel' : '+ Add product'}
            </button>
          </div>

          {showAddForm && (
            <form onSubmit={handleAddProduct} className="mb-6 p-4 bg-gray-50 rounded-lg space-y-3">
              <input
                type="text"
                placeholder="Product name *"
                value={addForm.name}
                onChange={(e) => setAddForm((p) => ({ ...p, name: e.target.value }))}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg text-gray-900"
                required
              />
              <input
                type="text"
                placeholder="Product URL *"
                value={addForm.url}
                onChange={(e) => setAddForm((p) => ({ ...p, url: e.target.value }))}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg text-gray-900"
                required
              />
              <input
                type="text"
                placeholder="Image URL *"
                value={addForm.image_url}
                onChange={(e) => setAddForm((p) => ({ ...p, image_url: e.target.value }))}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg text-gray-900"
                required
              />
              <input
                type="number"
                step="0.01"
                placeholder="Price *"
                value={addForm.price}
                onChange={(e) => setAddForm((p) => ({ ...p, price: e.target.value }))}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg text-gray-900"
                required
              />
              <textarea
                placeholder="Description"
                value={addForm.description}
                onChange={(e) => setAddForm((p) => ({ ...p, description: e.target.value }))}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg text-gray-900"
                rows={2}
              />
              <button
                type="submit"
                disabled={adding}
                className="px-4 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 disabled:opacity-50"
              >
                {adding ? 'Adding…' : 'Add product'}
              </button>
            </form>
          )}

          {productsError && <p className="text-red-600 text-sm mb-2">{productsError}</p>}

          {products.length === 0 && !productsLoading && (
            <p className="text-gray-500 text-sm">Click “Load products” to fetch products from your Meta catalog.</p>
          )}

          {products.length > 0 && (
            <div className="border-t pt-6">
              <h3 className="text-sm font-semibold text-gray-700 mb-4">Products ({products.length})</h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                {products.map((p) => (
                  <div
                    key={p.id}
                    className="rounded-xl border border-gray-200 bg-white shadow-sm overflow-hidden hover:shadow-md transition-shadow"
                  >
                    <div className="aspect-square bg-gray-100 relative overflow-hidden">
                      {p.image_url ? (
                        <img
                          src={p.image_url}
                          alt={p.name || p.description || 'Product'}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center text-gray-400 text-sm">
                          No image
                        </div>
                      )}
                      {p.availability && (
                        <span
                          className={`absolute top-2 right-2 px-2 py-0.5 rounded text-xs font-medium ${
                            p.availability.toLowerCase() === 'in stock'
                              ? 'bg-green-100 text-green-800'
                              : 'bg-gray-100 text-gray-600'
                          }`}
                        >
                          {p.availability}
                        </span>
                      )}
                    </div>
                    <div className="p-3">
                      <h4 className="font-semibold text-gray-900 truncate" title={p.name || p.description}>
                        {p.name || p.description || p.retailer_id || p.id}
                      </h4>
                      {p.description && p.description !== (p.name || '') && (
                        <p className="text-gray-500 text-xs mt-1 line-clamp-2">{p.description}</p>
                      )}
                      {p.price && (
                        <p className="text-gray-900 font-medium mt-2">{p.price}</p>
                      )}
                      {p.url && (
                        <a
                          href={p.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-block mt-2 text-xs text-blue-600 hover:underline truncate max-w-full"
                        >
                          View product →
                        </a>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
