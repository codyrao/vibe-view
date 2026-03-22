const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || '/api/v1';

// Backend uses snake_case (created_at), frontend expects camelCase (createdAt).
// Convert snake_case keys to camelCase for all objects in arrays.
function snakeToCamel(obj: Record<string, unknown>): Record<string, unknown> {
  if (obj === null || typeof obj !== 'object' || Array.isArray(obj)) {
    return obj as Record<string, unknown>;
  }
  const result: Record<string, unknown> = {};
  for (const key of Object.keys(obj)) {
    const camelKey = key.replace(/_([a-z])/g, (_, c) => c.toUpperCase());
    const value = obj[key];
    result[camelKey] =
      value !== null && typeof value === 'object' && !Array.isArray(value)
        ? snakeToCamel(value as Record<string, unknown>)
        : value;
  }
  return result;
}

function normalizeItems<T>(items: unknown[]): T[] {
  return items.map((item) => snakeToCamel(item as Record<string, unknown>)) as T[];
}

// Read token from auth-storage (Zustand persist) or legacy auth-token
function getStoredToken(): string | null {
  // Try auth-storage first (Zustand persist format)
  try {
    const raw = localStorage.getItem('auth-storage');
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed.state?.token) return parsed.state.token;
    }
  } catch { /* ignore parse errors */ }
  // Fallback to legacy direct token
  return localStorage.getItem('auth-token');
}

export async function request<T>(
  endpoint: string,
  options: RequestInit = {}
): Promise<T> {
  const token = getStoredToken();

  const headers: HeadersInit = {
    'Content-Type': 'application/json',
    'Cache-Control': 'no-cache, no-store, must-revalidate',
    'Pragma': 'no-cache',
    ...(token && { Authorization: `Bearer ${token}` }),
    ...options.headers,
  };

  // Prevent proxy caching: append _=timestamp to GET requests
  const httpMethod = (options.method || 'GET').toUpperCase();
  const timestampParam = httpMethod === 'GET' ? `?_t=${Date.now()}` : '';
  const response = await fetch(`${API_BASE_URL}${endpoint}${timestampParam}`, {
    ...options,
    headers,
  });

  if (!response.ok) {
    let message = `HTTP error ${response.status}`;
    try {
      const errBody = await response.json();
      message = errBody.error || errBody.message || message;
    } catch {
      // ignore parse error
    }
    throw new Error(message);
  }

  const data = await response.json();

  if (data && typeof data === 'object') {
    if ('code' in data) { return data as T; }

    if ('groups' in data && Array.isArray((data as any).groups)) {
      return {
        code: 0,
        data: {
          list: normalizeItems((data as any).groups),
          total: (data as any).total ?? (data as any).groups.length,
          page: 1,
          pageSize: 50,
        },
        message: undefined,
      } as unknown as T;
    }

    if ('agents' in data && Array.isArray((data as any).agents)) {
      return {
        code: 0,
        data: {
          list: normalizeItems((data as any).agents),
          total: (data as any).total ?? (data as any).agents.length,
          page: 1,
          pageSize: 50,
        },
        message: undefined,
      } as unknown as T;
    }

    if ('tasks' in data && Array.isArray((data as any).tasks)) {
      return {
        code: 0,
        data: {
          list: normalizeItems((data as any).tasks),
          total: (data as any).total ?? (data as any).tasks.length,
          page: 1,
          pageSize: 50,
        },
        message: undefined,
      } as unknown as T;
    }

    if ('agent' in data) {
      return {
        code: 0,
        data: snakeToCamel((data as any).agent),
        message: undefined,
      } as unknown as T;
    }

    if ('group' in data) {
      return {
        code: 0,
        data: snakeToCamel((data as any).group),
        message: undefined,
      } as unknown as T;
    }

    if ('task' in data) {
      return {
        code: 0,
        data: snakeToCamel((data as any).task),
        message: undefined,
      } as unknown as T;
    }

    // Backend login handler wraps as {data: {user, token}}; flatten to {user, token} at data level
    if (
      typeof data === 'object' && data !== null &&
      'data' in data && typeof (data as any).data === 'object' &&
      (data as any).data !== null &&
      'user' in (data as any).data && 'token' in (data as any).data
    ) {
      return {
        code: 0,
        data: snakeToCamel((data as any).data as Record<string, unknown>),
        message: undefined,
      } as unknown as T;
    }

    if ('user' in data && 'token' in data) {
      return {
        code: 0,
        data: snakeToCamel(data as Record<string, unknown>),
        message: undefined,
      } as unknown as T;
    }

    return { code: 0, data: snakeToCamel(data as Record<string, unknown>), message: undefined } as unknown as T;
  }

  return data as T;
}
