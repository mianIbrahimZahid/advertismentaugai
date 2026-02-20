/**
 * Secure OAuth state payload
 * Replaces plain userId with encrypted state containing userId, timestamp, nonce.
 * Used to prevent CSRF and state tampering in OAuth callbacks.
 */

import crypto from 'crypto';
import { encrypt, decrypt } from './encryption.js';

/** State validity window in milliseconds (10 minutes) */
const STATE_TTL_MS = 10 * 60 * 1000;

/**
 * Create an encrypted state payload for OAuth redirect
 * @param {string} userId - User ID to associate with the OAuth flow
 * @returns {string} Encrypted state string to pass as OAuth state param
 */
export function createOAuthState(userId) {
  const payload = {
    userId: String(userId),
    timestamp: Date.now(),
    nonce: crypto.randomBytes(16).toString('hex'),
  };
  const json = JSON.stringify(payload);
  return encrypt(json);
}

/**
 * Parse and validate OAuth state from callback
 * Verifies integrity (decrypt), expiry, and required fields
 * @param {string} encryptedState - Raw state from OAuth callback query
 * @returns {{ userId: string }} Decoded and validated payload
 * @throws {Error} If state is missing, tampered, expired, or invalid
 */
export function parseAndValidateOAuthState(encryptedState) {
  if (!encryptedState || typeof encryptedState !== 'string') {
    throw new Error('OAuth state is missing or invalid.');
  }

  let payload;
  try {
    const decrypted = decrypt(encryptedState);
    payload = JSON.parse(decrypted);
  } catch (err) {
    if (err.message && (err.message.includes('corrupted') || err.message.includes('Decryption'))) {
      throw new Error('OAuth state was tampered with or is invalid. Please try connecting again.');
    }
    throw new Error('OAuth state could not be verified. Please try connecting again.');
  }

  if (!payload || typeof payload.userId !== 'string' || !payload.timestamp || !payload.nonce) {
    throw new Error('OAuth state is invalid or incomplete.');
  }

  const age = Date.now() - Number(payload.timestamp);
  if (age < 0 || age > STATE_TTL_MS) {
    throw new Error('OAuth state has expired. Please start the connection again.');
  }

  return { userId: payload.userId };
}
