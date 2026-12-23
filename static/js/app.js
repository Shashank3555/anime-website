import { api } from './api.js';
import { ICONS, closeModal, esc, fmtFormat, initStarfield, openModal, toast } from './ui.js';
import {
  cleanupActiveView,
  renderCartoonWatchView,
  renderCartoonsView,
  renderDetailView,
  renderDiscoverView,
  renderHomeView,
  renderScheduleView,
  renderVaultView,
  renderWatchView,
} from './views.js';

const ctx = {
  vaultIds: new Set(),
  filterOptions: null,
  navigate(hash) {
    if (location.hash === hash) {
      route();
    } else {
      location.hash = hash;
    }
  },
  async updateVaultBadge() {
    try {
      const v = await api.vault();
      ctx.vaultIds = new Set((v.items || []).map((x) => x.anime_id));
      const badge = document.getElementById('nav-vault-count');
      if (badge) {
        badge.textContent = String(ctx.vaultIds.size);
        badge.classList.toggle('hidden', ctx.vaultIds.size === 0);
      }
    } catch {}
  },
};

function updateNavIndicator(activeRoute) {
  const buttons = Array.from(document.querySelectorAll('.nav-link'));
  const indicator = document.getElementById('nav-indicator');
  let activeBtn = null;
  buttons.forEach((b) => {
    const match = b.dataset.route === activeRoute;
    b.classList.toggle('active', match);
    if (match) activeBtn = b;
  });
  if (activeBtn && indicator) {
    indicator.style.opacity = '1';
    indicator.style.width = `${activeBtn.offsetWidth}px`;
    indicator.style.transform = `translateX(${activeBtn.offsetLeft - 4}px)`;
  } else if (indicator) {
    indicator.style.opacity = '0';
  }
}

