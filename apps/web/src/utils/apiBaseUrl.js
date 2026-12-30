const TEXTTORA_HTTP_HOSTS = new Set(['texttora.com', 'www.texttora.com']);

export function resolveApiBaseUrl({ configuredUrl = '', brand = 'cloudcomai' } = {}) {
  const candidate = typeof configuredUrl === 'string' ? configuredUrl.trim() : '';
  if (!candidate) {
    throw new TypeError('VITE_API_BASE_URL is required. Configure the production API URL before building the web app.');
  }

  let url;
  try {
    url = new URL(candidate);
  } catch {
    throw new TypeError('VITE_API_BASE_URL must be an absolute URL');
  }

  const isApprovedTextToraHttpUrl =
    brand === 'texttora' &&
    url.protocol === 'http:' &&
    TEXTTORA_HTTP_HOSTS.has(url.hostname);

  if (url.protocol !== 'https:' && !isApprovedTextToraHttpUrl) {
    throw new TypeError('The API must use HTTPS; HTTP is temporarily allowed only for TextTora production hosts.');
  }
  if (
    url.hostname === 'localhost' ||
    url.hostname === '127.0.0.1' ||
    url.hostname === 'freedev.app' ||
    url.hostname.endsWith('.freedev.app')
  ) {
    throw new TypeError('A non-production API host cannot be used');
  }
  if (url.search || url.hash) {
    throw new TypeError('VITE_API_BASE_URL must not contain a query string or fragment');
  }

  return url.toString().replace(/\\/+$/, '');
}
