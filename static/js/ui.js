// AnimePortal UI Helpers, Icons, 3D Tilt Physics & Ambient Starfield

export const ICONS = {
  play: `<svg viewBox="0 0 24 24" fill="currentColor"><path d="M8 5.14v13.72a1 1 0 0 0 1.52.85l10.6-6.86a1 1 0 0 0 0-1.7L9.52 4.29A1 1 0 0 0 8 5.14z"/></svg>`,
  info: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="9"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/></svg>`,
  bookmark: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"/></svg>`,
  bookmarkFill: `<svg viewBox="0 0 24 24" fill="currentColor"><path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"/></svg>`,
  heart: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78L12 21.23l7.78-7.78a5.5 5.5 0 0 0 0-7.78z"/></svg>`,
  heartFill: `<svg viewBox="0 0 24 24" fill="currentColor"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78L12 21.23l7.78-7.78a5.5 5.5 0 0 0 0-7.78z"/></svg>`,
  chevLeft: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="15 18 9 12 15 6"/></svg>`,
  chevRight: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="9 18 15 12 9 6"/></svg>`,
  film: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="2" y="4" width="20" height="16" rx="2"/><line x1="2" y1="8" x2="22" y2="8"/><line x1="2" y1="16" x2="22" y2="16"/><line x1="8" y1="4" x2="8" y2="20"/><line x1="16" y1="4" x2="16" y2="20"/></svg>`,
  external: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/><polyline points="15 3 21 3 21 9"/><line x1="10" y1="14" x2="21" y2="3"/></svg>`,
  filter: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polygon points="22 3 2 3 10 12.46 10 19 14 21 14 12.46 22 3"/></svg>`,
  grid: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/></svg>`,
  list: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="8" y1="6" x2="21" y2="6"/><line x1="8" y1="12" x2="21" y2="12"/><line x1="8" y1="18" x2="21" y2="18"/><line x1="3" y1="6" x2="3.01" y2="6"/><line x1="3" y1="12" x2="3.01" y2="12"/><line x1="3" y1="18" x2="3.01" y2="18"/></svg>`,
  plus: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>`,
  close: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>`,
  sun: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41"/></svg>`,
  upload: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/></svg>`,
  check: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6"><polyline points="20 6 9 17 4 12"/></svg>`,
  arrowLeft: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="19" y1="12" x2="5" y2="12"/><polyline points="12 19 5 12 12 5"/></svg>`,
  spark: `<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 2l2.2 6.8L21 11l-6.8 2.2L12 20l-2.2-6.8L3 11l6.8-2.2L12 2z"/></svg>`,
};

