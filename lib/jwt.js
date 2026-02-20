import { SignJWT, jwtVerify } from 'jose';

// Convert secret to Uint8Array for jose
const getSecretKey = () => {
  const JWT_SECRET = process.env.JWT_SECRET;
  
  if (!JWT_SECRET) {
    throw new Error('JWT_SECRET environment variable is not set');
  }
  
  return new TextEncoder().encode(JWT_SECRET);
};

/**
 * Generate JWT token for user or admin
 * @param {String} userId - User or Admin ID
 * @param {String} type - 'user' or 'admin' (default: 'admin' for backward compatibility)
 * @returns {Promise<String>} JWT token
 */
export async function generateToken(userId, type = 'admin') {
  const payload = type === 'user' 
    ? { userId, type: 'user' }
    : { adminId: userId, type: 'admin' };
  
  const token = await new SignJWT(payload)
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime('7d')
    .sign(getSecretKey());
  
  return token;
}

/**
 * Verify JWT token
 * @param {String} token - JWT token
 * @returns {Promise<Object|null>} Decoded token or null if invalid
 */
export async function verifyToken(token) {
  try {
    const { payload } = await jwtVerify(token, getSecretKey());
    return payload;
  } catch (error) {
    return null;
  }
}

/**
 * Get user ID from token (works for both user and admin tokens)
 * @param {String} token - JWT token
 * @returns {Promise<String|null>} User/Admin ID or null
 */
export async function getUserIdFromToken(token) {
  const decoded = await verifyToken(token);
  if (!decoded) return null;
  
  return decoded.userId || decoded.adminId || null;
}

