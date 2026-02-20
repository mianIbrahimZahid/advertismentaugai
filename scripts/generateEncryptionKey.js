/**
 * Script to generate a secure encryption key for token storage
 * Run: node scripts/generateEncryptionKey.js
 */

const crypto = require('crypto');

// Generate a 32-byte (256-bit) key and convert to hex (64 characters)
const encryptionKey = crypto.randomBytes(32).toString('hex');

console.log('\n========================================');
console.log('ENCRYPTION KEY GENERATED');
console.log('========================================\n');
console.log('Add this to your .env file:');
console.log(`ENCRYPTION_KEY=${encryptionKey}\n`);
console.log('========================================\n');
console.log('⚠️  IMPORTANT: Keep this key secure!');
console.log('   - Never commit it to version control');
console.log('   - Store it securely');
console.log('   - If you lose it, all encrypted tokens will be lost\n');