async function route() {
  cleanupActiveView();
  document.getElementById('mobile-nav')?.classList.add('hidden');

  const raw = location.hash || '#/home';
  const [pathPart, queryPart] = raw.replace(/^#/, '').split('?');
  const parts = pathPart.split('/').filter(Boolean);
  const query = new URLSearchParams(queryPart || '');
  const main = document.getElementById('app-main');

  window.scrollTo({ top: 0, behavior: 'instant' });

  const head = parts[0] || 'home';
  if (head === 'home') {
    updateNavIndicator('home');
    await renderHomeView(main, ctx);
  } else if (head === 'discover') {
    updateNavIndicator('discover');
    await renderDiscoverView(main, ctx, query);
  } else if (head === 'cartoons') {
    updateNavIndicator('cartoons');
    await renderCartoonsView(main, ctx);
  } else if (head === 'cartoon' && parts[1]) {
    updateNavIndicator('cartoons');
    await renderCartoonWatchView(main, ctx, parts[1], Number(parts[2] || 1));
  } else if (head === 'schedule') {
    updateNavIndicator('schedule');
    await renderScheduleView(main, ctx);
  } else if (head === 'vault') {
    updateNavIndicator('vault');
    await renderVaultView(main, ctx);
  } else if (head === 'anime' && parts[1]) {
    updateNavIndicator('');
    await renderDetailView(main, ctx, Number(parts[1]));
  } else if (head === 'watch' && parts[1]) {
    updateNavIndicator('');
    await renderWatchView(main, ctx, Number(parts[1]), Number(parts[2] || 1));
  } else {
    updateNavIndicator('home');
    await renderHomeView(main, ctx);
  }
}

async function refreshSystemStatus() {
  try {
    const h = await api.health();
    const led = document.getElementById('global-status-led');
    const tag = document.getElementById('footer-api-tag');
    const al = h.apis?.anilist?.status;
    led?.classList.remove('online', 'degraded');
    if (al === 'online' || al === 'unknown') {
      led?.classList.add('online');
      if (tag) tag.textContent = `API • ONLINE • CACHE ${h.cache?.fresh_entries || 0}`;
    } else {
      led?.classList.add('degraded');
      if (tag) tag.textContent = `API • DEGRADED`;
    }
    return h;
  } catch {
    document.getElementById('global-status-led')?.classList.add('degraded');
    return null;
  }
}

async function openSystemModal() {
  const h = await refreshSystemStatus();
  if (!h) {
    toast('Could not fetch backend telemetry', 'error');
    return;
  }
  const apis = h.apis || {};
  const cache = h.cache || {};
  const panel = openModal(`
    <div class="modal-head">
      <h3>System &amp; API Telemetry</h3>
      <button class="modal-close" data-close-modal>${ICONS.close}</button>
    </div>
    <p style="font-size:13px;color:var(--text-secondary)">
      AnimePortal runs a local <strong>FastAPI + SQLite</strong> backend that aggregates massive real-time anime catalogs with smart response caching — no API key required!
    </p>
    <div class="status-grid">
      ${Object.entries(apis).map(([name, info]) => `
        <div class="status-node">
          <div style="display:flex;justify-content:space-between;align-items:center">
            <strong style="text-transform:uppercase;font-size:12.5px;letter-spacing:.08em">${esc(name)}</strong>
            <span class="chip ${info.status === 'online' ? 'chip-live' : ''}" style="font-size:10px;padding:2px 8px">${esc(info.status)}</span>
          </div>
          <div class="mono" style="margin-top:8px;font-size:11.5px;color:var(--text-muted)">
            ${info.latency_ms ? `Latency: ${info.latency_ms} ms` : info.circuit_open ? 'Bypassed (auto-fallback)' : 'Standby'}
          </div>
        </div>
      `).join('')}
    </div>
    <div class="glass-card" style="margin-top:12px;display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:12px">
      <div style="font-size:13px">
        <div><strong>SQLite Cache:</strong> ${cache.fresh_entries || 0} fresh / ${cache.total_entries || 0} total (${cache.db_size_kb || 0} KB)</div>
        <div style="color:var(--text-muted);font-size:12px;margin-top:4px">Optional keys (.env): TMDB ${h.optional_keys?.tmdb_configured ? '✓' : 'off'} • YouTube ${h.optional_keys?.youtube_configured ? '✓' : 'off'}</div>
      </div>
      <button class="btn btn-danger btn-sm" id="btn-clear-cache">Clear Cache</button>
    </div>
  `);
  panel.querySelector('#btn-clear-cache')?.addEventListener('click', async () => {
    const r = await api.clearCache();
    toast(`Cleared ${r.cleared} cached entries`, 'success');
    closeModal();
    refreshSystemStatus();
  });
}

function openShortcutsModal() {
  openModal(`
    <div class="modal-head">
      <h3>Keyboard Shortcuts</h3>
      <button class="modal-close" data-close-modal>${ICONS.close}</button>
    </div>
    <div class="meta-list">
      <div class="meta-row"><span>Focus Quick Search</span><span class="mono">/</span></div>
      <div class="meta-row"><span>Close Modal / Search</span><span class="mono">Esc</span></div>
      <div class="meta-row"><span>Go Home</span><span class="mono">Shift + H</span></div>
      <div class="meta-row"><span>Open Discover Filters</span><span class="mono">Shift + D</span></div>
      <div class="meta-row"><span>Open My Vault</span><span class="mono">Shift + V</span></div>
    </div>
  `);
}

function initQuickSearch() {
  const input = document.getElementById('quick-search-input');
  const results = document.getElementById('quick-search-results');
  let timer = null;

  input.addEventListener('input', () => {
    clearTimeout(timer);
    const q = input.value.trim();
    if (q.length < 2) {
      results.classList.add('hidden');
      return;
    }
    timer = setTimeout(async () => {
      try {
        const res = await api.discover({ search: q, per_page: 7, sort: 'TRENDING_DESC' });
        const items = res.items || [];
        if (!items.length) {
          results.innerHTML = `<div style="padding:16px;text-align:center;color:var(--text-muted);font-size:13px">No results for "${esc(q)}"</div>`;
        } else {
          results.innerHTML =
            items.map((a) => `
              <div class="qs-item" data-qs-id="${a.id}">
                <img src="${esc(a.cover_image || '')}" alt="" />
                <div class="qs-item-meta">
                  <div class="qs-item-title">${esc(a.title)}</div>
                  <div class="qs-item-sub">${esc(fmtFormat(a.format))} • ${esc(a.year || 'TBA')}${a.average_score ? ` • ★ ${a.average_score}%` : ''}</div>
                </div>
              </div>`).join('') +
            `<div class="qs-footer" id="qs-see-all">View all results for "${esc(q)}" →</div>`;
        }
        results.classList.remove('hidden');
        results.querySelectorAll('[data-qs-id]').forEach((el) =>
          el.addEventListener('click', () => {
            results.classList.add('hidden');
            input.value = '';
            ctx.navigate(`#/anime/${el.dataset.qsId}`);
          })
        );
        results.querySelector('#qs-see-all')?.addEventListener('click', () => {
          results.classList.add('hidden');
          ctx.navigate(`#/discover?search=${encodeURIComponent(q)}`);
        });
      } catch {}
    }, 280);
  });

  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && input.value.trim()) {
      results.classList.add('hidden');
      ctx.navigate(`#/discover?search=${encodeURIComponent(input.value.trim())}`);
    }
  });

  document.addEventListener('click', (e) => {
    if (!e.target.closest('#quick-search-wrap')) results.classList.add('hidden');
  });
}

