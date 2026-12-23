import { api } from './api.js';
import {
  ICONS,
  buildAnimeCard,
  buildEmbedUrl,
  buildSkeletonGrid,
  closeModal,
  enhanceCards,
  esc,
  extractYouTubeId,
  fmtCountdown,
  fmtFormat,
  fmtStatus,
  fmtTime,
  openModal,
  renderTrailerModal,
  setDynamicAccent,
  toast,
} from './ui.js';

const GENRE_ORBS = [
  { name: 'Action', color: '#fb7185' },
  { name: 'Adventure', color: '#f59e0b' },
  { name: 'Sci-Fi', color: '#22d3ee' },
  { name: 'Fantasy', color: '#a78bfa' },
  { name: 'Romance', color: '#f472b6' },
  { name: 'Mystery', color: '#60a5fa' },
  { name: 'Psychological', color: '#c084fc' },
  { name: 'Thriller', color: '#f87171' },
  { name: 'Supernatural', color: '#38bdf8' },
  { name: 'Mecha', color: '#2dd4bf' },
  { name: 'Horror', color: '#ef4444' },
  { name: 'Comedy', color: '#facc15' },
  { name: 'Drama', color: '#818cf8' },
  { name: 'Slice of Life', color: '#34d399' },
  { name: 'Sports', color: '#fb923c' },
  { name: 'Music', color: '#e879f9' },
];

// Active timers/players cleanup registry
let _heroTimer = null;
let _hlsInstance = null;
let _localBlobUrl = null;

export function cleanupActiveView() {
  if (_heroTimer) {
    clearInterval(_heroTimer);
    _heroTimer = null;
  }
  if (_hlsInstance) {
    try { _hlsInstance.destroy(); } catch {}
    _hlsInstance = null;
  }
  if (_localBlobUrl) {
    try { URL.revokeObjectURL(_localBlobUrl); } catch {}
    _localBlobUrl = null;
  }
  document.getElementById('lights-overlay')?.classList.add('hidden');
}

function bindCardInteractions(container, animeMap, ctx) {
  container.querySelectorAll('[data-anime-id]').forEach((card) => {
    card.addEventListener('click', (e) => {
      if (e.target.closest('button')) return;
      ctx.navigate(`#/anime/${card.dataset.animeId}`);
    });
  });
  container.querySelectorAll('[data-watch-id]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      ctx.navigate(`#/watch/${btn.dataset.watchId}/1`);
    });
  });
  container.querySelectorAll('[data-quick-vault]').forEach((btn) => {
    btn.addEventListener('click', async (e) => {
      e.stopPropagation();
      const id = Number(btn.dataset.quickVault);
      const a = animeMap.get(id);
      if (!a) return;
      try {
        if (ctx.vaultIds.has(id)) {
          await api.removeVault(id);
          ctx.vaultIds.delete(id);
          btn.classList.remove('active');
          btn.innerHTML = ICONS.bookmark;
          toast(`Removed "${a.title}" from Vault`);
        } else {
          await api.saveVault({
            anime_id: a.id,
            mal_id: a.mal_id,
            title: a.title,
            cover_image: a.cover_image,
            banner_image: a.banner_image,
            accent_color: a.accent_color,
            format: a.format,
            year: a.year,
            total_episodes: a.episodes,
            average_score: a.average_score,
            genres: a.genres || [],
            status: 'PLAN_TO_WATCH',
          });
          ctx.vaultIds.add(id);
          btn.classList.add('active');
          btn.innerHTML = ICONS.bookmarkFill;
          toast(`Saved "${a.title}" to Vault`, 'success');
        }
        ctx.updateVaultBadge();
      } catch (err) {
        toast(err.message, 'error');
      }
    });
  });
  container.querySelectorAll('[data-shelf-prev], [data-shelf-next]').forEach((arrow) => {
    arrow.addEventListener('click', () => {
      const targetId = arrow.dataset.shelfPrev || arrow.dataset.shelfNext;
      const track = container.querySelector(`#${targetId}`);
      if (!track) return;
      const dir = arrow.dataset.shelfNext ? 1 : -1;
      track.scrollBy({ left: dir * track.clientWidth * 0.78, behavior: 'smooth' });
    });
  });
  enhanceCards(container);
}

/* =========================================================
   1. HOME VIEW
   ========================================================= */
export async function renderHomeView(main, ctx) {
  setDynamicAccent('#7c5cff');
  main.innerHTML = `
    <div style="padding-top:120px" class="container">
      <div class="skeleton" style="height:440px;margin-bottom:32px;border-radius:26px"></div>
      <div class="anime-grid">${buildSkeletonGrid(6)}</div>
    </div>
  `;

  let data, cartoonData = { items: [] };
  try {
    [data, cartoonData] = await Promise.all([api.home(), api.cartoons().catch(() => ({ items: [] }))]);
  } catch (err) {
    main.innerHTML = `<div class="container" style="padding-top:140px"><div class="empty-state"><h3>Portal Connection Interrupted</h3><p>${esc(err.message)}</p><br><button class="btn btn-primary" onclick="location.reload()">Retry Connection</button></div></div>`;
    return;
  }

  const allItems = [
    ...(data.hero || []),
    ...(data.trending || []),
    ...(data.seasonal || []),
    ...(data.top_rated || []),
    ...(data.popular || []),
    ...(data.upcoming || []),
    ...(data.movies || []),
  ];
  const animeMap = new Map();
  allItems.forEach((a) => a?.id && animeMap.set(a.id, a));

  const heroItems = data.hero || [];
  let activeSlide = 0;

  const shelfHtml = (id, kicker, title, items, { ranked = false, sort = 'TRENDING_DESC', extraParams = '' } = {}) => {
    if (!items?.length) return '';
    return `
      <section class="shelf container">
        <div class="shelf-head">
          <div class="shelf-title-wrap">
            <span class="shelf-kicker">${kicker}</span>
            <h2 class="shelf-title">${title}</h2>
          </div>
          <div class="shelf-controls">
            <button class="shelf-arrow" data-shelf-prev="${id}" aria-label="Scroll left">${ICONS.chevLeft}</button>
            <button class="shelf-arrow" data-shelf-next="${id}" aria-label="Scroll right">${ICONS.chevRight}</button>
            <button class="shelf-more" data-goto-discover="${sort}" data-extra="${esc(extraParams)}">View All</button>
          </div>
        </div>
        <div class="carousel-track ${ranked ? 'ranked-track' : ''}" id="${id}">
          ${items
            .map((a, idx) =>
              ranked
                ? `<div class="ranked-card"><div class="rank-num">${idx + 1}</div>${buildAnimeCard(a, { inVault: ctx.vaultIds.has(a.id) })}</div>`
                : buildAnimeCard(a, { inVault: ctx.vaultIds.has(a.id) })
            )
            .join('')}
        </div>
      </section>
    `;
  };

  const continueHtml = data.continue_watching?.length
    ? `
      <section class="shelf container">
        <div class="shelf-head">
          <div class="shelf-title-wrap">
            <span class="shelf-kicker">Resume Transmission</span>
            <h2 class="shelf-title">Continue Watching</h2>
          </div>
          <div class="shelf-controls">
            <button class="shelf-arrow" data-shelf-prev="track-continue">${ICONS.chevLeft}</button>
            <button class="shelf-arrow" data-shelf-next="track-continue">${ICONS.chevRight}</button>
          </div>
        </div>
        <div class="carousel-track continue-track" id="track-continue">
          ${data.continue_watching
            .map((h) => {
              const pct = h.duration_seconds > 0
                ? Math.min(100, Math.round((h.position_seconds / h.duration_seconds) * 100))
                : h.completed ? 100 : 12;
              return `
                <div class="continue-card" data-resume="${h.anime_id}/${h.episode_number}">
                  <div class="continue-thumb">
                    <img src="${esc(h.banner_image || h.cover_image || '')}" alt="${esc(h.title)}" loading="lazy" />
                    <div class="continue-play-ring"><span>${ICONS.play}</span></div>
                    <div class="continue-bar"><div class="continue-bar-fill" style="width:${pct}%"></div></div>
                  </div>
                  <div class="continue-body">
                    <div class="continue-title">${esc(h.title)}</div>
                    <div class="continue-sub">
                      <span>Episode ${h.episode_number}${h.total_episodes ? ` / ${h.total_episodes}` : ''}</span>
                      <span>${h.completed ? 'Watched' : `${pct}%`}</span>
                    </div>
                  </div>
                </div>
              `;
            })
            .join('')}
        </div>
      </section>
    `
    : '';

  main.innerHTML = `
    <div class="view-enter">
      <!-- HERO SPOTLIGHT -->
      <section class="hero" id="hero-carousel">
        <div class="hero-slides">
          ${heroItems
            .map(
              (a, i) => `
              <div class="hero-slide ${i === 0 ? 'active' : ''}" data-slide="${i}">
                <img class="hero-bg" src="${esc(a.banner_image || a.cover_image || '')}" alt="${esc(a.title)}" />
                <div class="hero-tint" style="background:radial-gradient(circle at 70% 35%, ${esc(a.accent_color || '#7c5cff')}, transparent 60%)"></div>
                <div class="hero-scrim"></div>
              </div>
            `
            )
            .join('')}
        </div>
        <div class="hero-content-wrap">
          <div class="hero-copy" id="hero-copy"></div>
          <div class="hero-thumbs">
            <div class="hero-thumb-strip">
              ${heroItems
                .map(
                  (a, i) => `
                  <button class="hero-thumb ${i === 0 ? 'active' : ''}" data-hero-pick="${i}" title="${esc(a.title)}">
                    <img src="${esc(a.cover_image || '')}" alt="${esc(a.title)}" />
                  </button>
                `
                )
                .join('')}
            </div>
            <div class="hero-progress" id="hero-progress">
              ${heroItems
                .map((_, i) => `<div class="hero-prog-seg ${i === 0 ? 'active' : ''}" data-hero-pick="${i}"><div class="hero-prog-fill"></div></div>`)
                .join('')}
            </div>
          </div>
        </div>
      </section>

      <!-- GENRE PORTAL ORBS -->
      <section class="genre-strip-section container">
        <div class="genre-strip">
          ${GENRE_ORBS.map(
            (g) => `
            <button class="genre-orb" data-genre-jump="${esc(g.name)}" style="--orb-color:${g.color}">
              <span class="genre-orb-dot"></span>${esc(g.name)}
            </button>`
          ).join('')}
        </div>
      </section>

      ${continueHtml}
      ${cartoonData.items?.length ? `
        <section class="shelf container">
          <div class="shelf-head">
            <div class="shelf-title-wrap">
              <span class="shelf-kicker">Official Free • Plays Inside Portal</span>
              <h2 class="shelf-title">Cartoon Theater</h2>
            </div>
            <div class="shelf-controls">
              <button class="shelf-arrow" data-shelf-prev="track-cartoons" aria-label="Scroll left">${ICONS.chevLeft}</button>
              <button class="shelf-arrow" data-shelf-next="track-cartoons" aria-label="Scroll right">${ICONS.chevRight}</button>
              <button class="shelf-more" id="home-goto-cartoons">View All</button>
            </div>
          </div>
          <div class="carousel-track continue-track" id="track-cartoons">
            ${cartoonData.items.map((c) => `
              <div class="continue-card" data-home-cartoon="${esc(c.slug)}">
                <div class="continue-thumb">
                  <img src="${esc(c.banner_image || c.cover_image)}" onerror="this.src='${esc(c.cover_image)}'" alt="${esc(c.title)}" loading="lazy" />
                  <div class="continue-play-ring"><span>${ICONS.play}</span></div>
                  <div class="card-badges-top">
                    <span class="card-badge airing">● IN-PORTAL</span>
                    <span class="card-badge score">★ ${c.rating}%</span>
                  </div>
                </div>
                <div class="continue-body">
                  <div class="continue-title">${esc(c.title)}</div>
                  <div class="continue-sub">
                    <span>${c.episode_count} Episodes</span>
                    <span>${esc(c.badge)}</span>
                  </div>
                </div>
              </div>
            `).join('')}
          </div>
        </section>
      ` : ''}
      ${shelfHtml('track-trending', 'Live Velocity', 'Trending Now', data.trending, { sort: 'TRENDING_DESC' })}
      ${shelfHtml('track-seasonal', `${data.season} ${data.year}`, 'Airing This Season', data.seasonal, { sort: 'POPULARITY_DESC', extraParams: `season=${data.season}&year=${data.year}` })}
      ${shelfHtml('track-top', 'Hall of Legends', 'Top Rated of All Time', data.top_rated.slice(0, 10), { ranked: true, sort: 'SCORE_DESC' })}
      ${shelfHtml('track-popular', 'Global Phenomenon', 'Most Popular', data.popular, { sort: 'POPULARITY_DESC' })}
      ${shelfHtml('track-movies', 'Cinema Archive', 'Acclaimed Anime Films', data.movies, { sort: 'POPULARITY_DESC', extraParams: 'formats=MOVIE' })}
      ${shelfHtml('track-upcoming', `${data.next_season} ${data.next_year}`, 'Upcoming Premieres', data.upcoming, { sort: 'POPULARITY_DESC', extraParams: 'status=NOT_YET_RELEASED' })}
    </div>
  `;

  const renderHeroCopy = (idx) => {
    const a = heroItems[idx];
    if (!a) return;
    setDynamicAccent(a.accent_color || '#7c5cff');
    const copy = main.querySelector('#hero-copy');
    const inVault = ctx.vaultIds.has(a.id);
    copy.innerHTML = `
      <div class="hero-eyebrow"><span class="hero-eyebrow-bar"></span>SPOTLIGHT #0${idx + 1} • ${esc(a.studios?.[0] || 'FEATURED ARCHIVE')}</div>
      <h1 class="hero-title">${esc(a.title)}</h1>
      <div class="hero-meta">
        ${a.average_score ? `<span class="chip chip-score">★ ${a.average_score}%</span>` : ''}
        ${a.status === 'RELEASING' ? `<span class="chip chip-live">Airing</span>` : ''}
        <span class="chip">${esc(fmtFormat(a.format))}</span>
        <span class="chip">${esc(a.year || 'TBA')}</span>
        ${a.episodes ? `<span class="chip">${a.episodes} Episodes</span>` : ''}
        ${(a.genres || []).slice(0, 3).map((g) => `<span class="chip chip-accent">${esc(g)}</span>`).join('')}
      </div>
      <p class="hero-desc">${esc(a.description || 'Step into this acclaimed series inside AnimePortal.')}</p>
      <div class="hero-actions">
        <button class="btn btn-primary" id="hero-watch-btn">${ICONS.play}<span>Watch Episodes</span></button>
        ${a.trailer?.id ? `<button class="btn btn-glass" id="hero-trailer-btn">${ICONS.film}<span>Trailer</span></button>` : ''}
        <button class="btn btn-glass" id="hero-detail-btn">${ICONS.info}<span>Details</span></button>
        <button class="btn btn-ghost btn-icon" id="hero-vault-btn" title="${inVault ? 'Remove from Vault' : 'Add to Vault'}">${inVault ? ICONS.bookmarkFill : ICONS.bookmark}</button>
      </div>
    `;
    copy.querySelector('#hero-watch-btn')?.addEventListener('click', () => ctx.navigate(`#/watch/${a.id}/1`));
    copy.querySelector('#hero-detail-btn')?.addEventListener('click', () => ctx.navigate(`#/anime/${a.id}`));
    copy.querySelector('#hero-trailer-btn')?.addEventListener('click', () => renderTrailerModal(a));
    copy.querySelector('#hero-vault-btn')?.addEventListener('click', async (e) => {
      const btn = e.currentTarget;
      if (ctx.vaultIds.has(a.id)) {
        await api.removeVault(a.id);
        ctx.vaultIds.delete(a.id);
        btn.innerHTML = ICONS.bookmark;
        toast(`Removed "${a.title}" from Vault`);
      } else {
        await api.saveVault({
          anime_id: a.id, mal_id: a.mal_id, title: a.title, cover_image: a.cover_image,
          banner_image: a.banner_image, accent_color: a.accent_color, format: a.format,
          year: a.year, total_episodes: a.episodes, average_score: a.average_score,
          genres: a.genres || [], status: 'PLAN_TO_WATCH',
        });
        ctx.vaultIds.add(a.id);
        btn.innerHTML = ICONS.bookmarkFill;
        toast(`Saved "${a.title}" to Vault`, 'success');
      }
      ctx.updateVaultBadge();
    });
  };

  const setSlide = (idx) => {
    activeSlide = idx;
    main.querySelectorAll('.hero-slide').forEach((s, i) => s.classList.toggle('active', i === idx));
    main.querySelectorAll('.hero-thumb').forEach((t, i) => t.classList.toggle('active', i === idx));
    main.querySelectorAll('.hero-prog-seg').forEach((p, i) => {
      p.classList.toggle('done', i < idx);
      p.classList.remove('active');
      if (i === idx) {
        void p.offsetWidth; // restart progress bar animation
        p.classList.add('active');
      }
    });
    renderHeroCopy(idx);
  };

  if (heroItems.length) {
    renderHeroCopy(0);
    main.querySelectorAll('[data-hero-pick]').forEach((el) => {
      el.addEventListener('click', () => {
        setSlide(Number(el.dataset.heroPick));
        restartHeroTimer();
      });
    });
    const restartHeroTimer = () => {
      if (_heroTimer) clearInterval(_heroTimer);
      _heroTimer = setInterval(() => setSlide((activeSlide + 1) % heroItems.length), 7000);
    };
    restartHeroTimer();
  }

  main.querySelectorAll('[data-genre-jump]').forEach((b) =>
    b.addEventListener('click', () => ctx.navigate(`#/discover?genres=${encodeURIComponent(b.dataset.genreJump)}`))
  );
  main.querySelectorAll('[data-goto-discover]').forEach((b) =>
    b.addEventListener('click', () => {
      const extra = b.dataset.extra ? `&${b.dataset.extra}` : '';
      ctx.navigate(`#/discover?sort=${encodeURIComponent(b.dataset.gotoDiscover)}${extra}`);
    })
  );
  main.querySelectorAll('[data-resume]').forEach((c) =>
    c.addEventListener('click', () => ctx.navigate(`#/watch/${c.dataset.resume}`))
  );
  main.querySelectorAll('[data-home-cartoon]').forEach((c) =>
    c.addEventListener('click', () => ctx.navigate(`#/cartoon/${c.dataset.homeCartoon}/1`))
  );
  main.querySelector('#home-goto-cartoons')?.addEventListener('click', () => ctx.navigate('#/cartoons'));

  bindCardInteractions(main, animeMap, ctx);
}