export function esc(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function fmtFormat(f) {
  const map = {
    TV: 'TV',
    TV_SHORT: 'Short',
    MOVIE: 'Movie',
    OVA: 'OVA',
    ONA: 'ONA',
    SPECIAL: 'Special',
    MUSIC: 'Music',
  };
  return map[f] || f || 'Anime';
}

export function fmtStatus(s) {
  const map = {
    RELEASING: 'Airing',
    FINISHED: 'Finished',
    NOT_YET_RELEASED: 'Upcoming',
    HIATUS: 'Hiatus',
    CANCELLED: 'Cancelled',
    WATCHING: 'Watching',
    PLAN_TO_WATCH: 'Plan to Watch',
    COMPLETED: 'Completed',
    ON_HOLD: 'On Hold',
    DROPPED: 'Dropped',
  };
  return map[s] || s || '';
}

export function fmtCountdown(sec) {
  if (!sec || sec <= 0) return 'Airing soon';
  const d = Math.floor(sec / 86400);
  const h = Math.floor((sec % 86400) / 3600);
  const m = Math.floor((sec % 3600) / 60);
  if (d > 0) return `${d}d ${h}h`;
  if (h > 0) return `${h}h ${m}m`;
  return `${m}m`;
}

export function fmtTime(sec) {
  const s = Math.max(0, Math.floor(sec || 0));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = s % 60;
  if (h > 0) return `${h}:${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
  return `${m}:${String(r).padStart(2, '0')}`;
}

export function extractYouTubeId(url) {
  if (!url) return null;
  const m = url.match(/(?:youtube\.com\/(?:watch\?v=|embed\/|shorts\/)|youtu\.be\/)([A-Za-z0-9_-]{11})/);
  return m ? m[1] : null;
}

export function setDynamicAccent(color) {
  const valid = color && /^#[0-9a-f]{3,8}$/i.test(color) ? color : '#7c5cff';
  document.documentElement.style.setProperty('--dynamic-accent', valid);
}

export function toast(message, type = 'info', duration = 3200) {
  const stack = document.getElementById('toast-stack');
  if (!stack) return;
  const el = document.createElement('div');
  el.className = `toast ${type}`;
  el.textContent = message;
  stack.appendChild(el);
  setTimeout(() => {
    el.style.opacity = '0';
    el.style.transform = 'translateX(30px)';
    el.style.transition = 'all 0.3s ease';
    setTimeout(() => el.remove(), 320);
  }, duration);
}

export function openModal(html, { wide = false } = {}) {
  const root = document.getElementById('modal-root');
  const panel = document.getElementById('modal-panel');
  panel.className = `modal-panel ${wide ? 'wide' : ''}`;
  panel.innerHTML = html;
  root.classList.remove('hidden');
  document.body.style.overflow = 'hidden';
  panel.querySelectorAll('[data-close-modal]').forEach((b) =>
    b.addEventListener('click', closeModal)
  );
  return panel;
}

export function closeModal() {
  const root = document.getElementById('modal-root');
  const panel = document.getElementById('modal-panel');
  // Stop any playing trailer iframe inside modal
  panel.querySelectorAll('iframe').forEach((f) => (f.src = 'about:blank'));
  panel.innerHTML = '';
  root.classList.add('hidden');
  document.body.style.overflow = '';
}

export function buildEmbedUrl(site, id) {
  if (!id) return '';
  if (site === 'dailymotion') {
    return `https://www.dailymotion.com/embed/video/${encodeURIComponent(id)}?autoplay=1`;
  }
  return `https://www.youtube-nocookie.com/embed/${encodeURIComponent(id)}?autoplay=1&rel=0&modestbranding=1&playsinline=1&iv_load_policy=3`;
}

export function renderTrailerModal(anime) {
  const t = anime.trailer;
  if (!t || !t.id) {
    toast('No official trailer available for this title', 'error');
    return;
  }
  const src = buildEmbedUrl(t.site, t.id);
  openModal(
    `
    <div class="modal-head">
      <h3>${esc(anime.title)} — Official Trailer</h3>
      <button class="modal-close" data-close-modal aria-label="Close">${ICONS.close}</button>
    </div>
    <div class="trailer-embed-wrap">
      <iframe
        src="${src}"
        title="${esc(anime.title)} Official Trailer"
        referrerpolicy="strict-origin-when-cross-origin"
        allow="autoplay; encrypted-media; fullscreen; picture-in-picture; web-share"
        allowfullscreen>
      </iframe>
    </div>
    <div style="display:flex;justify-content:space-between;align-items:center;margin-top:12px;font-size:12px;color:var(--text-muted)">
      <span>Playing inside AnimePortal Theater</span>
      <span>Press <kbd class="qs-kbd" style="position:static">Esc</kbd> to close</span>
    </div>
    `,
    { wide: true }
  );
}

export function buildAnimeCard(a, { inVault = false, reveal = true } = {}) {
  const accent = a.accent_color || '#7c5cff';
  const epText = a.episodes ? `${a.episodes} ep` : a.status === 'RELEASING' ? 'Airing' : fmtFormat(a.format);
  const score = a.average_score ? `${a.average_score}%` : null;
  return `
    <article class="anime-card ${reveal ? 'reveal-item' : ''}" data-anime-id="${a.id}" style="--card-accent:${esc(accent)}">
      <div class="card-media">
        <img src="${esc(a.cover_image || a.cover_large || '')}" alt="${esc(a.title)}" loading="lazy" decoding="async" />
        <div class="card-vignette"></div>
        <div class="card-sheen"></div>
        <div class="card-badges-top">
          ${a.status === 'RELEASING'
            ? `<span class="card-badge airing">● AIRING</span>`
            : `<span class="card-badge">${esc(fmtFormat(a.format))}</span>`
          }
          ${score ? `<span class="card-badge score">★ ${score}</span>` : ''}
        </div>
        <div class="card-hover-actions">
          <button class="card-play-btn" data-watch-id="${a.id}" title="Watch Episodes">
            ${ICONS.play}<span>Watch</span>
          </button>
          <button class="card-mini-btn ${inVault ? 'active' : ''}" data-quick-vault="${a.id}" title="${inVault ? 'In Vault' : 'Add to Vault'}">
            ${inVault ? ICONS.bookmarkFill : ICONS.bookmark}
          </button>
        </div>
      </div>
      <div class="card-info">
        <div class="card-title">${esc(a.title)}</div>
        <div class="card-sub">
          <span>${esc(a.year || 'TBA')}</span>
          <span class="sep">•</span>
          <span>${esc(epText)}</span>
          ${a.genres?.[0] ? `<span class="sep">•</span><span>${esc(a.genres[0])}</span>` : ''}
        </div>
      </div>
    </article>
  `;
}

