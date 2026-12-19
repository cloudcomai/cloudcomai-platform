const normalizeBaseUrl = (value) => value.trim().replace(/\/+$/, '');

export async function secureCallRequest({ baseUrl, token, action, payload = {}, idempotencyKey }) {
  const root = normalizeBaseUrl(baseUrl);
  if (!/^https:\/\//i.test(root)) {
    throw new Error('Use the HTTPS URL of a dedicated test/staging API environment.');
  }
  const headers = {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${token.trim()}`,
  };
  if (idempotencyKey) headers['X-Idempotency-Key'] = idempotencyKey;
  const response = await fetch(`${root}/api/v1/calls/secure`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ action, ...payload }),
  });
  let result;
  try {
    result = await response.json();
  } catch {
    throw new Error(`Calling API returned a non-JSON response (HTTP ${response.status}).`);
  }
  if (!response.ok) {
    throw new Error(result.message || result.error || `Calling API failed (HTTP ${response.status}).`);
  }
  return result;
}

export const makeCallIdempotencyKey = () => {
  const random = Math.random().toString(36).slice(2);
  return `android-poc-${Date.now()}-${random}`;
};