/* =========================================================
   2. DISCOVER & MULTI-FACET FILTER VIEW
   ========================================================= */
export async function renderDiscoverView(main, ctx, queryParams = new URLSearchParams()) {
  setDynamicAccent('#22d3ee');
  const filterOpts = ctx.filterOptions || (await api.filters().catch(() => null));
  ctx.filterOptions = filterOpts;

  const state = {
    search: queryParams.get('search') || '',
    genres: (queryParams.get('genres') || '').split(',').filter(Boolean),
    exclude_genres: (queryParams.get('exclude_genres') || '').split(',').filter(Boolean),
    year: queryParams.get('year') || '',
    year_from: queryParams.get('year_from') || '',
    year_to: queryParams.get('year_to') || '',
    season: queryParams.get('season') || 'ALL',
    formats: (queryParams.get('formats') || '').split(',').filter(Boolean),
    status: queryParams.get('status') || 'ALL',
    source: queryParams.get('source') || 'ALL',
    country: queryParams.get('country') || 'ALL',
    min_score: Number(queryParams.get('min_score') || 0),
    sort: queryParams.get('sort') || 'TRENDING_DESC',
    page: 1,
    view: localStorage.getItem('ap_discover_view') || 'grid',
    items: [],
    hasNext: false,
    total: 0,
  };

  const animeMap = new Map();
  const genresList = filterOpts?.genres || GENRE_ORBS.map((g) => g.name);
  const yearsList = filterOpts?.years || Array.from({ length: 87 }, (_, i) => 2026 - i);

  main.innerHTML = `
    <div class="view-enter container">
      <div class="page-header">
        <span class="shelf-kicker">Precision Catalog Engine</span>
        <h1 class="page-title">Discover <span>Every Anime</span></h1>
        <p class="page-subtitle">Filter across 20,000+ series, films, OVAs and ONAs by genre, release year, era, season, format, status, studio origin and score.</p>
      </div>

      <div class="discover-layout">
        <aside class="filter-panel" id="filter-panel">
          <div class="filter-panel-head">
            <h3>${ICONS.filter} Filter Console</h3>
            <button class="btn btn-ghost btn-sm" id="btn-reset-filters">Reset</button>
          </div>

          <div class="filter-group">
            <label class="filter-label">Keyword Search</label>
            <input type="text" id="f-search" class="filter-input" placeholder="Title, e.g. Attack on Titan..." value="${esc(state.search)}" />
          </div>

          <div class="filter-group">
            <label class="filter-label">Release Year &amp; Season</label>
            <div class="filter-row-2">
              <select id="f-year" class="filter-select">
                <option value="">Any Year</option>
                ${yearsList.map((y) => `<option value="${y}" ${String(state.year) === String(y) ? 'selected' : ''}>${y}</option>`).join('')}
              </select>
              <select id="f-season" class="filter-select">
                <option value="ALL">Any Season</option>
                ${['WINTER', 'SPRING', 'SUMMER', 'FALL'].map((s) => `<option value="${s}" ${state.season === s ? 'selected' : ''}>${s[0] + s.slice(1).toLowerCase()}</option>`).join('')}
              </select>
            </div>
            <div class="era-pills">
              ${[
                { label: '2020s', from: '2020', to: '2026' },
                { label: '2010s', from: '2010', to: '2019' },
                { label: '2000s', from: '2000', to: '2009' },
                { label: '90s', from: '1990', to: '1999' },
                { label: 'Classic', from: '1940', to: '1989' },
              ].map((e) => `<button class="chip-toggle ${state.year_from === e.from && state.year_to === e.to ? 'include' : ''}" data-era="${e.from}-${e.to}">${e.label}</button>`).join('')}
            </div>
          </div>

          <div class="filter-group">
            <label class="filter-label">Format</label>
            <div class="era-pills" id="f-formats">
              ${(filterOpts?.formats || [
                { value: 'TV', label: 'TV' },
                { value: 'MOVIE', label: 'Movie' },
                { value: 'OVA', label: 'OVA' },
                { value: 'ONA', label: 'ONA' },
                { value: 'SPECIAL', label: 'Special' },
              ])
                .map((f) => `<button class="chip-toggle ${state.formats.includes(f.value) ? 'include' : ''}" data-format="${f.value}">${esc(f.label)}</button>`)
                .join('')}
            </div>
          </div>

          <div class="filter-group">
            <label class="filter-label">Status &amp; Origin</label>
            <div class="filter-row-2">
              <select id="f-status" class="filter-select">
                <option value="ALL">Any Status</option>
                ${(filterOpts?.statuses || [])
                  .map((s) => `<option value="${s.value}" ${state.status === s.value ? 'selected' : ''}>${esc(s.label)}</option>`)
                  .join('')}
              </select>
              <select id="f-country" class="filter-select">
                <option value="ALL">All Origins</option>
                ${(filterOpts?.countries || [])
                  .map((c) => `<option value="${c.value}" ${state.country === c.value ? 'selected' : ''}>${esc(c.label)}</option>`)
                  .join('')}
              </select>
            </div>
          </div>

          <div class="filter-group">
            <label class="filter-label">Source Material</label>
            <select id="f-source" class="filter-select">
              <option value="ALL">Any Source</option>
              ${(filterOpts?.sources || [])
                .map((s) => `<option value="${s.value}" ${state.source === s.value ? 'selected' : ''}>${esc(s.label)}</option>`)
                .join('')}
            </select>
          </div>

          <div class="filter-group">
            <label class="filter-label">Minimum Score <strong id="f-score-val">${state.min_score > 0 ? `${state.min_score}%` : 'Any'}</strong></label>
            <input type="range" id="f-score" class="range-slider" min="0" max="90" step="5" value="${state.min_score}" />
          </div>

          <div class="filter-group">
            <label class="filter-label">Genres <span class="genre-hint">Click once include • twice exclude</span></label>
            <div class="era-pills" id="f-genres">
              ${genresList
                .map((g) => {
                  const cls = state.genres.includes(g) ? 'include' : state.exclude_genres.includes(g) ? 'exclude' : '';
                  return `<button class="chip-toggle ${cls}" data-genre="${esc(g)}">${esc(g)}</button>`;
                })
                .join('')}
            </div>
          </div>
        </aside>

        <section>
          <div class="discover-toolbar">
            <span class="results-count" id="discover-count">Scanning archive...</span>
            <div style="display:flex;align-items:center;gap:10px">
              <select id="f-sort" class="filter-select" style="width:175px;height:36px">
                ${(filterOpts?.sorts || [
                  { value: 'TRENDING_DESC', label: 'Trending' },
                  { value: 'POPULARITY_DESC', label: 'Most Popular' },
                  { value: 'SCORE_DESC', label: 'Highest Rated' },
                  { value: 'START_DATE_DESC', label: 'Newest First' },
                ])
                  .map((s) => `<option value="${s.value}" ${state.sort === s.value ? 'selected' : ''}>Sort: ${esc(s.label)}</option>`)
                  .join('')}
              </select>
              <div class="view-toggle">
                <button id="vt-grid" class="${state.view === 'grid' ? 'active' : ''}" title="Grid View">${ICONS.grid}</button>
                <button id="vt-list" class="${state.view === 'list' ? 'active' : ''}" title="List View">${ICONS.list}</button>
              </div>
            </div>
          </div>

          <div id="active-filters" class="active-filters-bar"></div>
          <div id="discover-results" class="${state.view === 'grid' ? 'anime-grid' : 'anime-list'}">${buildSkeletonGrid(12)}</div>
          <div class="load-more-wrap">
            <button id="btn-load-more" class="btn btn-glass hidden">Load More Titles</button>
          </div>
        </section>
      </div>
    </div>
  `;

  const syncHash = () => {
    const p = new URLSearchParams();
    if (state.search) p.set('search', state.search);
    if (state.genres.length) p.set('genres', state.genres.join(','));
    if (state.exclude_genres.length) p.set('exclude_genres', state.exclude_genres.join(','));
    if (state.year) p.set('year', state.year);
    if (state.year_from) p.set('year_from', state.year_from);
    if (state.year_to) p.set('year_to', state.year_to);
    if (state.season !== 'ALL') p.set('season', state.season);
    if (state.formats.length) p.set('formats', state.formats.join(','));
    if (state.status !== 'ALL') p.set('status', state.status);
    if (state.source !== 'ALL') p.set('source', state.source);
    if (state.country !== 'ALL') p.set('country', state.country);
    if (state.min_score > 0) p.set('min_score', state.min_score);
    if (state.sort !== 'TRENDING_DESC') p.set('sort', state.sort);
    const qs = p.toString();
    history.replaceState(null, '', qs ? `#/discover?${qs}` : '#/discover');
  };

  const renderActiveChips = () => {
    const bar = main.querySelector('#active-filters');
    const chips = [];
    if (state.search) chips.push({ k: 'search', label: `"${state.search}"` });
    state.genres.forEach((g) => chips.push({ k: `g:${g}`, label: g }));
    state.exclude_genres.forEach((g) => chips.push({ k: `xg:${g}`, label: `Not ${g}`, exc: true }));
    if (state.year) chips.push({ k: 'year', label: `Year: ${state.year}` });
    if (state.year_from && state.year_to) chips.push({ k: 'era', label: `${state.year_from}–${state.year_to}` });
    if (state.season !== 'ALL') chips.push({ k: 'season', label: state.season });
    state.formats.forEach((f) => chips.push({ k: `fmt:${f}`, label: fmtFormat(f) }));
    if (state.status !== 'ALL') chips.push({ k: 'status', label: fmtStatus(state.status) });
    if (state.country !== 'ALL') chips.push({ k: 'country', label: state.country });
    if (state.source !== 'ALL') chips.push({ k: 'source', label: state.source.replace(/_/g, ' ') });
    if (state.min_score > 0) chips.push({ k: 'score', label: `Score ≥ ${state.min_score}%` });

    bar.innerHTML = chips
      .map((c) => `<span class="active-chip ${c.exc ? 'exc' : ''}">${esc(c.label)}<button data-remove-chip="${esc(c.k)}">×</button></span>`)
      .join('');
    bar.querySelectorAll('[data-remove-chip]').forEach((btn) =>
      btn.addEventListener('click', () => {
        const k = btn.dataset.removeChip;
        if (k === 'search') { state.search = ''; main.querySelector('#f-search').value = ''; }
        else if (k.startsWith('g:')) state.genres = state.genres.filter((x) => x !== k.slice(2));
        else if (k.startsWith('xg:')) state.exclude_genres = state.exclude_genres.filter((x) => x !== k.slice(3));
        else if (k === 'year') { state.year = ''; main.querySelector('#f-year').value = ''; }
        else if (k === 'era') { state.year_from = ''; state.year_to = ''; }
        else if (k === 'season') { state.season = 'ALL'; main.querySelector('#f-season').value = 'ALL'; }
        else if (k.startsWith('fmt:')) state.formats = state.formats.filter((x) => x !== k.slice(4));
        else if (k === 'status') { state.status = 'ALL'; main.querySelector('#f-status').value = 'ALL'; }
        else if (k === 'country') { state.country = 'ALL'; main.querySelector('#f-country').value = 'ALL'; }
        else if (k === 'source') { state.source = 'ALL'; main.querySelector('#f-source').value = 'ALL'; }
        else if (k === 'score') { state.min_score = 0; main.querySelector('#f-score').value = 0; main.querySelector('#f-score-val').textContent = 'Any'; }
        refreshToggleStates();
        runQuery(true);
      })
    );
  };

  const refreshToggleStates = () => {
    main.querySelectorAll('[data-genre]').forEach((el) => {
      const g = el.dataset.genre;
      el.classList.toggle('include', state.genres.includes(g));
      el.classList.toggle('exclude', state.exclude_genres.includes(g));
    });
    main.querySelectorAll('[data-format]').forEach((el) => {
      el.classList.toggle('include', state.formats.includes(el.dataset.format));
    });
    main.querySelectorAll('[data-era]').forEach((el) => {
      const [from, to] = el.dataset.era.split('-');
      el.classList.toggle('include', state.year_from === from && state.year_to === to);
    });
  };

  const renderResults = () => {
    const host = main.querySelector('#discover-results');
    const loadBtn = main.querySelector('#btn-load-more');
    main.querySelector('#discover-count').textContent =
      state.items.length
        ? `Showing ${state.items.length}${state.total ? ` of ~${state.total.toLocaleString()}` : ''} titles`
        : '0 matching titles';
    loadBtn.classList.toggle('hidden', !state.hasNext);

    if (!state.items.length) {
      host.className = '';
      host.innerHTML = `<div class="empty-state"><h3>No matching anime found</h3><p>Try relaxing a genre, year, or minimum score filter.</p></div>`;
      return;
    }
    if (state.view === 'grid') {
      host.className = 'anime-grid';
      host.innerHTML = state.items.map((a) => buildAnimeCard(a, { inVault: ctx.vaultIds.has(a.id) })).join('');
    } else {
      host.className = 'anime-list';
      host.innerHTML = state.items
        .map(
          (a) => `
          <div class="list-card" data-anime-id="${a.id}">
            <img src="${esc(a.cover_image || '')}" alt="${esc(a.title)}" loading="lazy" />
            <div style="min-width:0">
              <div class="list-card-title">${esc(a.title)}</div>
              <div class="card-sub" style="margin-top:4px">
                <span>${esc(fmtFormat(a.format))}</span><span class="sep">•</span>
                <span>${esc(a.year || 'TBA')}</span><span class="sep">•</span>
                <span>${esc(a.episodes ? `${a.episodes} eps` : fmtStatus(a.status))}</span>
                ${a.studios?.[0] ? `<span class="sep">•</span><span>${esc(a.studios[0])}</span>` : ''}
              </div>
              <p class="list-card-desc">${esc(a.description || '')}</p>
              <div class="list-card-tags">${(a.genres || []).slice(0, 4).map((g) => `<span class="chip">${esc(g)}</span>`).join('')}</div>
            </div>
            <div class="list-card-right">
              ${a.average_score ? `<span class="chip chip-score">★ ${a.average_score}%</span>` : ''}
              <button class="btn btn-primary btn-sm" data-watch-id="${a.id}">${ICONS.play} Watch</button>
            </div>
          </div>
        `
        )
        .join('');
    }
    bindCardInteractions(host, animeMap, ctx);
  };

  let fetchSeq = 0;
  const runQuery = async (reset = true) => {
    const seq = ++fetchSeq;
    if (reset) {
      state.page = 1;
      state.items = [];
      main.querySelector('#discover-results').className = 'anime-grid';
      main.querySelector('#discover-results').innerHTML = buildSkeletonGrid(12);
    }
    renderActiveChips();
    syncHash();
    try {
      const res = await api.discover({
        page: state.page,
        per_page: 24,
        search: state.search,
        genres: state.genres,
        exclude_genres: state.exclude_genres,
        year: state.year,
        year_from: state.year_from,
        year_to: state.year_to,
        season: state.season,
        formats: state.formats,
        status: state.status,
        source: state.source,
        country: state.country,
        min_score: state.min_score > 0 ? state.min_score : undefined,
        sort: state.sort,
      });
      if (seq !== fetchSeq) return;
      const items = res.items || [];
      items.forEach((a) => animeMap.set(a.id, a));
      state.items = reset ? items : [...state.items, ...items];
      state.hasNext = Boolean(res.page_info?.hasNextPage);
      state.total = res.page_info?.total || state.items.length;
      renderResults();
    } catch (err) {
      if (seq !== fetchSeq) return;
      toast(err.message, 'error');
      main.querySelector('#discover-results').innerHTML = `<div class="empty-state"><h3>Query failed</h3><p>${esc(err.message)}</p></div>`;
    }
  };

  // Bind controls
  let searchTimer = null;
  main.querySelector('#f-search').addEventListener('input', (e) => {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => { state.search = e.target.value.trim(); runQuery(true); }, 360);
  });
  main.querySelector('#f-year').addEventListener('change', (e) => {
    state.year = e.target.value;
    if (state.year) { state.year_from = ''; state.year_to = ''; }
    refreshToggleStates();
    runQuery(true);
  });
  main.querySelector('#f-season').addEventListener('change', (e) => { state.season = e.target.value; runQuery(true); });
  main.querySelector('#f-status').addEventListener('change', (e) => { state.status = e.target.value; runQuery(true); });
  main.querySelector('#f-country').addEventListener('change', (e) => { state.country = e.target.value; runQuery(true); });
  main.querySelector('#f-source').addEventListener('change', (e) => { state.source = e.target.value; runQuery(true); });
  main.querySelector('#f-sort').addEventListener('change', (e) => { state.sort = e.target.value; runQuery(true); });

  const scoreSlider = main.querySelector('#f-score');
  scoreSlider.addEventListener('input', (e) => {
    const v = Number(e.target.value);
    main.querySelector('#f-score-val').textContent = v > 0 ? `${v}%` : 'Any';
  });
  scoreSlider.addEventListener('change', (e) => { state.min_score = Number(e.target.value); runQuery(true); });

  main.querySelectorAll('[data-era]').forEach((btn) =>
    btn.addEventListener('click', () => {
      const [from, to] = btn.dataset.era.split('-');
      if (state.year_from === from && state.year_to === to) {
        state.year_from = ''; state.year_to = '';
      } else {
        state.year_from = from; state.year_to = to; state.year = '';
        main.querySelector('#f-year').value = '';
      }
      refreshToggleStates();
      runQuery(true);
    })
  );
  main.querySelectorAll('[data-format]').forEach((btn) =>
    btn.addEventListener('click', () => {
      const f = btn.dataset.format;
      state.formats = state.formats.includes(f) ? state.formats.filter((x) => x !== f) : [...state.formats, f];
      refreshToggleStates();
      runQuery(true);
    })
  );
  main.querySelectorAll('[data-genre]').forEach((btn) =>
    btn.addEventListener('click', () => {
      const g = btn.dataset.genre;
      if (state.genres.includes(g)) {
        state.genres = state.genres.filter((x) => x !== g);
        state.exclude_genres.push(g);
      } else if (state.exclude_genres.includes(g)) {
        state.exclude_genres = state.exclude_genres.filter((x) => x !== g);
      } else {
        state.genres.push(g);
      }
      refreshToggleStates();
      runQuery(true);
    })
  );

  main.querySelector('#btn-reset-filters').addEventListener('click', () => {
    state.search = ''; state.genres = []; state.exclude_genres = [];
    state.year = ''; state.year_from = ''; state.year_to = '';
    state.season = 'ALL'; state.formats = []; state.status = 'ALL';
    state.source = 'ALL'; state.country = 'ALL'; state.min_score = 0; state.sort = 'TRENDING_DESC';
    main.querySelector('#f-search').value = '';
    main.querySelector('#f-year').value = '';
    main.querySelector('#f-season').value = 'ALL';
    main.querySelector('#f-status').value = 'ALL';
    main.querySelector('#f-country').value = 'ALL';
    main.querySelector('#f-source').value = 'ALL';
    main.querySelector('#f-sort').value = 'TRENDING_DESC';
    main.querySelector('#f-score').value = 0;
    main.querySelector('#f-score-val').textContent = 'Any';
    refreshToggleStates();
    runQuery(true);
  });

  main.querySelector('#vt-grid').addEventListener('click', () => {
    state.view = 'grid'; localStorage.setItem('ap_discover_view', 'grid');
    main.querySelector('#vt-grid').classList.add('active');
    main.querySelector('#vt-list').classList.remove('active');
    renderResults();
  });
  main.querySelector('#vt-list').addEventListener('click', () => {
    state.view = 'list'; localStorage.setItem('ap_discover_view', 'list');
    main.querySelector('#vt-list').classList.add('active');
    main.querySelector('#vt-grid').classList.remove('active');
    renderResults();
  });
  main.querySelector('#btn-load-more').addEventListener('click', async () => {
    state.page += 1;
    await runQuery(false);
  });

  runQuery(true);
}

