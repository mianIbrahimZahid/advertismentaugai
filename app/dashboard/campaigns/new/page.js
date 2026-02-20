'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';

export default function NewCampaignPage() {
  const [formData, setFormData] = useState({
    name: '',
    advertisement: '',
    platforms: [], // New: array of selected platforms
    adAccounts: [], // New: array of { platform, adAccount }
    adAccount: '', // Legacy
    platform: '', // Legacy
    objective: '',
    budget: {
      daily: '',
      lifetime: '',
      budgetType: 'daily',
      currency: 'USD',
    },
    targetAudience: {
      locations: [],
      ageMin: 18,
      ageMax: 65,
      interests: [],
      genders: [],
    },
    startDate: '',
    endDate: '',
  });
  const [advertisements, setAdvertisements] = useState([]);
  const [adAccounts, setAdAccounts] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const router = useRouter();

  useEffect(() => {
    fetchData();
  }, []);

  const fetchData = async () => {
    try {
      const [adsRes, accountsRes] = await Promise.all([
        fetch('/api/advertisements'),
        fetch('/api/ad-accounts'),
      ]);

      const [adsData, accountsData] = await Promise.all([
        adsRes.json(),
        accountsRes.json(),
      ]);

      if (adsRes.ok) {
        setAdvertisements(adsData.advertisements || []);
      }

      if (accountsRes.ok) {
        setAdAccounts(accountsData.adAccounts || []);
      }
    } catch (err) {
      console.error('Error fetching data:', err);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      const response = await fetch('/api/campaigns', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          name: formData.name,
          advertisement: formData.advertisement,
          platforms: formData.platforms,
          adAccounts: formData.adAccounts,
          objective: formData.objective,
          budget: {
            ...formData.budget,
            daily: formData.budget.budgetType === 'daily' ? parseFloat(formData.budget.daily) : undefined,
            lifetime: formData.budget.budgetType === 'lifetime' ? parseFloat(formData.budget.lifetime) : undefined,
          },
          targetAudience: formData.targetAudience,
          startDate: formData.startDate,
          endDate: formData.endDate,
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
      const budgetKey = name.split('.')[1];
      setFormData({
        ...formData,
        budget: {
          ...formData.budget,
          [budgetKey]: value,
        },
      });
    } else if (name.startsWith('targetAudience.')) {
      const audienceKey = name.split('.')[1];
      setFormData({
        ...formData,
        targetAudience: {
          ...formData.targetAudience,
          [audienceKey]: value,
        },
      });
    } else {
      setFormData({
        ...formData,
        [name]: value,
      });
    }
  };

  // Get recommended platforms based on selected advertisement
  const [recommendedPlatforms, setRecommendedPlatforms] = useState({ recommended: [], notRecommended: [] });
  
  useEffect(() => {
    if (formData.advertisement) {
      const selectedAd = advertisements.find((ad) => ad._id === formData.advertisement);
      if (selectedAd) {
        const hasVideo = selectedAd.videos && selectedAd.videos.length > 0;
        const hasImages = selectedAd.images && selectedAd.images.length > 0;
        
        const recommended = [];
        const notRecommended = [];
        
        if (hasVideo) {
          recommended.push('youtube', 'tiktok');
        } else {
          notRecommended.push({ platform: 'youtube', reason: 'Video required' });
          notRecommended.push({ platform: 'tiktok', reason: 'Video required' });
        }
        
        if (hasImages) {
          recommended.push('google', 'meta');
        } else {
          notRecommended.push({ platform: 'google', reason: 'Image required' });
          notRecommended.push({ platform: 'meta', reason: 'Image required' });
        }
        
        setRecommendedPlatforms({ recommended, notRecommended });
      }
    }
  }, [formData.advertisement, advertisements]);

  const handlePlatformToggle = (platform) => {
    const currentPlatforms = formData.platforms || [];
    if (currentPlatforms.includes(platform)) {
      setFormData({
        ...formData,
        platforms: currentPlatforms.filter((p) => p !== platform),
        adAccounts: formData.adAccounts.filter((acc) => acc.platform !== platform),
      });
    } else {
      // Find ad account for this platform
      const platformAccount = adAccounts.find(
        (acc) => acc.platform === platform || (platform === 'youtube' && acc.platform === 'google')
      );
      
      setFormData({
        ...formData,
        platforms: [...currentPlatforms, platform],
        adAccounts: platformAccount
          ? [...formData.adAccounts, { platform, adAccount: platformAccount._id }]
          : formData.adAccounts,
      });
    }
  };

  return (
    <div>
      <div className="mb-6">
        <h1 className="text-3xl font-bold text-gray-900">Create Campaign</h1>
        <p className="text-gray-600 mt-2">Set up a new advertising campaign</p>
      </div>

      <div className="bg-white rounded-lg shadow p-6">
        {error && (
          <div className="mb-4 p-3 bg-red-100 border border-red-400 text-red-700 rounded">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-6">
          <div>
            <label htmlFor="name" className="block text-sm font-medium text-gray-700 mb-2">
              Campaign Name *
            </label>
            <input
              id="name"
              name="name"
              type="text"
              value={formData.name}
              onChange={handleChange}
              required
              className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-transparent text-gray-900"
              placeholder="Enter campaign name"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Platforms * (Select one or more)
            </label>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              {['google', 'youtube', 'meta', 'tiktok'].map((platform) => {
                const isSelected = formData.platforms.includes(platform);
                const isRecommended = recommendedPlatforms.recommended.includes(platform);
                const notRecommended = recommendedPlatforms.notRecommended.find(
                  (nr) => nr.platform === platform
                );
                const hasAccount = adAccounts.some(
                  (acc) => acc.platform === platform || (platform === 'youtube' && acc.platform === 'google')
                );

                return (
                  <div
                    key={platform}
                    className={`relative border-2 rounded-lg p-4 cursor-pointer transition-all ${
                      isSelected
                        ? 'border-indigo-500 bg-indigo-50'
                        : 'border-gray-200 hover:border-gray-300'
                    } ${
                      !hasAccount ? 'opacity-50 cursor-not-allowed' : ''
                    }`}
                    onClick={() => hasAccount && handlePlatformToggle(platform)}
                  >
                    <div className="flex items-center">
                      <input
                        type="checkbox"
                        checked={isSelected}
                        onChange={() => {}}
                        disabled={!hasAccount}
                        className="mr-2"
                      />
                      <div>
                        <div className="font-medium text-gray-900 capitalize">
                          {platform === 'meta' ? 'Meta (FB/IG)' : platform}
                        </div>
                        {notRecommended && (
                          <div className="text-xs text-red-600 mt-1">
                            {notRecommended.reason}
                          </div>
                        )}
                        {!hasAccount && (
                          <div className="text-xs text-gray-500 mt-1">
                            <a
                              href="/dashboard/connections"
                              className="text-indigo-600 hover:text-indigo-800 underline"
                              onClick={(e) => {
                                e.stopPropagation();
                              }}
                            >
                              Connect account
                            </a>
                          </div>
                        )}
                      </div>
                    </div>
                    {isRecommended && !isSelected && (
                      <div className="absolute top-2 right-2 text-xs text-green-600">
                        ✓ Recommended
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
            {formData.platforms.length === 0 && (
              <p className="mt-2 text-sm text-red-600">
                Please select at least one platform
              </p>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div>
              <label htmlFor="advertisement" className="block text-sm font-medium text-gray-700 mb-2">
                Advertisement *
              </label>
              <select
                id="advertisement"
                name="advertisement"
                value={formData.advertisement}
                onChange={handleChange}
                required
                className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-transparent text-gray-900"
              >
                <option value="">Select advertisement</option>
                {advertisements.map((ad) => (
                  <option key={ad._id} value={ad._id}>
                    {ad.title}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="objective" className="block text-sm font-medium text-gray-700 mb-2">
                Objective *
              </label>
              <select
                id="objective"
                name="objective"
                value={formData.objective}
                onChange={handleChange}
                required
                className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-transparent text-gray-900"
              >
                <option value="">Select objective</option>
                <option value="traffic">Traffic</option>
                <option value="conversions">Conversions</option>
                <option value="awareness">Awareness</option>
                <option value="engagement">Engagement</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">Budget Type *</label>
            <div className="flex gap-4">
              <label className="flex items-center">
                <input
                  type="radio"
                  name="budget.budgetType"
                  value="daily"
                  checked={formData.budget.budgetType === 'daily'}
                  onChange={handleChange}
                  className="mr-2"
                />
                Daily Budget
              </label>
              <label className="flex items-center">
                <input
                  type="radio"
                  name="budget.budgetType"
                  value="lifetime"
                  checked={formData.budget.budgetType === 'lifetime'}
                  onChange={handleChange}
                  className="mr-2"
                />
                Lifetime Budget
              </label>
            </div>
          </div>

          <div>
            <label
              htmlFor={formData.budget.budgetType === 'daily' ? 'budget.daily' : 'budget.lifetime'}
              className="block text-sm font-medium text-gray-700 mb-2"
            >
              {formData.budget.budgetType === 'daily' ? 'Daily' : 'Lifetime'} Budget ($) *
            </label>
            <input
              id={formData.budget.budgetType === 'daily' ? 'budget.daily' : 'budget.lifetime'}
              name={formData.budget.budgetType === 'daily' ? 'budget.daily' : 'budget.lifetime'}
              type="number"
              step="0.01"
              min="0"
              value={formData.budget.budgetType === 'daily' ? formData.budget.daily : formData.budget.lifetime}
              onChange={handleChange}
              required
              className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-transparent text-gray-900"
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div>
              <label htmlFor="startDate" className="block text-sm font-medium text-gray-700 mb-2">
                Start Date *
              </label>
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
              <label htmlFor="endDate" className="block text-sm font-medium text-gray-700 mb-2">
                End Date (Optional)
              </label>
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
              <label htmlFor="targetAudience.ageMin" className="block text-sm font-medium text-gray-700 mb-2">
                Minimum Age
              </label>
              <input
                id="targetAudience.ageMin"
                name="targetAudience.ageMin"
                type="number"
                min="13"
                max="65"
                value={formData.targetAudience.ageMin}
                onChange={handleChange}
                className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-transparent text-gray-900"
              />
            </div>

            <div>
              <label htmlFor="targetAudience.ageMax" className="block text-sm font-medium text-gray-700 mb-2">
                Maximum Age
              </label>
              <input
                id="targetAudience.ageMax"
                name="targetAudience.ageMax"
                type="number"
                min="13"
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
              disabled={loading}
              className="bg-indigo-600 text-white px-6 py-2 rounded-lg hover:bg-indigo-700 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:ring-offset-2 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {loading ? 'Creating...' : 'Create Campaign'}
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

