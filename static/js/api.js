// AnimePortal REST API Client

async function req(url, options = {}) {
  const res = await fetch(url, {
    headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
    ...options,
  });
  if (!res.ok) {
    let msg = `HTTP ${res.status}`;
    try {
      const data = await res.json();
      msg = data.detail || data.message || msg;
    } catch {}
    throw new Error(msg);
  }
  return res.json();
}

export const api = {
  health: () => req('/api/health'),
  clearCache: () => req('/api/cache/clear', { method: 'POST' }),
  home: () => req('/api/home'),
  filters: () => req('/api/filters'),
  random: () => req('/api/random'),
  schedule: (days = 7) => req(`/api/schedule?days=${days}`),

  discover: (params = {}) => {
    const qs = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v === undefined || v === null || v === '' || v === 'ALL') return;
      if (Array.isArray(v)) {
        if (v.length) qs.set(k, v.join(','));
      } else {
        qs.set(k, String(v));
      }
    });
    return req(`/api/discover?${qs.toString()}`);
  },

  anime: (id) => req(`/api/anime/${id}`),
  episodes: (id) => req(`/api/anime/${id}/episodes`),

  vault: (status = 'ALL', favorites = false) => {
    const qs = new URLSearchParams();
    if (status && status !== 'ALL') qs.set('status', status);
    if (favorites) qs.set('favorites', 'true');
    return req(`/api/vault?${qs.toString()}`);
  },
  saveVault: (payload) => req('/api/vault', { method: 'POST', body: JSON.stringify(payload) }),
  removeVault: (id) => req(`/api/vault/${id}`, { method: 'DELETE' }),

  history: (limit = 24) => req(`/api/history?limit=${limit}`),
  saveHistory: (payload) => req('/api/history', { method: 'POST', body: JSON.stringify(payload) }),
  deleteHistory: (id) => req(`/api/history/${id}`, { method: 'DELETE' }),

  toggleEpisode: (animeId, payload) =>
    req(`/api/anime/${animeId}/episodes/toggle`, { method: 'POST', body: JSON.stringify(payload) }),
  markUpTo: (animeId, payload) =>
    req(`/api/anime/${animeId}/episodes/mark-up-to`, { method: 'POST', body: JSON.stringify(payload) }),

  customStreams: (animeId, ep) =>
    req(`/api/anime/${animeId}/streams${ep ? `?episode_number=${ep}` : ''}`),
  addStream: (animeId, payload) =>
    req(`/api/anime/${animeId}/streams`, { method: 'POST', body: JSON.stringify(payload) }),
  deleteStream: (streamId) => req(`/api/streams/${streamId}`, { method: 'DELETE' }),

  cartoons: (params = {}) => {
    const qs = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v && v !== 'ALL') qs.set(k, String(v));
    });
    return req(`/api/cartoons?${qs.toString()}`);
  },
  cartoon: (slug) => req(`/api/cartoons/${encodeURIComponent(slug)}`),
  toggleCartoonEpisode: (slug, payload) =>
    req(`/api/cartoons/${encodeURIComponent(slug)}/episodes/toggle`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
};