/* =========================================================
   3. AIRING SCHEDULE VIEW
   ========================================================= */
export async function renderScheduleView(main, ctx) {
  setDynamicAccent('#34d399');
  main.innerHTML = `<div class="container view-enter"><div class="page-header"><span class="shelf-kicker">Broadcast Telemetry</span><h1 class="page-title">Airing <span>Schedule</span></h1><p class="page-subtitle">Live 7-day episode release timeline in your local timezone.</p></div><div class="schedule-grid">${buildSkeletonGrid(8)}</div></div>`;

  let data;
  try {
    data = await api.schedule(7);
  } catch (err) {
    main.innerHTML = `<div class="container" style="padding-top:140px"><div class="empty-state"><h3>Schedule unavailable</h3><p>${esc(err.message)}</p></div></div>`;
    return;
  }

  // Group by local day key
  const buckets = new Map();
  const nowSec = Math.floor(Date.now() / 1000);
  (data.items || []).forEach((item) => {
    const dt = new Date(item.airing_at * 1000);
    const key = dt.toLocaleDateString('en-CA'); // YYYY-MM-DD
    if (!buckets.has(key)) {
      buckets.set(key, {
        key,
        name: dt.toLocaleDateString(undefined, { weekday: 'short' }),
        date: dt.toLocaleDateString(undefined, { month: 'short', day: 'numeric' }),
        items: [],
      });
    }
    buckets.get(key).items.push(item);
  });

  const days = Array.from(buckets.values());
  let selectedDay = days[0]?.key;

  const renderGrid = () => {
    const bucket = buckets.get(selectedDay);
    const host = main.querySelector('#sched-grid');
    if (!bucket?.items?.length) {
      host.innerHTML = `<div class="empty-state"><h3>No scheduled releases</h3></div>`;
      return;
    }
    const sorted = [...bucket.items].sort((a, b) => a.airing_at - b.airing_at);
    host.innerHTML = sorted
      .map((row) => {
        const dt = new Date(row.airing_at * 1000);
        const timeStr = dt.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
        const diff = row.airing_at - nowSec;
        const badge = diff > 0 ? `in ${fmtCountdown(diff)}` : 'Aired';
        return `
          <div class="sched-card" data-anime-id="${row.anime.id}">
            <img src="${esc(row.anime.cover_image || '')}" alt="${esc(row.anime.title)}" loading="lazy" />
            <div class="sched-info">
              <div>
                <div class="sched-time"><span>${timeStr}</span><span class="chip ${diff > 0 ? 'chip-accent' : ''}" style="padding:2px 8px;font-size:10px">${badge}</span></div>
                <div class="sched-title">${esc(row.anime.title)}</div>
              </div>
              <div class="sched-ep">Episode ${row.episode}${row.anime.studios?.[0] ? ` • ${esc(row.anime.studios[0])}` : ''}</div>
            </div>
          </div>
        `;
      })
      .join('');
    host.querySelectorAll('[data-anime-id]').forEach((el) =>
      el.addEventListener('click', () => ctx.navigate(`#/anime/${el.dataset.animeId}`))
    );
  };

  main.innerHTML = `
    <div class="container view-enter" style="padding-bottom:60px">
      <div class="page-header">
        <span class="shelf-kicker">Broadcast Telemetry</span>
        <h1 class="page-title">Airing <span>Schedule</span></h1>
        <p class="page-subtitle">Real-time 7-day episode release radar synchronized to your local timezone.</p>
      </div>
      <div class="day-tabs">
        ${days
          .map(
            (d, i) => `
          <button class="day-tab ${d.key === selectedDay ? 'active' : ''}" data-day="${d.key}">
            <div class="dt-name">${i === 0 ? 'Today' : i === 1 ? 'Tomorrow' : d.name}</div>
            <div class="dt-date">${d.date} • ${d.items.length} eps</div>
          </button>`
          )
          .join('')}
      </div>
      <div class="schedule-grid" id="sched-grid"></div>
    </div>
  `;

  main.querySelectorAll('[data-day]').forEach((btn) =>
    btn.addEventListener('click', () => {
      selectedDay = btn.dataset.day;
      main.querySelectorAll('[data-day]').forEach((b) => b.classList.toggle('active', b === btn));
      renderGrid();
    })
  );
  renderGrid();
}

