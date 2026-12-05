let token = null;

export const setToken = (t) => { token = t; };

export async function api(path, { method = 'GET', body } = {}) {
  const res = await fetch(`/api${path}`, {
    method,
    headers: {
      'content-type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = res.status === 204 ? {} : await res.json().catch(() => ({}));
  if (!res.ok) {
    const detail = Array.isArray(data.details) ? ` (${data.details.join(', ')})` : '';
    throw new Error((data.error || 'Request failed') + detail);
  }
  return data;
}

export const money = (n) => `₹${Number(n).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;

// SQLite stores UTC as "YYYY-MM-DD HH:MM:SS".
export const minutesSince = (ts) =>
  Math.max(0, Math.floor((Date.now() - new Date(ts.replace(' ', 'T') + 'Z').getTime()) / 60000));