export function buildSkeletonGrid(count = 12) {
  return Array.from({ length: count })
    .map(() => `<div class="skeleton skeleton-card"></div>`)
    .join('');
}

// 3D Tilt + Holographic Specular Sheen + Scroll Reveal
let _revealObserver = null;
export function enhanceCards(root = document) {
  if (!_revealObserver) {
    _revealObserver = new IntersectionObserver(
      (entries) => {
        entries.forEach((e) => {
          if (e.isIntersecting) {
            e.target.classList.add('visible');
            _revealObserver.unobserve(e.target);
          }
        });
      },
      { threshold: 0.08, rootMargin: '40px' }
    );
  }
  root.querySelectorAll('.reveal-item:not(.visible)').forEach((el, idx) => {
    el.style.transitionDelay = `${Math.min(idx % 10, 8) * 38}ms`;
    _revealObserver.observe(el);
  });

  if (window.matchMedia('(hover: none)').matches) return;
  root.querySelectorAll('.anime-card:not([data-tilt-bound])').forEach((card) => {
    card.dataset.tiltBound = '1';
    const sheen = card.querySelector('.card-sheen');
    card.addEventListener('mousemove', (e) => {
      const r = card.getBoundingClientRect();
      const px = (e.clientX - r.left) / r.width;
      const py = (e.clientY - r.top) / r.height;
      const rotY = (px - 0.5) * 11;
      const rotX = (0.5 - py) * 11;
      card.style.transform = `perspective(760px) rotateX(${rotX.toFixed(2)}deg) rotateY(${rotY.toFixed(2)}deg) translateY(-6px)`;
      if (sheen) {
        sheen.style.setProperty('--mx', `${(px * 100).toFixed(1)}%`);
        sheen.style.setProperty('--my', `${(py * 100).toFixed(1)}%`);
      }
    });
    card.addEventListener('mouseleave', () => {
      card.style.transform = '';
    });
  });
}

// Ambient Starfield Canvas
export function initStarfield() {
  const canvas = document.getElementById('starfield-canvas');
  if (!canvas || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const ctx = canvas.getContext('2d');
  let w = 0, h = 0, stars = [];
  const resize = () => {
    w = canvas.width = window.innerWidth;
    h = canvas.height = window.innerHeight;
    const count = Math.min(95, Math.floor((w * h) / 18000));
    stars = Array.from({ length: count }, () => ({
      x: Math.random() * w,
      y: Math.random() * h,
      r: Math.random() * 1.35 + 0.25,
      vx: (Math.random() - 0.5) * 0.14,
      vy: (Math.random() - 0.5) * 0.14,
      a: Math.random() * 0.6 + 0.2,
      p: Math.random() * Math.PI * 2,
      c: Math.random() > 0.72 ? '#22d3ee' : Math.random() > 0.5 ? '#a78bfa' : '#f4f6fb',
    }));
  };
  resize();
  window.addEventListener('resize', resize);
  const draw = (t) => {
    ctx.clearRect(0, 0, w, h);
    for (const s of stars) {
      s.x += s.vx;
      s.y += s.vy;
      if (s.x < 0) s.x = w;
      if (s.x > w) s.x = 0;
      if (s.y < 0) s.y = h;
      if (s.y > h) s.y = 0;
      const tw = s.a * (0.65 + 0.35 * Math.sin(t * 0.0014 + s.p));
      ctx.globalAlpha = tw;
      ctx.fillStyle = s.c;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
      ctx.fill();
    }
    requestAnimationFrame(draw);
  };
  requestAnimationFrame(draw);
}
