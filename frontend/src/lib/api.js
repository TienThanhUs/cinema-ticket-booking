const API_BASE_URL = import.meta.env.VITE_API_URL ?? '/';
let getAccessToken = () => undefined;

export function setAccessTokenProvider(provider) {
  getAccessToken = provider;
}

export async function apiFetch(path, options = {}) {
  const base = API_BASE_URL.replace(/\/$/, '');
  const headers = new Headers(options.headers);
  if (options.body !== undefined && !headers.has('content-type'))
    headers.set('content-type', 'application/json');
  const token = getAccessToken();
  if (token && !headers.has('authorization')) headers.set('authorization', 'Bearer ' + token);
  const response = await fetch(base + path, { ...options, credentials: 'include', headers });
  if (!response.ok) {
    const body = await response.json().catch(() => null);
    const error = new Error(body?.title ?? 'Không thể hoàn tất yêu cầu');
    error.status = response.status;
    error.details = body?.errors;
    throw error;
  }
  return response.status === 204 ? undefined : response.json();
}