/* =========================================================
   4. ANIME DETAIL VIEW
   ========================================================= */
export async function renderDetailView(main, ctx, animeId) {
  main.innerHTML = `<div class="container" style="padding-top:130px"><div class="skeleton" style="height:420px;border-radius:26px"></div></div>`;

  let a;
  try {
    a = await api.anime(animeId);
  } catch (err) {
    main.innerHTML = `<div class="container" style="padding-top:140px"><div class="empty-state"><h3>Anime not found</h3><p>${esc(err.message)}</p></div></div>`;
    return;
  }

  setDynamicAccent(a.accent_color || '#7c5cff');
  let vault = a.vault_entry || null;
  let vaLang = 'jp';

  const score = a.average_score || 0;
  const circ = 2 * Math.PI * 27;
  const offset = circ - (score / 100) * circ;
  const scoreColor = score >= 80 ? '#34d399' : score >= 65 ? '#f5c451' : '#fb7185';
  const nextEp = a.next_airing_episode;
  const streamLinks = (a.external_links || []).filter((l) => l.type === 'STREAMING' || ['Crunchyroll', 'Netflix', 'HIDIVE', 'Hulu', 'Disney Plus', 'YouTube', 'Amazon Prime Video', 'Bilibili', 'Muse Asia'].includes(l.site));
  const otherLinks = (a.external_links || []).filter((l) => !streamLinks.includes(l)).slice(0, 6);

  const animeMap = new Map();
  (a.recommendations || []).forEach((r) => animeMap.set(r.id, r));
  (a.relations || []).forEach((r) => animeMap.set(r.id, r));

  main.innerHTML = `
    <div class="view-enter">
      <section class="detail-hero">
        <img class="detail-banner" src="${esc(a.banner_image || a.cover_image || '')}" alt="${esc(a.title)}" />
        <div class="detail-scrim"></div>
        <div class="container detail-top-grid">
          <div class="detail-poster-wrap">
            <img class="detail-poster" src="${esc(a.cover_image || '')}" alt="${esc(a.title)}" />
          </div>
          <div>
            <div style="display:flex;flex-wrap:wrap;gap:8px;margin-bottom:14px">
              ${a.status === 'RELEASING' ? `<span class="chip chip-live">Airing Now</span>` : `<span class="chip">${esc(fmtStatus(a.status))}</span>`}
              <span class="chip">${esc(fmtFormat(a.format))}</span>
              ${a.season && a.year ? `<span class="chip">${esc(a.season)} ${a.year}</span>` : a.year ? `<span class="chip">${a.year}</span>` : ''}
              ${nextEp ? `<span class="chip chip-accent">Ep ${nextEp.episode} in ${fmtCountdown(nextEp.timeUntilAiring)}</span>` : ''}
            </div>
            <h1 class="detail-title">${esc(a.title)}</h1>
            ${a.title_native || (a.title_romaji && a.title_romaji !== a.title) ? `<div class="detail-native">${esc(a.title_romaji || '')}${a.title_native ? ` • ${esc(a.title_native)}` : ''}</div>` : ''}

            <div class="detail-score-row">
              <div class="score-ring">
                <svg viewBox="0 0 66 66">
                  <circle class="score-ring-bg" cx="33" cy="33" r="27"></circle>
                  <circle class="score-ring-val" cx="33" cy="33" r="27" stroke="${scoreColor}" stroke-dasharray="${circ}" stroke-dashoffset="${circ}" id="detail-ring"></circle>
                </svg>
                <span>${score ? `${score}%` : '—'}</span>
              </div>
              <div style="font-size:13px;color:var(--text-secondary)">
                <div><strong style="color:#fff">${(a.popularity || 0).toLocaleString()}</strong> members</div>
                <div style="margin-top:3px"><strong style="color:#fff">${(a.favourites || 0).toLocaleString()}</strong> favorites</div>
              </div>
              <div style="display:flex;flex-wrap:wrap;gap:6px">
                ${(a.genres || []).map((g) => `<button class="chip chip-accent" data-detail-genre="${esc(g)}">${esc(g)}</button>`).join('')}
              </div>
            </div>

            <p class="detail-desc">${esc(a.description || 'No synopsis available yet.')}</p>

            <div class="detail-actions">
              <button class="btn btn-primary" id="btn-watch-now">
                ${ICONS.play}
                <span>${a.last_watched_episode ? `Resume Ep ${a.last_watched_episode}` : 'Watch Episodes'}</span>
              </button>
              ${a.trailer?.id ? `<button class="btn btn-glass" id="btn-detail-trailer">${ICONS.film}<span>Official Trailer</span></button>` : ''}
              <button class="btn btn-glass btn-icon" id="btn-detail-fav" title="Toggle Favorite">${vault?.is_favorite ? ICONS.heartFill : ICONS.heart}</button>
              <button class="btn btn-ghost" id="btn-detail-back">${ICONS.arrowLeft}<span>Back</span></button>
            </div>
          </div>
        </div>
      </section>

      <div class="container detail-body-grid">
        <!-- LEFT SIDEBAR -->
        <aside style="display:flex;flex-direction:column;gap:20px">
          <div class="glass-card">
            <h3 style="font-family:var(--font-heading);font-size:14px;margin-bottom:12px">Personal Vault</h3>
            <select id="vault-status-select" class="filter-select" style="margin-bottom:12px">
              <option value="">+ Add to Vault...</option>
              ${['WATCHING', 'PLAN_TO_WATCH', 'COMPLETED', 'ON_HOLD', 'DROPPED']
                .map((s) => `<option value="${s}" ${vault?.status === s ? 'selected' : ''}>${fmtStatus(s)}</option>`)
                .join('')}
            </select>
            <div style="font-family:var(--font-mono);font-size:10.5px;color:var(--text-muted);text-transform:uppercase;margin-bottom:6px">Your Rating (1–10)</div>
            <div class="rating-stars" id="vault-rating-stars">
              ${Array.from({ length: 10 }, (_, i) => i + 1)
                .map((n) => `<button class="rating-star ${vault?.user_rating === n ? 'active' : ''}" data-rate="${n}">${n}</button>`)
                .join('')}
            </div>
            <textarea id="vault-notes" class="filter-input" style="height:78px;padding:10px;margin-top:12px;resize:vertical" placeholder="Personal notes...">${esc(vault?.notes || '')}</textarea>
            <div style="display:flex;gap:8px;margin-top:10px">
              <button class="btn btn-glass btn-sm" style="flex:1" id="btn-save-notes">Save Note</button>
              ${vault ? `<button class="btn btn-danger btn-sm" id="btn-remove-vault">Remove</button>` : ''}
            </div>
            <div style="margin-top:12px;font-size:12px;color:var(--text-muted)">
              Watched episodes: <strong style="color:var(--accent-2)">${a.watched_count || 0}</strong>${a.episodes ? ` / ${a.episodes}` : ''}
            </div>
          </div>

          <div class="glass-card">
            <h3 style="font-family:var(--font-heading);font-size:14px;margin-bottom:12px">Archive Telemetry</h3>
            <div class="meta-list">
              <div class="meta-row"><span>Format</span><span>${esc(fmtFormat(a.format))}</span></div>
              <div class="meta-row"><span>Episodes</span><span>${esc(a.episodes || 'Ongoing / TBA')}</span></div>
              <div class="meta-row"><span>Duration</span><span>${a.duration ? `${a.duration} min` : '—'}</span></div>
              <div class="meta-row"><span>Status</span><span>${esc(fmtStatus(a.status))}</span></div>
              <div class="meta-row"><span>Source</span><span>${esc((a.source || '—').replace(/_/g, ' '))}</span></div>
              <div class="meta-row"><span>Country</span><span>${esc(a.country || 'JP')}</span></div>
              <div class="meta-row"><span>Studios</span><span>${esc((a.studios || []).join(', ') || '—')}</span></div>
            </div>
          </div>

          ${streamLinks.length ? `
          <div class="glass-card">
            <h3 style="font-family:var(--font-heading);font-size:14px">Official Streaming</h3>
            <div class="platform-links">
              ${streamLinks.map((l) => `<a class="platform-pill" href="${esc(l.url)}" target="_blank" rel="noopener noreferrer" style="--p-color:${esc(l.color || '#22d3ee')}"><span class="platform-dot"></span>${esc(l.site)}${ICONS.external.replace('<svg', '<svg style="width:12px;height:12px;opacity:.6"')}</a>`).join('')}
            </div>
          </div>` : ''}

          ${otherLinks.length ? `
          <div class="glass-card">
            <h3 style="font-family:var(--font-heading);font-size:14px">Official Links</h3>
            <div class="platform-links">
              ${otherLinks.map((l) => `<a class="platform-pill" href="${esc(l.url)}" target="_blank" rel="noopener noreferrer">${esc(l.site)}</a>`).join('')}
            </div>
          </div>` : ''}

          ${a.tags?.length ? `
          <div class="glass-card">
            <h3 style="font-family:var(--font-heading);font-size:14px;margin-bottom:10px">Tags <span style="font-size:11px;color:var(--text-muted);font-weight:400">(hover blurred for spoilers)</span></h3>
            <div class="tag-cloud">
              ${a.tags.slice(0, 18).map((t) => `<span class="tag-pill ${t.isMediaSpoiler ? 'spoiler' : ''}">${esc(t.name)}</span>`).join('')}
            </div>
          </div>` : ''}
        </aside>

        <!-- RIGHT CONTENT -->
        <div style="display:flex;flex-direction:column;gap:34px;min-width:0">
          ${a.relations?.length ? `
          <section>
            <span class="shelf-kicker">Connected Universe</span>
            <h2 class="shelf-title" style="margin:4px 0 16px">Relations &amp; Franchise</h2>
            <div class="carousel-track">
              ${a.relations.map((r) => `
                <div>
                  <div style="font-family:var(--font-mono);font-size:10px;color:var(--accent-2);margin-bottom:5px;letter-spacing:.12em">${esc((r.relation_type || '').replace(/_/g, ' '))}</div>
                  ${buildAnimeCard(r, { inVault: ctx.vaultIds.has(r.id), reveal: false })}
                </div>
              `).join('')}
            </div>
          </section>` : ''}

          ${a.characters?.length ? `
          <section>
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:16px">
              <div>
                <span class="shelf-kicker">Ensemble Cast</span>
                <h2 class="shelf-title" style="margin-top:4px">Characters &amp; Voice Actors</h2>
              </div>
              <div class="view-toggle">
                <button id="va-jp" class="active" style="font-size:11.5px;padding:6px 12px">JP</button>
                <button id="va-en" style="font-size:11.5px;padding:6px 12px">EN</button>
              </div>
            </div>
            <div class="chars-grid" id="chars-grid"></div>
          </section>` : ''}

          ${a.recommendations?.length ? `
          <section>
            <span class="shelf-kicker">Neural Match</span>
            <h2 class="shelf-title" style="margin:4px 0 16px">Recommended For You</h2>
            <div class="carousel-track">
              ${a.recommendations.map((r) => buildAnimeCard(r, { inVault: ctx.vaultIds.has(r.id) })).join('')}
            </div>
          </section>` : ''}
        </div>
      </div>
    </div>
  `;

  // Animate score ring
  requestAnimationFrame(() => {
    const ring = main.querySelector('#detail-ring');
    if (ring) ring.style.strokeDashoffset = String(offset);
  });

  // Render characters
  const renderChars = () => {
    const grid = main.querySelector('#chars-grid');
    if (!grid) return;
    grid.innerHTML = a.characters
      .map((c) => {
        const va = vaLang === 'en' ? (c.va_en || c.va_jp) : (c.va_jp || c.va_en);
        return `
          <div class="char-card">
            <div class="char-side">
              <img src="${esc(c.image || '')}" alt="${esc(c.name)}" loading="lazy" />
              <div>
                <div class="char-name">${esc(c.name)}</div>
                <div class="char-role">${esc(c.role || '')}</div>
              </div>
            </div>
            ${va ? `
            <div class="char-side va">
              <img src="${esc(va.image || '')}" alt="${esc(va.name)}" loading="lazy" />
              <div>
                <div class="char-name">${esc(va.name)}</div>
                <div class="char-role">${va === c.va_en ? 'English' : 'Japanese'}</div>
              </div>
            </div>` : ''}
          </div>
        `;
      })
      .join('');
  };
  renderChars();
  main.querySelector('#va-jp')?.addEventListener('click', () => {
    vaLang = 'jp';
    main.querySelector('#va-jp').classList.add('active');
    main.querySelector('#va-en').classList.remove('active');
    renderChars();
  });
  main.querySelector('#va-en')?.addEventListener('click', () => {
    vaLang = 'en';
    main.querySelector('#va-en').classList.add('active');
    main.querySelector('#va-jp').classList.remove('active');
    renderChars();
  });

  // Save Vault helper
  const saveVaultState = async (patch) => {
    const payload = {
      anime_id: a.id,
      mal_id: a.mal_id,
      title: a.title,
      cover_image: a.cover_image,
      banner_image: a.banner_image,
      accent_color: a.accent_color,
      format: a.format,
      year: a.year,
      total_episodes: a.episodes,
      average_score: a.average_score,
      genres: a.genres || [],
      status: vault?.status || 'PLAN_TO_WATCH',
      ...patch,
    };
    vault = await api.saveVault(payload);
    ctx.vaultIds.add(a.id);
    ctx.updateVaultBadge();
    return vault;
  };

  main.querySelector('#btn-watch-now').addEventListener('click', () =>
    ctx.navigate(`#/watch/${a.id}/${a.last_watched_episode || 1}`)
  );
  main.querySelector('#btn-detail-trailer')?.addEventListener('click', () => renderTrailerModal(a));
  main.querySelector('#btn-detail-back').addEventListener('click', () => history.back());
  main.querySelectorAll('[data-detail-genre]').forEach((b) =>
    b.addEventListener('click', () => ctx.navigate(`#/discover?genres=${encodeURIComponent(b.dataset.detailGenre)}`))
  );
  main.querySelector('#btn-detail-fav').addEventListener('click', async (e) => {
    const nextFav = !vault?.is_favorite;
    await saveVaultState({ is_favorite: nextFav });
    e.currentTarget.innerHTML = nextFav ? ICONS.heartFill : ICONS.heart;
    toast(nextFav ? 'Added to Favorites' : 'Removed from Favorites', 'success');
  });
  main.querySelector('#vault-status-select').addEventListener('change', async (e) => {
    if (!e.target.value) return;
    await saveVaultState({ status: e.target.value });
    toast(`Status updated: ${fmtStatus(e.target.value)}`, 'success');
  });
  main.querySelectorAll('[data-rate]').forEach((btn) =>
    btn.addEventListener('click', async () => {
      const r = Number(btn.dataset.rate);
      await saveVaultState({ user_rating: r });
      main.querySelectorAll('[data-rate]').forEach((x) => x.classList.toggle('active', Number(x.dataset.rate) === r));
      toast(`Rated ${r}/10`, 'success');
    })
  );
  main.querySelector('#btn-save-notes').addEventListener('click', async () => {
    const notes = main.querySelector('#vault-notes').value;
    await saveVaultState({ notes });
    toast('Personal note saved', 'success');
  });
  main.querySelector('#btn-remove-vault')?.addEventListener('click', async () => {
    await api.removeVault(a.id);
    ctx.vaultIds.delete(a.id);
    ctx.updateVaultBadge();
    vault = null;
    toast('Removed from Vault');
    renderDetailView(main, ctx, animeId);
  });

  bindCardInteractions(main, animeMap, ctx);
}