function initEffects() {
  initStarfield();

  // Scroll navbar polish
  const nav = document.getElementById('navbar');
  window.addEventListener('scroll', () => nav.classList.toggle('scrolled', window.scrollY > 36), { passive: true });

  // Luxury ambient cursor glow
  const glow = document.getElementById('cursor-glow');
  if (glow && window.matchMedia('(hover: hover)').matches) {
    let gx = window.innerWidth / 2, gy = window.innerHeight / 2, tx = gx, ty = gy;
    window.addEventListener('mousemove', (e) => { tx = e.clientX; ty = e.clientY; }, { passive: true });
    const tick = () => {
      gx += (tx - gx) * 0.1;
      gy += (ty - gy) * 0.1;
      glow.style.left = `${gx}px`;
      glow.style.top = `${gy}px`;
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }
}

function bindGlobalEvents() {
  document.querySelectorAll('[data-route]').forEach((el) =>
    el.addEventListener('click', () => ctx.navigate(`#/${el.dataset.route}`))
  );
  document.querySelectorAll('[data-nav]').forEach((el) =>
    el.addEventListener('click', (e) => { e.preventDefault(); ctx.navigate(`#/${el.dataset.nav}`); })
  );
  document.getElementById('btn-random').addEventListener('click', async () => {
    try {
      toast('Scanning multiverse for a gem...');
      const a = await api.random();
      ctx.navigate(`#/anime/${a.id}`);
    } catch (err) {
      toast(err.message, 'error');
    }
  });
  document.getElementById('btn-system').addEventListener('click', openSystemModal);
  document.getElementById('footer-status-btn').addEventListener('click', openSystemModal);
  document.getElementById('footer-shortcuts-btn').addEventListener('click', openShortcutsModal);
  document.getElementById('modal-backdrop').addEventListener('click', closeModal);
  document.getElementById('btn-mobile-menu').addEventListener('click', () =>
    document.getElementById('mobile-nav').classList.toggle('hidden')
  );

  window.addEventListener('hashchange', route);
  window.addEventListener('resize', () => {
    const active = document.querySelector('.nav-link.active')?.dataset.route || '';
    updateNavIndicator(active);
  });

  document.addEventListener('keydown', (e) => {
    const typing = ['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName);
    if (e.key === 'Escape') {
      closeModal();
      document.getElementById('quick-search-results')?.classList.add('hidden');
      return;
    }
    if (typing) return;
    if (e.key === '/') {
      e.preventDefault();
      document.getElementById('quick-search-input')?.focus();
    } else if (e.shiftKey && e.key.toLowerCase() === 'h') {
      ctx.navigate('#/home');
    } else if (e.shiftKey && e.key.toLowerCase() === 'd') {
      ctx.navigate('#/discover');
    } else if (e.shiftKey && e.key.toLowerCase() === 'v') {
      ctx.navigate('#/vault');
    }
  });
}

async function boot() {
  initEffects();
  bindGlobalEvents();
  initQuickSearch();

  // Parallel warm-up
  ctx.updateVaultBadge();
  refreshSystemStatus();
  api.filters().then((f) => (ctx.filterOptions = f)).catch(() => {});

  await route();

  // Dismiss boot veil smoothly
  setTimeout(() => {
    document.getElementById('boot-veil')?.classList.add('done');
  }, 450);
}

boot();
