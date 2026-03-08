'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';

export default function NewCampaignPage() {
  const today = () => new Date().toISOString().slice(0, 10);
  const [formData, setFormData] = useState({
    name: '',
    metaCatalogId: '',
    metaProductRetailerId: '',
    metaProductId: '', // Meta's product id (for fallback product set when retailer_id set already exists)
    catalogLandingUrl: '',
    objective: 'conversions',
    budget: {
      daily: '10',
      budgetType: 'daily',
      currency: 'USD',
    },
    targetAudience: {
      ageMin: 18,
      ageMax: 65,
      locations: ['US'],
    },
    startDate: today(),
    endDate: '',
  });
  const [metaAccounts, setMetaAccounts] = useState([]);
  const [products, setProducts] = useState([]);
  const [productsLoading, setProductsLoading] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const router = useRouter();

  useEffect(() => {
    fetch('/api/ad-accounts')
      .then((r) => r.json())
      .then((data) => {
        const meta = (data.adAccounts || []).filter((acc) => acc.platform === 'meta' && acc.metaCatalogId);
        setMetaAccounts(meta);
        if (meta.length === 1 && !formData.metaCatalogId) {
          setFormData((prev) => ({ ...prev, metaCatalogId: meta[0].metaCatalogId }));
        }
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!formData.metaCatalogId) {
      setProducts([]);
      return;
    }
    const meta = metaAccounts.find((m) => m.metaCatalogId === formData.metaCatalogId);
    if (!meta?._id) return;
    setProductsLoading(true);
    fetch(
      `/api/ad-accounts/${meta._id}/catalogs/products?catalog_id=${encodeURIComponent(formData.metaCatalogId)}`
    )
      .then((r) => r.json())
      .then((data) => {
        setProducts(data.products || []);
      })
      .catch(() => setProducts([]))
      .finally(() => setProductsLoading(false));
  }, [formData.metaCatalogId, metaAccounts]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    const meta = metaAccounts.find((m) => m.metaCatalogId === formData.metaCatalogId);
    if (!meta) {
      setError('Select a Meta ad account with a catalog');
      setLoading(false);
      return;
    }
    if (!formData.metaProductRetailerId) {
      setError('Select a product from your catalog');
      setLoading(false);
      return;
    }
    const selectedProduct = products.find(
      (p) => p.retailer_id === formData.metaProductRetailerId || p.id === formData.metaProductRetailerId
    );
    try {
      const response = await fetch(`/api/ad-accounts/${meta._id}/campaigns`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: formData.name,
          metaCatalogId: formData.metaCatalogId,
          metaProductRetailerId: formData.metaProductRetailerId,
          metaProductId: selectedProduct?.id || formData.metaProductId || undefined,
          catalogLandingUrl: formData.catalogLandingUrl || undefined,
          budget: {
            daily: parseFloat(formData.budget.daily) || 10,
          },
          targetAudience: formData.targetAudience,
          startDate: formData.startDate,
          endDate: formData.endDate || undefined,
        }),
      });
      const data = await response.json();
      if (!response.ok) {
        setError(data.error || 'Failed to create campaign');
        setLoading(false);
        return;
      }
      router.push('/dashboard/campaigns');
    } catch (err) {
      setError('An error occurred. Please try again.');
      setLoading(false);
    }
  };

  const handleChange = (e) => {
    const { name, value } = e.target;
    if (name.startsWith('budget.')) {
      const key = name.split('.')[1];
      setFormData((prev) => ({
        ...prev,
        budget: { ...prev.budget, [key]: value },
      }));
      return;
    }
    if (name.startsWith('targetAudience.')) {
      const key = name.split('.')[1];
      setFormData((prev) => ({
        ...prev,
        targetAudience: { ...prev.targetAudience, [key]: value },
      }));
      return;
    }
    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  const selectedProduct = products.find((p) => p.retailer_id === formData.metaProductRetailerId || p.id === formData.metaProductRetailerId);

  return (
    <div>
      <div className="mb-6">
        <h1 className="text-3xl font-bold text-gray-900">Create Meta catalog campaign</h1>
        <p className="text-gray-600 mt-2">Promote a single product from your Meta catalog as an ad on Facebook &amp; Instagram</p>
      </div>

      <div className="bg-white rounded-lg shadow p-6">
        {error && (
          <div className="mb-4 p-3 bg-red-100 border border-red-400 text-red-700 rounded">
            {error}
          </div>
        )}

        {metaAccounts.length === 0 && (
          <div className="mb-4 p-3 bg-amber-50 border border-amber-200 text-amber-800 rounded">
            Connect a Meta account and select a catalog in{' '}
            <a href="/dashboard/connections" className="underline font-medium">Connections</a> before creating a campaign.
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-6">
          <div>
            <label htmlFor="name" className="block text-sm font-medium text-gray-700 mb-2">Campaign name *</label>
            <input
              id="name"
              name="name"
              type="text"
              value={formData.name}
              onChange={handleChange}
              required
              className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-transparent text-gray-900"
              placeholder="e.g. Summer watch sale"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">Meta ad account & catalog *</label>
            <select
              name="metaCatalogId"
              value={formData.metaCatalogId}
              onChange={handleChange}
              required
              className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-transparent text-gray-900"
            >
              <option value="">Select catalog</option>
              {metaAccounts.map((acc) => (
                <option key={acc._id} value={acc.metaCatalogId}>
                  {acc.accountName || acc.accountId} (catalog)
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">Product to promote *</label>
            {productsLoading ? (
              <p className="text-gray-500 text-sm">Loading products…</p>
            ) : (
              <select
                name="metaProductRetailerId"
                value={formData.metaProductRetailerId}
                onChange={(e) => {
                  const id = e.target.value;
                  const p = products.find((x) => x.retailer_id === id || x.id === id);
                  setFormData((prev) => ({
                    ...prev,
                    metaProductRetailerId: id,
                    metaProductId: p?.id ? String(p.id) : '',
                    catalogLandingUrl: p?.url || prev.catalogLandingUrl,
                  }));
                }}
                required
                className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-transparent text-gray-900"
              >
                <option value="">Select product</option>
                {products.map((p) => (
                  <option key={p.id} value={p.retailer_id || p.id}>
                    {p.name || p.description || p.retailer_id} — {p.price}
                  </option>
                ))}
              </select>
            )}
            {selectedProduct?.url && (
              <p className="mt-1 text-xs text-gray-500">
                Landing URL: {selectedProduct.url}
              </p>
            )}
          </div>

          <div>
            <label htmlFor="catalogLandingUrl" className="block text-sm font-medium text-gray-700 mb-2">Landing page URL (optional)</label>
            <input
              id="catalogLandingUrl"
              name="catalogLandingUrl"
              type="url"
              value={formData.catalogLandingUrl}
              onChange={handleChange}
              className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-transparent text-gray-900"
              placeholder="https://yoursite.com/shop"
            />
          </div>

          <div>
            <label htmlFor="objective" className="block text-sm font-medium text-gray-700 mb-2">Objective *</label>
            <select
              id="objective"
              name="objective"
              value={formData.objective}
              onChange={handleChange}
              required
              className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-transparent text-gray-900"
            >
              <option value="conversions">Conversions (Sales)</option>
              <option value="traffic">Traffic</option>
            </select>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">Daily budget ($) *</label>
            <input
              name="budget.daily"
              type="number"
              step="0.01"
              min="1"
              value={formData.budget.daily}
              onChange={handleChange}
              required
              className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-transparent text-gray-900"
              placeholder="10"
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div>
              <label htmlFor="startDate" className="block text-sm font-medium text-gray-700 mb-2">Start date *</label>
              <input
                id="startDate"
                name="startDate"
                type="date"
                value={formData.startDate}
                onChange={handleChange}
                required
                className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-transparent text-gray-900"
              />
            </div>
            <div>
              <label htmlFor="endDate" className="block text-sm font-medium text-gray-700 mb-2">End date (optional)</label>
              <input
                id="endDate"
                name="endDate"
                type="date"
                value={formData.endDate}
                onChange={handleChange}
                min={formData.startDate}
                className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-transparent text-gray-900"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div>
              <label htmlFor="targetAudience.ageMin" className="block text-sm font-medium text-gray-700 mb-2">Age min</label>
              <input
                id="targetAudience.ageMin"
                name="targetAudience.ageMin"
                type="number"
                min="18"
                max="65"
                value={formData.targetAudience.ageMin}
                onChange={handleChange}
                className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-transparent text-gray-900"
              />
            </div>
            <div>
              <label htmlFor="targetAudience.ageMax" className="block text-sm font-medium text-gray-700 mb-2">Age max</label>
              <input
                id="targetAudience.ageMax"
                name="targetAudience.ageMax"
                type="number"
                min="18"
                max="65"
                value={formData.targetAudience.ageMax}
                onChange={handleChange}
                className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-transparent text-gray-900"
              />
            </div>
          </div>

          <div className="flex gap-4">
            <button
              type="submit"
              disabled={loading || metaAccounts.length === 0}
              className="bg-indigo-600 text-white px-6 py-2 rounded-lg hover:bg-indigo-700 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:ring-offset-2 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {loading ? 'Creating…' : 'Create campaign'}
            </button>
            <button
              type="button"
              onClick={() => router.back()}
              className="bg-gray-200 text-gray-700 px-6 py-2 rounded-lg hover:bg-gray-300"
            >
              Cancel
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