/* =========================================================
   5. QUANTUM THEATER WATCH VIEW
   ========================================================= */
export async function renderWatchView(main, ctx, animeId, epNumber = 1) {
  main.innerHTML = `<div class="container watch-stage-wrap"><div class="skeleton" style="height:540px;border-radius:22px"></div></div>`;

  let anime, epRes;
  try {
    [anime, epRes] = await Promise.all([api.anime(animeId), api.episodes(animeId)]);
  } catch (err) {
    main.innerHTML = `<div class="container" style="padding-top:140px"><div class="empty-state"><h3>Theater failed to load</h3><p>${esc(err.message)}</p></div></div>`;
    return;
  }

  setDynamicAccent(anime.accent_color || '#7c5cff');
  const episodes = epRes.episodes || [];
  let currentNum = Math.min(Math.max(1, Number(epNumber) || 1), Math.max(1, episodes.length));
  let searchFilter = '';
  const batchSize = 50;
  let activeBatch = Math.floor((currentNum - 1) / batchSize);
  let autoNext = localStorage.getItem('ap_autonext') !== '0';
  let lightsOff = false;
  let playerMode = 'stream'; // 'stream' | 'trailer' | 'local'

  const streamLinks = (anime.external_links || []).filter(
    (l) => l.type === 'STREAMING' || ['Crunchyroll', 'Netflix', 'HIDIVE', 'Hulu', 'Disney Plus', 'YouTube', 'Amazon Prime Video', 'Bilibili', 'Muse Asia'].includes(l.site)
  );

  const getCurrentEp = () => episodes.find((e) => e.number === currentNum) || episodes[0];

  const batchCount = Math.ceil(episodes.length / batchSize);

  main.innerHTML = `
    <div class="container watch-stage-wrap view-enter">
      <div class="watch-topbar">
        <div class="watch-breadcrumb">
          <button class="btn btn-ghost btn-sm" id="w-back-detail">${ICONS.arrowLeft} Details</button>
          <span>/</span>
          <strong id="w-anime-title">${esc(anime.title)}</strong>
        </div>
        <div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center">
          <button class="btn btn-glass btn-sm" id="w-add-stream">${ICONS.plus}<span>Attach Stream URL</span></button>
          <button class="btn btn-ghost btn-sm" id="w-lights">${ICONS.sun}<span>Lights</span></button>
          <button class="btn btn-ghost btn-sm" id="w-autonext">Auto-Next: ${autoNext ? 'ON' : 'OFF'}</button>
        </div>
      </div>

      <div class="watch-grid">
        <div class="player-shell">
          <div class="player-ambient"></div>
          <div class="player-frame-box" id="player-stage"></div>

          <div class="player-mode-bar">
            <div class="mode-pills">
              <button class="mode-pill active" data-pmode="stream">Episode Player</button>
              ${anime.trailer?.id ? `<button class="mode-pill" data-pmode="trailer">Official Trailer / PV</button>` : ''}
              <button class="mode-pill" data-pmode="local">${ICONS.upload.replace('<svg', '<svg style="width:13px;height:13px;vertical-align:-2px;margin-right:4px"')}Local Video</button>
            </div>
            <div style="display:flex;gap:8px">
              <button class="btn btn-ghost btn-sm" id="w-prev-ep">${ICONS.chevLeft} Prev</button>
              <button class="btn btn-primary btn-sm" id="w-next-ep">Next ${ICONS.chevRight}</button>
            </div>
          </div>

          <div class="ep-info-box" id="ep-info-box"></div>
        </div>

        <aside class="ep-sidebar">
          <div class="ep-sidebar-head">
            <div style="display:flex;justify-content:space-between;align-items:center">
              <h3 style="font-family:var(--font-heading);font-size:15px">Episodes <span style="color:var(--text-muted);font-weight:400">(${episodes.length})</span></h3>
              <button class="btn btn-ghost btn-sm" id="w-mark-prev" title="Mark all episodes up to current as watched">Mark ≤ Ep</button>
            </div>
            <input id="ep-search" class="filter-input" style="height:36px;font-size:12.5px" placeholder="Search episode # or title..." />
            ${batchCount > 1 ? `
              <div class="ep-range-bar" id="ep-range-bar">
                ${Array.from({ length: batchCount }, (_, i) => {
                  const s = i * batchSize + 1;
                  const e = Math.min(episodes.length, (i + 1) * batchSize);
                  return `<button class="ep-range-btn ${i === activeBatch ? 'active' : ''}" data-batch="${i}">${s}–${e}</button>`;
                }).join('')}
              </div>` : ''}
          </div>
          <div class="ep-list" id="ep-list"></div>
        </aside>
      </div>
    </div>
  `;

  const saveWatchProgress = async (ep, pos = 0, dur = 0, completed = false) => {
    try {
      await api.saveHistory({
        anime_id: anime.id,
        episode_number: ep.number,
        episode_title: ep.title,
        title: anime.title,
        cover_image: anime.cover_image,
        banner_image: anime.banner_image,
        accent_color: anime.accent_color,
        total_episodes: anime.episodes,
        position_seconds: pos,
        duration_seconds: dur,
        completed,
      });
    } catch {}
  };

  const renderVideoStage = (ep) => {
    if (_hlsInstance) { try { _hlsInstance.destroy(); } catch {} _hlsInstance = null; }
    const stage = main.querySelector('#player-stage');

    if (playerMode === 'trailer' && anime.trailer?.id) {
      const src = buildEmbedUrl(anime.trailer.site, anime.trailer.id);
      stage.innerHTML = `<iframe src="${src}" title="${esc(anime.title)} Official Trailer" referrerpolicy="strict-origin-when-cross-origin" allow="autoplay; encrypted-media; fullscreen; picture-in-picture; web-share" allowfullscreen></iframe>`;
      return;
    }

    if (playerMode === 'local') {
      stage.innerHTML = `
        <div class="player-empty">
          <img class="player-empty-bg" src="${esc(ep?.thumbnail || anime.banner_image || anime.cover_image || '')}" alt="" />
          <div class="player-empty-inner">
            <h3 style="font-family:var(--font-display);font-size:20px">Local Quantum Player</h3>
            <p style="font-size:13.5px;color:var(--text-secondary)">Load any local MP4, WebM, or MKV episode file from your computer to watch right inside AnimePortal with ambient cinema lighting &amp; progress tracking.</p>
            <input type="file" id="local-video-input" accept="video/*" class="hidden" />
            <button class="btn btn-primary" id="local-video-trigger">${ICONS.upload}<span>Select Video File</span></button>
          </div>
        </div>
      `;
      stage.querySelector('#local-video-trigger').addEventListener('click', () => stage.querySelector('#local-video-input').click());
      stage.querySelector('#local-video-input').addEventListener('change', (e) => {
        const file = e.target.files?.[0];
        if (!file) return;
        if (_localBlobUrl) URL.revokeObjectURL(_localBlobUrl);
        _localBlobUrl = URL.createObjectURL(file);
        mountHtml5Video(stage, _localBlobUrl, ep, 'direct');
      });
      return;
    }

    // Stream mode: prioritize custom attached legal stream source
    const sources = ep?.custom_sources || [];
    if (sources.length) {
      const s = sources[0];
      const ytId = extractYouTubeId(s.url);
      if (ytId) {
        const src = buildEmbedUrl('youtube', ytId);
        stage.innerHTML = `<iframe src="${src}" title="${esc(ep.title)}" referrerpolicy="strict-origin-when-cross-origin" allow="autoplay; encrypted-media; fullscreen; picture-in-picture; web-share" allowfullscreen></iframe>`;
        saveWatchProgress(ep, 0, 0, false);
        return;
      }
      mountHtml5Video(stage, s.url, ep, s.url.includes('.m3u8') ? 'hls' : 'direct');
      return;
    }

    // No custom direct stream attached: show luxury episode launch hub with official stream link & trailer
    stage.innerHTML = `
      <div class="player-empty">
        <img class="player-empty-bg" src="${esc(ep?.thumbnail || anime.banner_image || anime.cover_image || '')}" alt="" />
        <div class="player-empty-inner">
          <span class="chip chip-accent">Episode ${ep.number}${ep.official_site ? ` • ${esc(ep.official_site)}` : ''}</span>
          <h3 style="font-family:var(--font-display);font-size:22px;line-height:1.2">${esc(ep.title)}</h3>
          <p style="font-size:13px;color:var(--text-secondary);line-height:1.6">
            ${ep.official_url
              ? `Official licensed episode stream available via <strong>${esc(ep.official_site || 'official partner')}</strong>.`
              : `No direct licensed stream URL is attached to this episode yet.`
            }
            You can launch an official platform below, watch the official PV/trailer, load a local video file, or attach a legal MP4/HLS/YouTube source.
          </p>
          <div style="display:flex;flex-wrap:wrap;gap:9px;justify-content:center;margin-top:4px">
            ${ep.official_url ? `<a class="btn btn-primary" href="${esc(ep.official_url)}" target="_blank" rel="noopener noreferrer">${ICONS.play}<span>Watch on ${esc(ep.official_site || 'Official Site')}</span></a>` : ''}
            ${anime.trailer?.id ? `<button class="btn btn-glass" id="stage-play-trailer">${ICONS.film}<span>Play Official Trailer</span></button>` : ''}
            <button class="btn btn-glass" id="stage-attach-url">${ICONS.plus}<span>Attach Stream URL</span></button>
          </div>
        </div>
      </div>
    `;
    stage.querySelector('#stage-play-trailer')?.addEventListener('click', () => {
      playerMode = 'trailer';
      syncModePills();
      renderVideoStage(ep);
    });
    stage.querySelector('#stage-attach-url')?.addEventListener('click', openAttachStreamModal);
  };

  const mountHtml5Video = (stage, url, ep, kind) => {
    stage.innerHTML = `<video id="quantum-video" controls autoplay playsinline poster="${esc(ep.thumbnail || anime.banner_image || '')}"></video>`;
    const video = stage.querySelector('#quantum-video');
    if (kind === 'hls' && window.Hls?.isSupported()) {
      _hlsInstance = new window.Hls();
      _hlsInstance.loadSource(url);
      _hlsInstance.attachMedia(video);
    } else {
      video.src = url;
    }
    if (ep.position_seconds > 15 && !ep.watched) {
      video.addEventListener('loadedmetadata', () => {
        if (ep.position_seconds < video.duration - 15) video.currentTime = ep.position_seconds;
      }, { once: true });
    }
    let lastSave = 0;
    video.addEventListener('timeupdate', () => {
      if (video.currentTime - lastSave > 8) {
        lastSave = video.currentTime;
        const done = video.duration > 0 && video.currentTime / video.duration >= 0.88;
        saveWatchProgress(ep, video.currentTime, video.duration || 0, done);
        if (done && !ep.watched) {
          ep.watched = true;
          renderEpisodeList();
        }
      }
    });
    video.addEventListener('ended', () => {
      ep.watched = true;
      saveWatchProgress(ep, video.duration || 0, video.duration || 0, true);
      renderEpisodeList();
      if (autoNext && currentNum < episodes.length) selectEpisode(currentNum + 1);
    });
  };

  const renderEpInfo = (ep) => {
    const box = main.querySelector('#ep-info-box');
    const sources = ep.custom_sources || [];
    box.innerHTML = `
      <div class="ep-info-head">
        <div>
          <div class="ep-num-badge">Episode ${ep.number}${anime.episodes ? ` of ${anime.episodes}` : ''}${ep.aired ? ` • ${esc(String(ep.aired).slice(0, 10))}` : ''}</div>
          <h2 class="ep-info-title">${esc(ep.title)}</h2>
        </div>
        <button class="btn ${ep.watched ? 'btn-glass' : 'btn-ghost'} btn-sm" id="w-toggle-watched">
          ${ep.watched ? `${ICONS.check} Watched` : 'Mark Watched'}
        </button>
      </div>
      ${ep.synopsis ? `<p style="margin-top:12px;font-size:13.5px;line-height:1.65;color:var(--text-secondary)">${esc(ep.synopsis)}</p>` : ''}
      ${sources.length ? `
        <div style="margin-top:14px;display:flex;flex-wrap:wrap;gap:8px;align-items:center">
          <span style="font-family:var(--font-mono);font-size:10.5px;color:var(--text-muted)">ATTACHED SOURCES:</span>
          ${sources.map((s) => `
            <span class="chip chip-live">
              ${esc(s.label)}
              <button data-del-stream="${s.id}" style="margin-left:4px;color:var(--rose)" title="Remove source">×</button>
            </span>`).join('')}
        </div>` : ''}
      ${streamLinks.length ? `
        <div class="platform-links" style="margin-top:16px">
          ${streamLinks.map((l) => {
            const yt = extractYouTubeId(l.url);
            return yt
              ? `<button class="platform-pill" data-embed-yt="${esc(yt)}" data-embed-label="${esc(l.site)}" style="--p-color:${esc(l.color || '#22d3ee')}"><span class="platform-dot"></span>${esc(l.site)} (In-Portal)</button>`
              : `<a class="platform-pill" href="${esc(l.url)}" target="_blank" rel="noopener noreferrer" style="--p-color:${esc(l.color || '#22d3ee')}"><span class="platform-dot"></span>${esc(l.site)}</a>`;
          }).join('')}
        </div>` : ''}
    `;
    box.querySelectorAll('[data-embed-yt]').forEach((btn) =>
      btn.addEventListener('click', () => {
        if (_hlsInstance) { try { _hlsInstance.destroy(); } catch {} _hlsInstance = null; }
        const stage = main.querySelector('#player-stage');
        const src = buildEmbedUrl('youtube', btn.dataset.embedYt);
        stage.innerHTML = `<iframe src="${src}" title="${esc(btn.dataset.embedLabel)}" referrerpolicy="strict-origin-when-cross-origin" allow="autoplay; encrypted-media; fullscreen; picture-in-picture; web-share" allowfullscreen></iframe>`;
      })
    );
    box.querySelector('#w-toggle-watched').addEventListener('click', () => toggleWatched(ep));
    box.querySelectorAll('[data-del-stream]').forEach((btn) =>
      btn.addEventListener('click', async () => {
        await api.deleteStream(btn.dataset.delStream);
        ep.custom_sources = ep.custom_sources.filter((x) => String(x.id) !== btn.dataset.delStream);
        toast('Stream source removed');
        renderEpInfo(ep);
        renderVideoStage(ep);
        renderEpisodeList();
      })
    );
  };

  const renderEpisodeList = () => {
    const listEl = main.querySelector('#ep-list');
    let filtered = episodes;
    if (searchFilter) {
      const q = searchFilter.toLowerCase();
      filtered = episodes.filter((e) => String(e.number).includes(q) || (e.title || '').toLowerCase().includes(q));
    } else if (batchCount > 1) {
      const start = activeBatch * batchSize;
      filtered = episodes.slice(start, start + batchSize);
    }
    listEl.innerHTML = filtered.length
      ? filtered
          .map(
            (ep) => `
          <div class="ep-item ${ep.number === currentNum ? 'active' : ''} ${ep.watched ? 'watched' : ''}" data-ep="${ep.number}">
            <div class="ep-thumb-wrap">
              <img src="${esc(ep.thumbnail || anime.cover_image || '')}" alt="" loading="lazy" />
              <span class="ep-thumb-num">${ep.number}</span>
            </div>
            <div style="min-width:0">
              <div class="ep-meta-title">${esc(ep.title)}</div>
              <div class="ep-meta-sub">
                <span>${ep.duration || 24}m</span>
                ${ep.filler ? `<span class="ep-tag-filler">FILLER</span>` : ''}
                ${ep.recap ? `<span class="ep-tag-filler">RECAP</span>` : ''}
                ${ep.custom_sources?.length ? `<span class="ep-tag-source">● STREAM</span>` : ''}
                ${ep.official_site ? `<span>${esc(ep.official_site)}</span>` : ''}
              </div>
            </div>
            <button class="ep-check ${ep.watched ? 'checked' : ''}" data-ep-check="${ep.number}" title="Toggle Watched">✓</button>
          </div>`
          )
          .join('')
      : `<div style="padding:24px;text-align:center;color:var(--text-muted);font-size:13px">No episodes match "${esc(searchFilter)}"</div>`;

    listEl.querySelectorAll('[data-ep]').forEach((row) =>
      row.addEventListener('click', (e) => {
        if (e.target.closest('[data-ep-check]')) return;
        selectEpisode(Number(row.dataset.ep));
      })
    );
    listEl.querySelectorAll('[data-ep-check]').forEach((chk) =>
      chk.addEventListener('click', (e) => {
        e.stopPropagation();
        const ep = episodes.find((x) => x.number === Number(chk.dataset.epCheck));
        if (ep) toggleWatched(ep);
      })
    );
  };

  const toggleWatched = async (ep) => {
    const next = !ep.watched;
    ep.watched = next;
    try {
      await api.toggleEpisode(anime.id, {
        episode_number: ep.number,
        completed: next,
        episode_title: ep.title,
        title: anime.title,
        cover_image: anime.cover_image,
        banner_image: anime.banner_image,
        accent_color: anime.accent_color,
        total_episodes: anime.episodes,
      });
      renderEpInfo(getCurrentEp());
      renderEpisodeList();
      toast(next ? `Marked Ep ${ep.number} watched` : `Unmarked Ep ${ep.number}`, 'success');
    } catch (err) {
      toast(err.message, 'error');
    }
  };

  const selectEpisode = (num) => {
    currentNum = Math.min(Math.max(1, num), episodes.length);
    activeBatch = Math.floor((currentNum - 1) / batchSize);
    history.replaceState(null, '', `#/watch/${anime.id}/${currentNum}`);
    main.querySelectorAll('[data-batch]').forEach((b) => b.classList.toggle('active', Number(b.dataset.batch) === activeBatch));
    const ep = getCurrentEp();
    if (!ep) return;
    if (playerMode === 'trailer') playerMode = 'stream';
    syncModePills();
    renderVideoStage(ep);
    renderEpInfo(ep);
    renderEpisodeList();
    // Scroll active episode into view
    main.querySelector(`.ep-item[data-ep="${currentNum}"]`)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  };

  const syncModePills = () => {
    main.querySelectorAll('[data-pmode]').forEach((p) => p.classList.toggle('active', p.dataset.pmode === playerMode));
  };

  const openAttachStreamModal = () => {
    const ep = getCurrentEp();
    const panel = openModal(`
      <div class="modal-head">
        <h3>Attach Stream Source — Ep ${ep.number}</h3>
        <button class="modal-close" data-close-modal>${ICONS.close}</button>
      </div>
      <p style="font-size:13px;color:var(--text-secondary);margin-bottom:16px">
        Paste a legal direct video URL (<strong>.mp4</strong>, <strong>.webm</strong>, <strong>.m3u8</strong> HLS) or a <strong>YouTube</strong> URL for Episode ${ep.number}. Saved locally in your SQLite database.
      </p>
      <div style="display:flex;flex-direction:column;gap:12px">
        <input id="cs-label" class="filter-input" placeholder="Source label (e.g. Official YouTube / 1080p MP4)" value="Direct Stream" />
        <input id="cs-url" class="filter-input" placeholder="https://..." />
        <div style="display:flex;justify-content:flex-end;gap:10px;margin-top:6px">
          <button class="btn btn-ghost" data-close-modal>Cancel</button>
          <button class="btn btn-primary" id="cs-save">Save &amp; Play</button>
        </div>
      </div>
    `);
    panel.querySelector('#cs-save').addEventListener('click', async () => {
      const label = panel.querySelector('#cs-label').value.trim() || 'Direct Stream';
      const url = panel.querySelector('#cs-url').value.trim();
      if (!url) return toast('Enter a valid URL', 'error');
      try {
        const saved = await api.addStream(anime.id, { episode_number: ep.number, label, url });
        ep.custom_sources = [saved, ...(ep.custom_sources || [])];
        closeModal();
        playerMode = 'stream';
        syncModePills();
        renderVideoStage(ep);
        renderEpInfo(ep);
        renderEpisodeList();
        toast('Stream source attached!', 'success');
      } catch (err) {
        toast(err.message, 'error');
      }
    });
  };

  // Wire controls
  main.querySelector('#w-back-detail').addEventListener('click', () => ctx.navigate(`#/anime/${anime.id}`));
  main.querySelector('#w-prev-ep').addEventListener('click', () => { if (currentNum > 1) selectEpisode(currentNum - 1); });
  main.querySelector('#w-next-ep').addEventListener('click', () => { if (currentNum < episodes.length) selectEpisode(currentNum + 1); });
  main.querySelector('#w-add-stream').addEventListener('click', openAttachStreamModal);
  main.querySelector('#w-lights').addEventListener('click', () => {
    lightsOff = !lightsOff;
    document.getElementById('lights-overlay').classList.toggle('hidden', !lightsOff);
  });
  document.getElementById('lights-overlay').onclick = () => {
    lightsOff = false;
    document.getElementById('lights-overlay').classList.add('hidden');
  };
  main.querySelector('#w-autonext').addEventListener('click', (e) => {
    autoNext = !autoNext;
    localStorage.setItem('ap_autonext', autoNext ? '1' : '0');
    e.currentTarget.textContent = `Auto-Next: ${autoNext ? 'ON' : 'OFF'}`;
  });
  main.querySelector('#w-mark-prev').addEventListener('click', async () => {
    await api.markUpTo(anime.id, {
      episode_number: currentNum,
      title: anime.title,
      cover_image: anime.cover_image,
      banner_image: anime.banner_image,
      accent_color: anime.accent_color,
      total_episodes: anime.episodes,
    });
    episodes.forEach((e) => { if (e.number <= currentNum) e.watched = true; });
    renderEpisodeList();
    renderEpInfo(getCurrentEp());
    toast(`Marked episodes 1–${currentNum} watched`, 'success');
  });
  main.querySelectorAll('[data-pmode]').forEach((p) =>
    p.addEventListener('click', () => {
      playerMode = p.dataset.pmode;
      syncModePills();
      renderVideoStage(getCurrentEp());
    })
  );
  main.querySelector('#ep-search').addEventListener('input', (e) => {
    searchFilter = e.target.value.trim();
    renderEpisodeList();
  });
  main.querySelectorAll('[data-batch]').forEach((b) =>
    b.addEventListener('click', () => {
      activeBatch = Number(b.dataset.batch);
      main.querySelectorAll('[data-batch]').forEach((x) => x.classList.toggle('active', x === b));
      renderEpisodeList();
    })
  );

  // Initial render
  const initialEp = getCurrentEp();
  if (initialEp) {
    renderVideoStage(initialEp);
    renderEpInfo(initialEp);
    renderEpisodeList();
  }
}

