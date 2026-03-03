/**
 * Meta Marketing API v24.0 – Ad Image upload
 * Validates MIME (JPEG, PNG, GIF only); converts WebP to PNG; multipart/form-data with filename.
 */

const META_ALLOWED_IMAGE_MIMES = ['image/jpeg', 'image/png', 'image/gif'];
const META_BLOCKED_MIMES = [
  'image/svg+xml', 'image/heic', 'image/avif', 'image/bmp',
  'application/pdf', 'image/x-icon',
];

function normalizeContentType(contentType) {
  if (!contentType || typeof contentType !== 'string') return '';
  return contentType.split(';')[0].trim().toLowerCase();
}

function validateImageMimeForMeta(contentType) {
  const mime = normalizeContentType(contentType);
  if (META_BLOCKED_MIMES.some((b) => mime === b)) {
    throw new Error(
      `Meta does not support this image type: ${contentType}. ` +
      `Blocked formats include svg, heic, avif, pdf. Use JPEG, PNG, or GIF (WebP is auto-converted).`
    );
  }
  if (mime === 'image/webp') return mime;
  if (!META_ALLOWED_IMAGE_MIMES.includes(mime)) {
    throw new Error(
      `Unsupported image type: ${contentType}. Meta only allows: ${META_ALLOWED_IMAGE_MIMES.join(', ')} (WebP is auto-converted to PNG).`
    );
  }
  return mime;
}

function getFilenameForMetaMime(mime) {
  const map = { 'image/jpeg': 'image.jpg', 'image/png': 'image.png', 'image/gif': 'image.gif' };
  return map[mime] || 'image.jpg';
}

async function getContentTypeFromUrl(imageUrl) {
  const headResponse = await fetch(imageUrl, { method: 'HEAD', redirect: 'follow' });
  if (!headResponse.ok) {
    throw new Error(`Failed to access image URL (HEAD): ${headResponse.status} ${headResponse.statusText}`);
  }
  const contentType = headResponse.headers.get('content-type');
  const mime = normalizeContentType(contentType);
  if (!mime) {
    throw new Error('Image URL did not return a Content-Type header. Use a URL that serves an image with a valid Content-Type.');
  }
  return mime;
}

async function convertWebpToPng(buffer) {
  try {
    const sharp = (await import('sharp')).default;
    const pngBuffer = await sharp(buffer).png().toBuffer();
    return { buffer: pngBuffer, mime: 'image/png' };
  } catch (err) {
    throw new Error(`Failed to convert WebP to PNG: ${err.message}`);
  }
}

/**
 * Upload image to Meta adimages. Validates MIME (HEAD), converts WebP to PNG, uses multipart bytes + filename + access_token.
 * @param {string} imageUrl - Image URL
 * @param {string} accountId - Ad account ID (numeric, no act_ prefix)
 * @param {string} accessToken - User access token
 * @param {string} apiVersion - e.g. v24.0
 * @param {function} parseMetaError - Optional (res) => string for Meta API errors
 * @returns {Promise<string>} Image hash
 */
export async function uploadImageToMeta(imageUrl, accountId, accessToken, apiVersion, parseMetaError = (r) => r?.error?.message) {
  let contentTypeSent = null;
  try {
    let cleanAccountId = accountId;
    if (cleanAccountId.startsWith('act_')) {
      cleanAccountId = cleanAccountId.replace('act_', '');
    }

    let mime = await getContentTypeFromUrl(imageUrl);
    validateImageMimeForMeta(mime);

    const imageResponse = await fetch(imageUrl, { redirect: 'follow' });
    if (!imageResponse.ok) {
      throw new Error(`Failed to download image from ${imageUrl}: ${imageResponse.statusText}`);
    }

    let buffer = Buffer.from(await imageResponse.arrayBuffer());

    if (mime === 'image/webp') {
      const converted = await convertWebpToPng(buffer);
      buffer = converted.buffer;
      mime = converted.mime;
    }

    const filename = getFilenameForMetaMime(mime);
    contentTypeSent = mime;

    const formData = new FormData();
    const blob = new Blob([buffer], { type: mime });
    formData.append('bytes', blob, filename);
    formData.append('access_token', accessToken);

    const uploadResponse = await fetch(
      `https://graph.facebook.com/${apiVersion}/act_${cleanAccountId}/adimages`,
      { method: 'POST', body: formData }
    );

    const uploadData = await uploadResponse.json();

    if (uploadData.error) {
      const err = uploadData.error;
      const isInvalidFileType = err.code === 100 && ((err.message || '').toLowerCase().includes('type of file') || (err.message || '').toLowerCase().includes('not supported'));
      if (isInvalidFileType && contentTypeSent) {
        console.error(`Meta adimages invalid parameter: content-type sent was "${contentTypeSent}". Message: ${err.message}`);
        throw new Error(
          `Meta rejected the image (unsupported file type). We sent content-type: ${contentTypeSent}. Use a JPEG, PNG, or GIF image URL.`
        );
      }
      const msg = typeof parseMetaError === 'function' ? parseMetaError(uploadData) : null;
      throw new Error(msg || `Meta image upload failed: ${err.message}`);
    }

    const imageHash = uploadData.images?.[Object.keys(uploadData.images || {})[0]]?.hash;
    if (!imageHash) throw new Error('Failed to get image hash from Meta upload response');
    return imageHash;
  } catch (error) {
    if (contentTypeSent && error.message && !error.message.includes('content-type')) {
      console.error(`Image upload failed. Content-type sent: ${contentTypeSent}`);
    }
    throw new Error(`Image upload failed: ${error.message}`);
  }
}
