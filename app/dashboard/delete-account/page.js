'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';

export default function DeleteAccountPage() {
  const [password, setPassword] = useState('');
  const [confirmText, setConfirmText] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const router = useRouter();

  const handleDelete = async (e) => {
    e.preventDefault();
    setError('');

    // First confirmation step
    if (!showConfirm) {
      if (confirmText.toLowerCase() !== 'delete') {
        setError('Please type "DELETE" to confirm');
        return;
      }
      setShowConfirm(true);
      return;
    }

    // Final deletion step
    if (!password) {
      setError('Please enter your password to confirm deletion');
      return;
    }

    setLoading(true);

    try {
      const response = await fetch('/api/user/delete-account', {
        method: 'DELETE',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ password }),
      });

      const data = await response.json();

      if (!response.ok) {
        setError(data.error || 'Failed to delete account');
        setLoading(false);
        return;
      }

      // Account deleted successfully, redirect to login
      router.push('/login?deleted=true');
    } catch (err) {
      setError('An error occurred. Please try again.');
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 to-indigo-100 py-12 px-4">
      <div className="max-w-2xl mx-auto bg-white rounded-lg shadow-xl p-8 md:p-12">
        <div className="mb-8">
          <Link 
            href="/dashboard" 
            className="text-indigo-600 hover:text-indigo-700 text-sm font-medium mb-4 inline-block"
          >
            ← Back to Dashboard
          </Link>
          <h1 className="text-3xl font-bold text-red-600 mb-2">Delete Account</h1>
          <p className="text-gray-600">Permanently delete your account and all associated data</p>
        </div>

        <div className="bg-red-50 border-l-4 border-red-500 p-4 mb-6">
          <div className="flex">
            <div className="flex-shrink-0">
              <svg className="h-5 w-5 text-red-400" viewBox="0 0 20 20" fill="currentColor">
                <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zM8.707 7.293a1 1 0 00-1.414 1.414L8.586 10l-1.293 1.293a1 1 0 101.414 1.414L10 11.414l1.293 1.293a1 1 0 001.414-1.414L11.414 10l1.293-1.293a1 1 0 00-1.414-1.414L10 8.586 8.707 7.293z" clipRule="evenodd" />
              </svg>
            </div>
            <div className="ml-3">
              <h3 className="text-sm font-medium text-red-800">Warning: This action cannot be undone</h3>
              <div className="mt-2 text-sm text-red-700">
                <p>Deleting your account will permanently remove:</p>
                <ul className="list-disc list-inside mt-2 space-y-1">
                  <li>Your user profile and account information</li>
                  <li>All connected advertising platform accounts</li>
                  <li>All advertisements you created</li>
                  <li>All campaigns and their data</li>
                  <li>All analytics and performance data</li>
                  <li>All preferences and settings</li>
                </ul>
              </div>
            </div>
          </div>
        </div>

        {error && (
          <div className="mb-6 p-4 bg-red-100 border border-red-400 text-red-700 rounded-lg">
            {error}
          </div>
        )}

        <form onSubmit={handleDelete} className="space-y-6">
          {!showConfirm ? (
            <>
              <div>
                <label htmlFor="confirmText" className="block text-sm font-medium text-gray-700 mb-2">
                  Type <strong className="text-red-600">DELETE</strong> to confirm *
                </label>
                <input
                  id="confirmText"
                  name="confirmText"
                  type="text"
                  value={confirmText}
                  onChange={(e) => setConfirmText(e.target.value)}
                  required
                  className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-red-500 focus:border-transparent text-gray-900"
                  placeholder="Type DELETE"
                />
              </div>

              <button
                type="submit"
                className="w-full bg-red-600 text-white py-3 px-4 rounded-lg hover:bg-red-700 focus:outline-none focus:ring-2 focus:ring-red-500 focus:ring-offset-2 transition-colors font-medium"
              >
                Continue to Final Confirmation
              </button>
            </>
          ) : (
            <>
              <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-4">
                <p className="text-sm text-yellow-800">
                  <strong>Final Step:</strong> Please enter your password to permanently delete your account.
                </p>
              </div>

              <div>
                <label htmlFor="password" className="block text-sm font-medium text-gray-700 mb-2">
                  Enter Your Password *
                </label>
                <input
                  id="password"
                  name="password"
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-red-500 focus:border-transparent text-gray-900"
                  placeholder="••••••••"
                />
              </div>

              <div className="flex gap-4">
                <button
                  type="button"
                  onClick={() => {
                    setShowConfirm(false);
                    setPassword('');
                    setConfirmText('');
                    setError('');
                  }}
                  className="flex-1 bg-gray-200 text-gray-800 py-3 px-4 rounded-lg hover:bg-gray-300 focus:outline-none focus:ring-2 focus:ring-gray-500 focus:ring-offset-2 transition-colors font-medium"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={loading}
                  className="flex-1 bg-red-600 text-white py-3 px-4 rounded-lg hover:bg-red-700 focus:outline-none focus:ring-2 focus:ring-red-500 focus:ring-offset-2 disabled:opacity-50 disabled:cursor-not-allowed transition-colors font-medium"
                >
                  {loading ? 'Deleting Account...' : 'Permanently Delete Account'}
                </button>
              </div>
            </>
          )}
        </form>

        <div className="mt-8 pt-6 border-t border-gray-200">
          <p className="text-sm text-gray-600 text-center">
            Need help?{' '}
            <Link href="/privacy" className="text-indigo-600 hover:text-indigo-700 underline">
              Review our Privacy Policy
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