/* =========================================================
   6. MY VAULT & ANALYTICS VIEW
   ========================================================= */
export async function renderVaultView(main, ctx) {
  setDynamicAccent('#f472b6');
  main.innerHTML = `<div class="container"><div class="page-header"><span class="shelf-kicker">Personal Archive</span><h1 class="page-title">My <span>Vault</span></h1></div><div class="anime-grid">${buildSkeletonGrid(8)}</div></div>`;

  let activeTab = 'ALL';
  const tabs = [
    { key: 'ALL', label: 'All Saved' },
    { key: 'WATCHING', label: 'Watching' },
    { key: 'PLAN_TO_WATCH', label: 'Plan to Watch' },
    { key: 'COMPLETED', label: 'Completed' },
    { key: 'ON_HOLD', label: 'On Hold' },
    { key: 'DROPPED', label: 'Dropped' },
    { key: 'FAVORITES', label: '★ Favorites' },
  ];

  const load = async () => {
    const data = await api.vault(activeTab === 'FAVORITES' ? 'ALL' : activeTab, activeTab === 'FAVORITES');
    const st = data.stats || {};
    const items = (data.items || []).map((x) => ({
      id: x.anime_id,
      mal_id: x.mal_id,
      title: x.title,
      cover_image: x.cover_image,
      banner_image: x.banner_image,
      accent_color: x.accent_color,
      format: x.format,
      year: x.year,
      episodes: x.total_episodes,
      average_score: x.average_score,
      genres: x.genres || [],
      status: x.status,
    }));
    const animeMap = new Map(items.map((x) => [x.id, x]));
    const maxGenre = Math.max(1, ...(st.top_genres || []).map((g) => g.count));

    main.innerHTML = `
      <div class="container view-enter" style="padding-bottom:70px">
        <div class="page-header">
          <span class="shelf-kicker">Personal Archive • Local SQLite</span>
          <h1 class="page-title">My <span>Vault</span></h1>
          <p class="page-subtitle">Your saved anime library, episode history, ratings and genre DNA — persisted automatically.</p>
        </div>

        <div class="stats-grid">
          <div class="stat-card"><div class="stat-value">${st.total_saved || 0}</div><div class="stat-label">Saved Titles</div></div>
          <div class="stat-card"><div class="stat-value">${st.episodes_watched || 0}</div><div class="stat-label">Episodes Watched</div></div>
          <div class="stat-card"><div class="stat-value">${st.estimated_hours || 0}h</div><div class="stat-label">Estimated Time</div></div>
          <div class="stat-card"><div class="stat-value">${st.favorites || 0}</div><div class="stat-label">Favorites</div></div>
          <div class="stat-card"><div class="stat-value">${st.avg_rating ? `${st.avg_rating}/10` : '—'}</div><div class="stat-label">Mean Rating</div></div>
        </div>

        ${st.top_genres?.length ? `
          <div class="glass-card" style="margin-bottom:26px">
            <h3 style="font-family:var(--font-heading);font-size:15px;margin-bottom:14px">Genre DNA Breakdown</h3>
            <div class="genre-chart">
              ${st.top_genres.map((g) => `
                <div class="gchart-row">
                  <span>${esc(g.genre)}</span>
                  <div class="gchart-track"><div class="gchart-fill" style="width:${Math.round((g.count / maxGenre) * 100)}%"></div></div>
                  <span class="mono" style="text-align:right;color:var(--text-muted)">${g.count}</span>
                </div>`).join('')}
            </div>
          </div>` : ''}

        <div class="vault-tabs">
          ${tabs.map((t) => `<button class="chip-toggle ${activeTab === t.key ? 'include' : ''}" data-vtab="${t.key}">${t.label}</button>`).join('')}
        </div>

        ${items.length
          ? `<div class="anime-grid">${items.map((a) => buildAnimeCard(a, { inVault: true })).join('')}</div>`
          : `<div class="empty-state"><h3>Your Vault is empty here</h3><p>Explore the catalog and bookmark your favorite anime to track every episode.</p><br><button class="btn btn-primary" id="vault-explore-btn">Explore Anime</button></div>`}
      </div>
    `;

    main.querySelectorAll('[data-vtab]').forEach((btn) =>
      btn.addEventListener('click', () => { activeTab = btn.dataset.vtab; load(); })
    );
    main.querySelector('#vault-explore-btn')?.addEventListener('click', () => ctx.navigate('#/discover'));
    bindCardInteractions(main, animeMap, ctx);
  };

  await load();
}

