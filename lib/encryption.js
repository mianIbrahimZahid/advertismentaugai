import crypto from 'crypto';

const ALGORITHM = 'aes-256-gcm';
const IV_LENGTH = 16;
const SALT_LENGTH = 64;
const TAG_LENGTH = 16;
const TAG_POSITION = SALT_LENGTH + IV_LENGTH;
const ENCRYPTED_POSITION = TAG_POSITION + TAG_LENGTH;

function getKey() {
  const encryptionKey = process.env.ENCRYPTION_KEY;
  if (!encryptionKey) {
    throw new Error('ENCRYPTION_KEY environment variable is not set');
  }
  return Buffer.from(encryptionKey, 'hex');
}

export function encrypt(text) {
  const key = getKey();
  const iv = crypto.randomBytes(IV_LENGTH);
  const salt = crypto.randomBytes(SALT_LENGTH);

  const cipher = crypto.createCipheriv(ALGORITHM, key, iv);

  const encrypted = Buffer.concat([
    cipher.update(text, 'utf8'),
    cipher.final(),
  ]);

  const tag = cipher.getAuthTag();

  return Buffer.concat([salt, iv, tag, encrypted]).toString('base64');
}

export function decrypt(encryptedData) {
  try {
    if (!encryptedData) {
      throw new Error('Encrypted data is empty or null');
    }

    const key = getKey();
    const data = Buffer.from(encryptedData, 'base64');

    if (data.length < ENCRYPTED_POSITION) {
      throw new Error('Encrypted data is too short or corrupted');
    }

    const salt = data.subarray(0, SALT_LENGTH);
    const iv = data.subarray(SALT_LENGTH, TAG_POSITION);
    const tag = data.subarray(TAG_POSITION, ENCRYPTED_POSITION);
    const encrypted = data.subarray(ENCRYPTED_POSITION);

    const decipher = crypto.createDecipheriv(ALGORITHM, key, iv);
    decipher.setAuthTag(tag);

    return decipher.update(encrypted, null, 'utf8') + decipher.final('utf8');
  } catch (error) {
    if (error.message.includes('corrupted') || error.message.includes('too short')) {
      throw new Error('Encrypted token is corrupted. Please reconnect your account.');
    }
    if (error.message.includes('ENCRYPTION_KEY')) {
      throw new Error('Encryption key not configured. Please check server configuration.');
    }
    throw new Error(`Decryption failed: ${error.message}`);
  }
}

