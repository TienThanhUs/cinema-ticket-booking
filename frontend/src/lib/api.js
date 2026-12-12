const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:4000';

// Access token is kept strictly in memory (never in localStorage/sessionStorage).
let inMemoryAccessToken = null;
let pendingRefreshPromise = null;
let unauthorizedHandler = null;

export function getAccessToken() {
  return inMemoryAccessToken;
}

export function setAccessToken(token) {
  inMemoryAccessToken = token || null;
}

export function clearAccessToken() {
  inMemoryAccessToken = null;
}

export function setUnauthorizedHandler(handler) {
  unauthorizedHandler = typeof handler === 'function' ? handler : null;
}

export class ApiError extends Error {
  constructor({ status, code, title, detail, errors }) {
    super(detail || title || `HTTP ${status}`);
    this.name = 'ApiError';
    this.status = status;
    this.code = code || 'REQUEST_FAILED';
    this.title = title || 'Yêu cầu thất bại';
    this.detail = detail || this.title;
    this.errors = errors || null;
  }
}

async function parseErrorResponse(response) {
  let payload = null;
  try {
    payload = await response.json();
  } catch {
    payload = null;
  }

  return new ApiError({
    status: response.status,
    code: payload?.code || `HTTP_${response.status}`,
    title: payload?.title || payload?.error || 'Yêu cầu thất bại',
    detail: payload?.detail || payload?.message || `Yêu cầu thất bại (mã ${response.status}).`,
    errors: payload?.errors || null,
  });
}

export async function refreshAccessToken() {
  if (!pendingRefreshPromise) {
    pendingRefreshPromise = (async () => {
      const response = await fetch(`${API_BASE_URL}/api/v1/auth/refresh`, {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
        },
      });

      if (!response.ok) {
        clearAccessToken();
        throw await parseErrorResponse(response);
      }

      const body = await response.json();
      const nextToken = body?.data?.accessToken || null;
      setAccessToken(nextToken);
      return body.data;
    })().finally(() => {
      pendingRefreshPromise = null;
    });
  }

  return pendingRefreshPromise;
}

export async function apiFetch(path, options = {}) {
  const { skipAuthRefresh = false, headers: customHeaders, body, ...rest } = options;
  const url = path.startsWith('http') ? path : `${API_BASE_URL}${path}`;

  const buildHeaders = () => {
    const headers = {
      ...(body !== undefined && !(body instanceof FormData)
        ? { 'Content-Type': 'application/json' }
        : {}),
      ...customHeaders,
    };
    if (inMemoryAccessToken && !headers.Authorization) {
      headers.Authorization = `Bearer ${inMemoryAccessToken}`;
    }
    return headers;
  };

  const execute = async () => {
    try {
      return await fetch(url, {
        credentials: 'include',
        headers: buildHeaders(),
        body:
          body !== undefined && typeof body !== 'string' && !(body instanceof FormData)
            ? JSON.stringify(body)
            : body,
        ...rest,
      });
    } catch {
      throw new ApiError({
        status: 0,
        code: 'NETWORK_ERROR',
        title: 'Không thể kết nối máy chủ',
        detail: 'Không thể kết nối đến máy chủ API. Vui lòng kiểm tra kết nối hoặc khởi động backend.',
      });
    }
  };

  let response = await execute();

  const isAuthEndpoint =
    path.startsWith('/api/v1/auth/login') ||
    path.startsWith('/api/v1/auth/refresh') ||
    path.startsWith('/api/v1/auth/logout');

  if (response.status === 401 && !skipAuthRefresh && !isAuthEndpoint) {
    try {
      await refreshAccessToken();
      response = await execute();
    } catch (refreshErr) {
      clearAccessToken();
      unauthorizedHandler?.();
      throw refreshErr;
    }
  }

  if (!response.ok) {
    throw await parseErrorResponse(response);
  }

  if (response.status === 204) {
    return null;
  }

  return response.json();
}