/* =========================================================
   7. OFFICIAL FREE CARTOONS CATALOG (IN-PORTAL YOUTUBE)
   ========================================================= */
export async function renderCartoonsView(main, ctx) {
  setDynamicAccent('#22d3ee');
  main.innerHTML = `<div class="container"><div class="page-header"><span class="shelf-kicker">Official Free Archive</span><h1 class="page-title">Cartoon <span>Theater</span></h1></div><div class="anime-grid">${buildSkeletonGrid(8)}</div></div>`;

  let state = { search: '', genre: 'ALL', sort: 'rating' };
  let meta = { genres: [], total_series: 0, total_episodes: 0 };

  const renderGrid = (items) => {
    const grid = main.querySelector('#cartoon-grid');
    if (!items.length) {
      grid.innerHTML = `<div class="empty-state" style="grid-column:1/-1"><h3>No cartoons matched</h3><p>Try clearing your search or selecting another genre.</p></div>`;
      return;
    }
    grid.innerHTML = items
      .map(
        (c) => `
        <article class="continue-card" data-cartoon-slug="${esc(c.slug)}" style="--card-accent:${esc(c.accent_color || '#7c5cff')}">
          <div class="continue-thumb">
            <img src="${esc(c.banner_image || c.cover_image)}" onerror="this.src='${esc(c.cover_image)}'" alt="${esc(c.title)}" loading="lazy" />
            <div class="continue-play-ring"><span>${ICONS.play}</span></div>
            <div class="card-badges-top">
              <span class="card-badge airing">● IN-PORTAL</span>
              <span class="card-badge score">★ ${c.rating}%</span>
            </div>
            <div class="continue-bar">
              <div class="continue-bar-fill" style="width:${c.episode_count ? Math.round((c.watched_count / c.episode_count) * 100) : 0}%"></div>
            </div>
          </div>
          <div class="continue-body">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:8px">
              <div class="continue-title" style="font-size:15.5px">${esc(c.title)}</div>
              <span class="chip" style="padding:2px 8px;font-size:10px">${c.episode_count} eps</span>
            </div>
            <div class="continue-sub" style="margin-top:6px">
              <span>${esc(c.studio)} • ${c.year}</span>
              <span style="color:var(--accent-2);font-family:var(--font-mono);font-size:10px">${esc(c.badge)}</span>
            </div>
            <div style="display:flex;flex-wrap:wrap;gap:5px;margin-top:9px">
              ${(c.genres || []).slice(0, 3).map((g) => `<span class="tag-pill" style="padding:3px 8px;font-size:10.5px">${esc(g)}</span>`).join('')}
            </div>
          </div>
        </article>
      `
      )
      .join('');
    grid.querySelectorAll('[data-cartoon-slug]').forEach((card) =>
      card.addEventListener('click', () => ctx.navigate(`#/cartoon/${card.dataset.cartoonSlug}/1`))
    );
  };

  const load = async () => {
    const data = await api.cartoons(state);
    meta = data;
    const countEl = main.querySelector('#cartoon-count');
    if (countEl) countEl.textContent = `${data.items.length} official series • ${data.total_episodes} verified episodes streaming inside AnimePortal`;
    renderGrid(data.items || []);
  };

  const initial = await api.cartoons(state);
  meta = initial;

  main.innerHTML = `
    <div class="container view-enter" style="padding-bottom:74px">
      <div class="page-header">
        <span class="shelf-kicker">Official YouTube Channels • Plays Inside Portal</span>
        <h1 class="page-title">Free <span>Cartoons</span></h1>
        <p class="page-subtitle">Stream full official HD episodes &amp; classic collections directly inside the AnimePortal Quantum Theater — zero redirects, with episode tracking saved in SQLite.</p>
      </div>

      <div class="discover-toolbar">
        <span class="results-count" id="cartoon-count">${initial.items.length} official series • ${initial.total_episodes} verified episodes streaming inside AnimePortal</span>
        <div style="display:flex;flex-wrap:wrap;gap:10px;align-items:center">
          <input id="c-search" class="filter-input" style="width:220px;height:36px" placeholder="Search cartoons..." />
          <select id="c-sort" class="filter-select" style="width:165px;height:36px">
            <option value="rating">Sort: Highest Rated</option>
            <option value="episodes">Sort: Most Episodes</option>
            <option value="year_desc">Sort: Newest First</option>
            <option value="year_asc">Sort: Classic First</option>
            <option value="title">Sort: Title A–Z</option>
          </select>
        </div>
      </div>

      <div class="era-pills" style="margin-bottom:22px" id="c-genres">
        <button class="chip-toggle include" data-cgenre="ALL">All Genres</button>
        ${(initial.genres || []).map((g) => `<button class="chip-toggle" data-cgenre="${esc(g)}">${esc(g)}</button>`).join('')}
      </div>

      <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(310px,1fr));gap:20px" id="cartoon-grid"></div>
    </div>
  `;

  renderGrid(initial.items || []);

  let t = null;
  main.querySelector('#c-search').addEventListener('input', (e) => {
    clearTimeout(t);
    t = setTimeout(() => { state.search = e.target.value.trim(); load(); }, 220);
  });
  main.querySelector('#c-sort').addEventListener('change', (e) => {
    state.sort = e.target.value;
    load();
  });
  main.querySelectorAll('[data-cgenre]').forEach((btn) =>
    btn.addEventListener('click', () => {
      state.genre = btn.dataset.cgenre;
      main.querySelectorAll('[data-cgenre]').forEach((b) => b.classList.toggle('include', b === btn));
      load();
    })
  );
}

/* =========================================================
   8. IN-PORTAL CARTOON QUANTUM THEATER
   ========================================================= */
export async function renderCartoonWatchView(main, ctx, slug, epNumber = 1) {
  main.innerHTML = `<div class="container watch-stage-wrap"><div class="skeleton" style="height:540px;border-radius:22px"></div></div>`;

  let show;
  try {
    show = await api.cartoon(slug);
  } catch (err) {
    main.innerHTML = `<div class="container" style="padding-top:140px"><div class="empty-state"><h3>Cartoon not found</h3><p>${esc(err.message)}</p><br><button class="btn btn-primary" onclick="location.hash='#/cartoons'">Back to Cartoons</button></div></div>`;
    return;
  }

  setDynamicAccent(show.accent_color || '#22d3ee');
  const episodes = show.episodes || [];
  let currentNum = Math.min(Math.max(1, Number(epNumber) || 1), Math.max(1, episodes.length));
  let searchFilter = '';
  let lightsOff = false;

  const getEp = () => episodes.find((e) => e.number === currentNum) || episodes[0];

  main.innerHTML = `
    <div class="container watch-stage-wrap view-enter">
      <div class="watch-topbar">
        <div class="watch-breadcrumb">
          <button class="btn btn-ghost btn-sm" id="cw-back">${ICONS.arrowLeft} All Cartoons</button>
          <span>/</span>
          <strong>${esc(show.title)}</strong>
          <span class="chip chip-live" style="font-size:10px;padding:3px 9px">IN-PORTAL STREAM</span>
        </div>
        <div style="display:flex;gap:8px;align-items:center">
          <button class="btn btn-ghost btn-sm" id="cw-lights">${ICONS.sun}<span>Lights</span></button>
        </div>
      </div>

      <div class="watch-grid">
        <div class="player-shell">
          <div class="player-ambient"></div>
          <div class="player-frame-box" id="cw-stage"></div>

          <div class="player-mode-bar">
            <div style="display:flex;align-items:center;gap:10px;font-size:12.5px;color:var(--text-secondary)">
              <span class="chip chip-accent" style="padding:4px 10px">${esc(show.channel)}</span>
              <span>Playing directly inside AnimePortal</span>
            </div>
            <div style="display:flex;gap:8px">
              <button class="btn btn-ghost btn-sm" id="cw-prev">${ICONS.chevLeft} Prev</button>
              <button class="btn btn-primary btn-sm" id="cw-next">Next ${ICONS.chevRight}</button>
            </div>
          </div>

          <div class="ep-info-box" id="cw-info"></div>
        </div>

        <aside class="ep-sidebar">
          <div class="ep-sidebar-head">
            <div style="display:flex;justify-content:space-between;align-items:center">
              <h3 style="font-family:var(--font-heading);font-size:15px">Episodes <span style="color:var(--text-muted);font-weight:400">(${episodes.length})</span></h3>
              <span class="mono" style="font-size:11px;color:var(--accent-2)">${esc(show.badge)}</span>
            </div>
            <input id="cw-search" class="filter-input" style="height:36px;font-size:12.5px" placeholder="Filter episode..." />
          </div>
          <div class="ep-list" id="cw-list"></div>
        </aside>
      </div>
    </div>
  `;

  const renderStage = (ep) => {
    const stage = main.querySelector('#cw-stage');
    const src = buildEmbedUrl('youtube', ep.youtube_id);
    stage.innerHTML = `
      <iframe
        src="${src}"
        title="${esc(show.title)} — ${esc(ep.title)}"
        referrerpolicy="strict-origin-when-cross-origin"
        allow="autoplay; encrypted-media; fullscreen; picture-in-picture; web-share"
        allowfullscreen>
      </iframe>
    `;
  };

  const renderInfo = (ep) => {
    const box = main.querySelector('#cw-info');
    box.innerHTML = `
      <div class="ep-info-head">
        <div>
          <div class="ep-num-badge">Episode ${ep.number} of ${episodes.length} • ${esc(show.studio)} • ${show.year}</div>
          <h2 class="ep-info-title">${esc(ep.title)}</h2>
        </div>
        <button class="btn ${ep.watched ? 'btn-glass' : 'btn-ghost'} btn-sm" id="cw-toggle-watch">
          ${ep.watched ? `${ICONS.check} Watched` : 'Mark Watched'}
        </button>
      </div>
      <p style="margin-top:12px;font-size:13.5px;line-height:1.65;color:var(--text-secondary)">${esc(show.description)}</p>
      <div style="display:flex;flex-wrap:wrap;gap:7px;margin-top:14px">
        ${(show.genres || []).map((g) => `<span class="chip chip-accent">${esc(g)}</span>`).join('')}
      </div>
    `;
    box.querySelector('#cw-toggle-watch').addEventListener('click', () => toggleWatched(ep));
  };

  const renderList = () => {
    const listEl = main.querySelector('#cw-list');
    const q = searchFilter.toLowerCase();
    const filtered = q
      ? episodes.filter((e) => String(e.number).includes(q) || e.title.toLowerCase().includes(q))
      : episodes;
    listEl.innerHTML = filtered
      .map(
        (ep) => `
        <div class="ep-item ${ep.number === currentNum ? 'active' : ''} ${ep.watched ? 'watched' : ''}" data-cep="${ep.number}">
          <div class="ep-thumb-wrap">
            <img src="${esc(ep.thumbnail)}" alt="" loading="lazy" />
            <span class="ep-thumb-num">${ep.number}</span>
          </div>
          <div style="min-width:0">
            <div class="ep-meta-title">${esc(ep.title)}</div>
            <div class="ep-meta-sub">
              <span>${esc(ep.duration_label || 'HD')}</span>
              <span class="ep-tag-source">● IN-PORTAL</span>
            </div>
          </div>
          <button class="ep-check ${ep.watched ? 'checked' : ''}" data-cep-check="${ep.number}" title="Toggle Watched">✓</button>
        </div>
      `
      )
      .join('');
    listEl.querySelectorAll('[data-cep]').forEach((row) =>
      row.addEventListener('click', (e) => {
        if (e.target.closest('[data-cep-check]')) return;
        selectEp(Number(row.dataset.cep));
      })
    );
    listEl.querySelectorAll('[data-cep-check]').forEach((btn) =>
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const ep = episodes.find((x) => x.number === Number(btn.dataset.cepCheck));
        if (ep) toggleWatched(ep);
      })
    );
  };

  const toggleWatched = async (ep) => {
    const next = !ep.watched;
    ep.watched = next;
    try {
      await api.toggleCartoonEpisode(show.slug, { episode_number: ep.number, completed: next });
      renderInfo(getEp());
      renderList();
      toast(next ? `Marked Ep ${ep.number} watched` : `Unmarked Ep ${ep.number}`, 'success');
    } catch (err) {
      toast(err.message, 'error');
    }
  };

  const selectEp = (num) => {
    currentNum = Math.min(Math.max(1, num), episodes.length);
    history.replaceState(null, '', `#/cartoon/${show.slug}/${currentNum}`);
    const ep = getEp();
    renderStage(ep);
    renderInfo(ep);
    renderList();
    main.querySelector(`.ep-item[data-cep="${currentNum}"]`)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  };

  main.querySelector('#cw-back').addEventListener('click', () => ctx.navigate('#/cartoons'));
  main.querySelector('#cw-prev').addEventListener('click', () => { if (currentNum > 1) selectEp(currentNum - 1); });
  main.querySelector('#cw-next').addEventListener('click', () => { if (currentNum < episodes.length) selectEp(currentNum + 1); });
  main.querySelector('#cw-lights').addEventListener('click', () => {
    lightsOff = !lightsOff;
    document.getElementById('lights-overlay').classList.toggle('hidden', !lightsOff);
  });
  document.getElementById('lights-overlay').onclick = () => {
    lightsOff = false;
    document.getElementById('lights-overlay').classList.add('hidden');
  };
  main.querySelector('#cw-search').addEventListener('input', (e) => {
    searchFilter = e.target.value.trim();
    renderList();
  });

  const first = getEp();
  if (first) {
    renderStage(first);
    renderInfo(first);
    renderList();
  }
}
