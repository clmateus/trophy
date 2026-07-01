// ── Constants ─────────────────────────────────────────────────────────────────

const SVG_SUN  = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="5"/><line x1="12" y1="1" x2="12" y2="3"/><line x1="12" y1="21" x2="12" y2="23"/><line x1="4.22" y1="4.22" x2="5.64" y2="5.64"/><line x1="18.36" y1="18.36" x2="19.78" y2="19.78"/><line x1="1" y1="12" x2="3" y2="12"/><line x1="21" y1="12" x2="23" y2="12"/><line x1="4.22" y1="19.78" x2="5.64" y2="18.36"/><line x1="18.36" y1="5.64" x2="19.78" y2="4.22"/></svg>`;
const SVG_MOON = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>`;
const SVG_EXT  = `<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/><polyline points="15 3 21 3 21 9"/><line x1="10" y1="14" x2="21" y2="3"/></svg>`;
const SVG_CHK  = `<svg width="9" height="9" fill="none" viewBox="0 0 9 9"><path d="M1 4.5L3.5 7 8 2" stroke="white" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>`;

// ── State ─────────────────────────────────────────────────────────────────────

const S = {
  user:         null,
  games:        [],
  cache:        {},
  view:         null,
  currentAppId: null,
  search:       "",
  filter:       "all",
  achFilter:    "all",
  sort:         "playtime",
  theme:        localStorage.getItem("theme") || "dark",

  friends:      [],
  friendView:   null,
  friendGames:  {},
  friendCache:  {},
  cmpFilter:    "all",
  achCmpFilter: "all",

  globalStats:  {},
  achSort:         "default",
  achRarityFilter: "all",

  prevView:        null,
  achSearch:       "",
  cmpSearch:       "",
  recentFeedCache: null,
  friendsTab:      "list",
  searchOpen:      false,
};

const $app = document.getElementById("app");
const ORIG_FAVICON = document.querySelector("link[rel*='icon']")?.href ?? "";

// ── Theme ─────────────────────────────────────────────────────────────────────

function applyTheme(t) {
  S.theme = t;
  document.documentElement.dataset.theme = t;
  localStorage.setItem("theme", t);
}

// ── Favicon ───────────────────────────────────────────────────────────────────

function setFavicon(pct, isGold) {
  const c = document.createElement("canvas");
  c.width = 64; c.height = 64;
  const ctx = c.getContext("2d");
  const cx = 32, cy = 32, R = 26;
  ctx.beginPath(); ctx.arc(cx, cy, R, 0, 2 * Math.PI);
  ctx.fillStyle = "#111"; ctx.fill();
  ctx.beginPath(); ctx.arc(cx, cy, R, 0, 2 * Math.PI);
  ctx.strokeStyle = "#2a2a2a"; ctx.lineWidth = 7; ctx.stroke();
  if (pct > 0) {
    const start = -Math.PI / 2;
    ctx.beginPath(); ctx.arc(cx, cy, R, start, start + 2 * Math.PI * pct / 100);
    ctx.strokeStyle = isGold ? "#ffc842" : "#4caf50";
    ctx.lineWidth = 7; ctx.lineCap = "round"; ctx.stroke();
  }
  ctx.fillStyle = "#fff"; ctx.font = "bold 16px system-ui";
  ctx.textAlign = "center"; ctx.textBaseline = "middle";
  ctx.fillText(pct + "%", cx, cy + 1);
  const link = document.querySelector("link[rel*='icon']");
  if (link) link.href = c.toDataURL();
}

function resetFavicon() {
  const link = document.querySelector("link[rel*='icon']");
  if (link && ORIG_FAVICON) link.href = ORIG_FAVICON;
}

// ── Keyboard shortcuts ────────────────────────────────────────────────────────

document.addEventListener("keydown", e => {
  const tag = e.target.tagName;
  if (tag === "INPUT" || tag === "SELECT" || tag === "TEXTAREA") {
    if (e.key === "Escape") e.target.blur();
    return;
  }
  if (e.key === "/" && S.view === "games") {
    e.preventDefault();
    document.getElementById("search")?.focus();
  }
  if (e.key === "Escape") {
    if (S.searchOpen) { S.searchOpen = false; document.getElementById("search-overlay")?.remove(); return; }
    if (S.view === "achievements")   S.prevView === "dashboard" ? goDashboard() : goGames();
    if (S.view === "comparison")     goFriends();
    if (S.view === "ach-compare")    goComparison(S.friendView?.id);
    if (S.view === "friend-profile") goFriends();
  }
});

// ── Utilities ─────────────────────────────────────────────────────────────────

const esc = s => String(s ?? "")
  .replace(/&/g, "&amp;").replace(/</g, "&lt;")
  .replace(/>/g, "&gt;").replace(/"/g, "&quot;");

function playtime(mins) {
  if (!mins) return "0 hrs";
  const h = Math.round(mins / 60);
  return h === 1 ? "1 hr" : `${h.toLocaleString()} hrs`;
}

function unlockDate(ts) {
  if (!ts) return "";
  return new Date(ts * 1000).toLocaleDateString("pt-BR", { day: "2-digit", month: "short", year: "numeric" });
}

async function api(url) {
  const r = await fetch(url);
  if (r.status === 401) { location.href = "/"; throw new Error("session_expired"); }
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return r.json();
}

function steamImg(appId) {
  return `https://cdn.cloudflare.steamstatic.com/steam/apps/${appId}/header.jpg`;
}

function steamHeroImg(appId) {
  return `https://cdn.cloudflare.steamstatic.com/steam/apps/${appId}/capsule_616x353.jpg`;
}

function avgPct(games, cacheObj) {
  const withData = games.filter(g => cacheObj[g.appid]?.total > 0);
  if (!withData.length) return null;
  const sum = withData.reduce((acc, g) => {
    const c = cacheObj[g.appid];
    return acc + c.unlocked / c.total;
  }, 0);
  return Math.round(sum / withData.length * 100);
}

// ── Local cache ───────────────────────────────────────────────────────────────

const CACHE_TTL       = 60 * 60 * 1000;
const CACHE_TTL_GAMES = 24 * 60 * 60 * 1000;

function ckey(k)       { return `trophy:${S.user?.id}:${k}`; }
function csave(k, val) { try { localStorage.setItem(ckey(k), JSON.stringify({ d: val, ts: Date.now() })); } catch {} }
function cload(k, ttl) {
  try {
    const r = localStorage.getItem(ckey(k));
    if (!r) return null;
    const { d, ts } = JSON.parse(r);
    return Date.now() - ts < (ttl ?? CACHE_TTL) ? d : null;
  } catch { return null; }
}
function cclear() {
  const pfx = `trophy:${S.user?.id}:`;
  Object.keys(localStorage).filter(k => k.startsWith(pfx)).forEach(k => localStorage.removeItem(k));
}

function persistCache() {
  if (!S.user?.id || !S.games.length) return;
  csave("games", S.games);
  const prog = {};
  for (const [id, c] of Object.entries(S.cache))
    if (c && !c._stub) prog[id] = { total: c.total, unlocked: c.unlocked, gameName: c.gameName ?? null };
  if (Object.keys(prog).length) csave("progress", prog);
  const items = [];
  for (const [appIdStr, cache] of Object.entries(S.cache)) {
    if (!cache?.achievements?.length) continue;
    const game = S.games.find(g => String(g.appid) === appIdStr);
    if (!game) continue;
    for (const a of cache.achievements)
      if (a.achieved && a.unlocktime > 0)
        items.push({ name: a.name, icon: a.icon, unlocktime: a.unlocktime, appid: appIdStr, gameName: cache.gameName || game.name });
  }
  if (items.length) { items.sort((a, b) => b.unlocktime - a.unlocktime); csave("recent", items.slice(0, 100)); }
}

function restoreFromCache() {
  const g = cload("games", CACHE_TTL_GAMES);
  if (g) S.games = g;
  const prog = cload("progress");
  if (prog)
    for (const [id, p] of Object.entries(prog))
      if (!S.cache[id]) S.cache[id] = { ...p, achievements: null, _stub: true };
  S.recentFeedCache = cload("recent") ?? null;
}

// ── Router ────────────────────────────────────────────────────────────────────

window.addEventListener("popstate", routeFromPath);

function routeFromPath() {
  const p = location.pathname;
  if      (p === "/" || p === "")                              S.user ? showDashboard() : showLogin();
  else if (p === "/games")                                     S.user ? showGames()     : showLogin();
  else if (p.startsWith("/game/"))                             showAchievements(p.split("/")[2]);
  else if (p === "/friends")                                   showFriends();
  else if (p.match(/^\/friends\/[^/]+\/profile$/))             showFriendProfile(p.split("/")[2]);
  else if (p.match(/^\/friends\/[^/]+$/))                      showComparison(p.split("/")[2]);
  else if (p.match(/^\/friends\/[^/]+\/game\/[^/]+$/))         { const pts = p.split("/"); showAchComparison(pts[2], pts[4]); }
}

function goDashboard()            { resetFavicon(); history.pushState(null,"","/");                           showDashboard(); }
function goGames()                { resetFavicon(); history.pushState(null,"","/games");                      showGames(); }
function goAchievements(id)       { S.prevView = S.view; history.pushState(null,"",`/game/${id}`);           showAchievements(id); }
function goFriends()              { resetFavicon(); history.pushState(null,"","/friends");                    showFriends(); }
function goComparison(fid)        { resetFavicon(); history.pushState(null,"",`/friends/${fid}`);             showComparison(fid); }
function goAchComparison(fid,aid) {                 history.pushState(null,"",`/friends/${fid}/game/${aid}`); showAchComparison(fid,aid); }
function goFriendProfile(fid)     {                 history.pushState(null,"",`/friends/${fid}/profile`);     showFriendProfile(fid); }

// ── Init ──────────────────────────────────────────────────────────────────────

(async function init() {
  applyTheme(S.theme);
  $app.innerHTML = `<div class="spinner-screen"><div class="spinner"></div></div>`;
  try { S.user = await api("/api/me"); } catch (_) { S.user = null; }
  if (S.user) restoreFromCache();
  routeFromPath();
})();

// ── Login ─────────────────────────────────────────────────────────────────────

function showLogin() {
  S.view = "login";
  $app.innerHTML = `
    <div class="login-wrap">
      <div class="login-logo">Trophy<em>.</em></div>
      <p class="login-sub">Track your Steam achievements across every game you own.</p>
      <a href="/auth/steam" class="steam-btn">
        <svg viewBox="0 0 24 24"><path d="M11.979 0C5.678 0 .511 4.86.022 11.037l6.432 2.658c.545-.371 1.203-.59 1.912-.59.063 0 .125.004.188.006l2.861-4.142V8.91c0-2.495 2.028-4.524 4.524-4.524 2.494 0 4.524 2.029 4.524 4.524s-2.03 4.525-4.524 4.525h-.105l-4.076 2.911c0 .052.004.105.004.159 0 1.875-1.515 3.396-3.39 3.396-1.635 0-3.016-1.173-3.331-2.727L.436 15.27C1.862 20.307 6.486 24 11.979 24c6.627 0 11.999-5.373 11.999-12S18.605 0 11.979 0zM7.54 18.21l-1.473-.61c.262.543.714.999 1.314 1.25 1.297.539 2.793-.076 3.332-1.375.263-.63.264-1.319.005-1.949s-.75-1.121-1.377-1.383c-.624-.26-1.29-.249-1.878-.03l1.523.63c.956.4 1.409 1.497 1.009 2.455-.397.957-1.497 1.41-2.454 1.012H7.54zm11.415-9.303c0-1.662-1.353-3.015-3.015-3.015-1.665 0-3.015 1.353-3.015 3.015 0 1.665 1.35 3.015 3.015 3.015 1.663 0 3.015-1.35 3.015-3.015zm-5.273-.005c0-1.252 1.013-2.266 2.265-2.266 1.249 0 2.266 1.014 2.266 2.266 0 1.251-1.017 2.265-2.266 2.265-1.252 0-2.265-1.014-2.265-2.265z"/></svg>
        Sign in through Steam
      </a>
    </div>`;
}

// ── Heatmap (v3.3) ───────────────────────────────────────────────────────────

function buildHeatmapData() {
  const counts = {};
  for (const [, cache] of Object.entries(S.cache)) {
    if (!cache?.achievements?.length) continue;
    for (const a of cache.achievements) {
      if (!a.achieved || !a.unlocktime) continue;
      const d = new Date(a.unlocktime * 1000);
      const key = `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
      counts[key] = (counts[key] || 0) + 1;
    }
  }
  return counts;
}

function renderHeatmap() {
  const counts = buildHeatmapData();

  const today = new Date();
  today.setHours(0, 0, 0, 0);

  // Align start to Sunday 52 weeks back
  const startDate = new Date(today);
  startDate.setDate(startDate.getDate() - startDate.getDay() - 51 * 7);

  const weeks = [];
  const cur = new Date(startDate);
  for (let w = 0; w < 52; w++) {
    const week = [];
    for (let d = 0; d < 7; d++) {
      const key = `${cur.getFullYear()}-${String(cur.getMonth()+1).padStart(2,'0')}-${String(cur.getDate()).padStart(2,'0')}`;
      const count = counts[key] || 0;
      const isFuture = cur > today;
      const display = cur.toLocaleDateString('pt-BR', { day: '2-digit', month: 'short', year: 'numeric' });
      week.push({ key, count, isFuture, display });
      cur.setDate(cur.getDate() + 1);
    }
    weeks.push(week);
  }

  function level(count, isFuture) {
    if (isFuture || count === 0) return 0;
    if (count === 1) return 1;
    if (count <= 3) return 2;
    if (count <= 6) return 3;
    return 4;
  }

  const MONTHS = ['Jan','Fev','Mar','Abr','Mai','Jun','Jul','Ago','Set','Out','Nov','Dez'];
  const monthLabels = [];
  let lastMonth = -1;
  for (let w = 0; w < 52; w++) {
    const m = new Date(weeks[w][0].key).getMonth();
    if (m !== lastMonth) { monthLabels.push({ col: w + 2, label: MONTHS[m] }); lastMonth = m; }
  }

  const totalAch  = Object.values(counts).reduce((s, v) => s + v, 0);
  const totalDays = Object.keys(counts).length;

  const DAY_LABELS = ['Dom', '', 'Ter', '', 'Qui', '', 'Sáb'];
  const labelsHtml = DAY_LABELS.map(l => `<span class="heatmap-day-lbl">${l}</span>`).join('');

  let cellsHtml = '';
  for (let w = 0; w < 52; w++) {
    for (let d = 0; d < 7; d++) {
      const day = weeks[w][d];
      const lv  = level(day.count, day.isFuture);
      const tip = day.isFuture ? '' : `${day.count} conquista${day.count !== 1 ? 's' : ''} · ${day.display}`;
      cellsHtml += `<div class="heatmap-cell lv${lv}" title="${esc(tip)}"></div>`;
    }
  }

  const monthsHtml = monthLabels.map(m => `<span style="grid-column:${m.col}">${m.label}</span>`).join('');

  return `
    <div class="heatmap-wrap">
      <div class="heatmap-header">
        <span class="section-title">Atividade</span>
        ${totalAch > 0 ? `<span class="heatmap-summary">${totalAch.toLocaleString()} conquista${totalAch !== 1 ? 's' : ''} em ${totalDays} dia${totalDays !== 1 ? 's' : ''} no último ano</span>` : ''}
      </div>
      <div class="heatmap-months">${monthsHtml}</div>
      <div class="heatmap-grid">${labelsHtml}${cellsHtml}</div>
      <div class="heatmap-legend">
        <span class="heatmap-legend-lbl">Menos</span>
        ${[0,1,2,3,4].map(l => `<div class="heatmap-cell lv${l}"></div>`).join('')}
        <span class="heatmap-legend-lbl">Mais</span>
      </div>
    </div>`;
}

// ── Dashboard ─────────────────────────────────────────────────────────────────

async function showDashboard() {
  S.view = "dashboard";
  $app.innerHTML = renderNav() + `
    <main class="main">
      <div class="dash-heading">
        <span class="dash-greeting">Olá, <strong>${esc(S.user?.displayName || "")}</strong></span>
        <button class="btn btn-ghost" id="dash-export">↓ Exportar CSV</button>
        <button class="btn btn-ghost" id="dash-refresh">↻ Atualizar</button>
      </div>
      <div id="dash-stats" class="dash-stats">${renderDashStats()}</div>
      <div id="dash-near">${renderNearComplete()}</div>
      <div id="dash-heatmap">${renderHeatmap()}</div>
      <div class="section-header" style="margin-top:32px;margin-bottom:14px">
        <span class="section-title">Conquistas Recentes</span>
      </div>
      <div id="dash-recent">${renderRecentFeed()}</div>
    </main>`;
  bindNav();
  bindRecentItems();
  bindNearItems();
  document.getElementById("dash-export")?.addEventListener("click", exportData);
  document.getElementById("dash-refresh")?.addEventListener("click", () => {
    cclear();
    S.games = []; S.cache = {}; S.recentFeedCache = null;
    showDashboard();
  });

  if (!S.games.length) {
    try { S.games = await api("/api/games"); } catch { /* ignore */ }
    refreshDashboard();
  }
  loadAchievementsBackground();
}

function refreshDashboard() {
  const statsEl   = document.getElementById("dash-stats");
  const nearEl    = document.getElementById("dash-near");
  const heatEl    = document.getElementById("dash-heatmap");
  const recentEl  = document.getElementById("dash-recent");
  if (statsEl)  statsEl.innerHTML  = renderDashStats();
  if (nearEl)   nearEl.innerHTML   = renderNearComplete();
  if (heatEl)   heatEl.innerHTML   = renderHeatmap();
  if (recentEl) recentEl.innerHTML = renderRecentFeed();
  bindRecentItems();
  bindNearItems();
}

function bindRecentItems() {
  document.querySelectorAll(".recent-item").forEach(item =>
    item.addEventListener("click", () => goAchievements(item.dataset.appid)));
}

function bindNearItems() {
  document.querySelectorAll(".near-item").forEach(item =>
    item.addEventListener("click", () => goAchievements(item.dataset.appid)));
}

function renderNearComplete() {
  const candidates = S.games
    .filter(g => { const c = S.cache[g.appid]; return c && c.total > 0 && c.unlocked > 0 && c.unlocked < c.total; })
    .map(g => { const c = S.cache[g.appid]; return { ...g, remaining: c.total - c.unlocked, pct: Math.round(c.unlocked / c.total * 100) }; })
    .sort((a, b) => a.remaining - b.remaining)
    .slice(0, 10);
  if (!candidates.length) return "";
  return `
    <div class="section-header" style="margin-top:32px;margin-bottom:14px">
      <span class="section-title">Próximos de 100%</span>
    </div>
    <div class="near-list">${candidates.map(g => `
      <div class="near-item" data-appid="${g.appid}" role="button" tabindex="0">
        <img class="near-img" src="${steamImg(g.appid)}" alt="" onerror="this.style.visibility='hidden'">
        <div class="near-info">
          <div class="near-name">${esc(g.name || "")}</div>
          <div class="near-remaining">${g.remaining} restante${g.remaining !== 1 ? "s" : ""}</div>
          <div class="prog-bar" style="margin-top:5px"><div class="prog-fill" style="width:${g.pct}%"></div></div>
        </div>
      </div>`).join("")}
    </div>`;
}

function renderDashStats() {
  if (!S.games.length) {
    return `<div class="dash-stat-card" style="grid-column:1/-1;display:flex;align-items:center;gap:10px"><div class="spinner"></div> Carregando biblioteca…</div>`;
  }
  const withData      = S.games.filter(g => S.cache[g.appid]?.total > 0);
  const perfect       = withData.filter(g => { const c = S.cache[g.appid]; return c.unlocked === c.total; });
  const totalUnlocked = withData.reduce((s, g) => s + S.cache[g.appid].unlocked, 0);
  const totalAch      = withData.reduce((s, g) => s + S.cache[g.appid].total,    0);
  const avg = withData.length
    ? Math.round(withData.reduce((s, g) => { const c = S.cache[g.appid]; return s + c.unlocked / c.total; }, 0) / withData.length * 100)
    : null;
  const loading = Object.keys(S.cache).length < S.games.length;

  let rarestPct = null, rarestName = null, rareCount = 0;
  for (const [appIdStr, cache] of Object.entries(S.cache)) {
    const gs = S.globalStats[appIdStr];
    if (!cache?.achievements?.length || !gs) continue;
    for (const a of cache.achievements) {
      if (!a.achieved) continue;
      const pct = gs[a.apiname];
      if (pct == null) continue;
      if (rarestPct === null || pct < rarestPct) { rarestPct = pct; rarestName = a.name; }
      if (pct < 5) rareCount++;
    }
  }
  const hasRarity = rarestPct !== null;

  return `
    <div class="dash-stat-card">
      <div class="dash-stat-val">${S.games.length.toLocaleString()}</div>
      <div class="dash-stat-lbl">Jogos na biblioteca</div>
    </div>
    <div class="dash-stat-card">
      <div class="dash-stat-val">${totalUnlocked.toLocaleString()}</div>
      <div class="dash-stat-lbl">Conquistas desbloqueadas</div>
      <div class="dash-stat-sub">${totalAch ? `de ${totalAch.toLocaleString()} no total` : loading ? "calculando…" : ""}</div>
    </div>
    <div class="dash-stat-card">
      <div class="dash-stat-val${avg === 100 ? " gold" : ""}">${avg !== null ? avg + "%" : "—"}</div>
      <div class="dash-stat-lbl">Conclusão média</div>
      <div class="dash-stat-sub">${withData.length} jogo${withData.length !== 1 ? "s" : ""} com conquistas${loading ? " · calculando…" : ""}</div>
    </div>
    <div class="dash-stat-card">
      <div class="dash-stat-val gold">${perfect.length}</div>
      <div class="dash-stat-lbl">Jogos 100%</div>
      <div class="dash-stat-sub">${loading ? "calculando…" : "&nbsp;"}</div>
    </div>
    <div class="dash-stat-card">
      <div class="dash-stat-val${hasRarity ? "" : " muted"}">${hasRarity ? rareCount : "—"}</div>
      <div class="dash-stat-lbl">Conquistas raras (&lt;5%)</div>
      <div class="dash-stat-sub">${hasRarity ? "desbloqueadas" : "abra um jogo para calcular"}</div>
    </div>
    <div class="dash-stat-card">
      <div class="dash-stat-val${hasRarity ? "" : " muted"}" title="${hasRarity ? esc(rarestName) : ""}">${hasRarity ? (rarestPct < 0.1 ? "&lt;0.1%" : rarestPct.toFixed(1) + "%") : "—"}</div>
      <div class="dash-stat-lbl">Conquista mais rara</div>
      <div class="dash-stat-sub" style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${hasRarity ? esc(rarestName) : "abra um jogo para calcular"}</div>
    </div>`;
}

function dateGroup(ts) {
  const s = Date.now() / 1000 - ts, d = 86400;
  if (s < d)    return "Hoje";
  if (s < 2*d)  return "Ontem";
  if (s < 7*d)  return "Esta semana";
  if (s < 30*d) return "Este mês";
  return new Date(ts * 1000).getFullYear().toString();
}

function renderRecentFeed() {
  let items = [];
  for (const [appIdStr, cache] of Object.entries(S.cache)) {
    if (!cache?.achievements?.length) continue;
    const game = S.games.find(g => String(g.appid) === appIdStr);
    if (!game) continue;
    for (const a of cache.achievements)
      if (a.achieved && a.unlocktime > 0)
        items.push({ name: a.name, icon: a.icon, unlocktime: a.unlocktime, appid: appIdStr, gameName: cache.gameName || game.name });
  }
  if (!items.length && S.recentFeedCache?.length) items = S.recentFeedCache;
  items.sort((a, b) => b.unlocktime - a.unlocktime);
  const recent = items.slice(0, 50);

  if (!recent.length) {
    const busy = Object.values(S.cache).every(c => !c?.achievements?.length);
    return `<div class="dash-recent-empty">${busy
      ? '<div class="spinner" style="margin:0 auto 10px"></div>Carregando conquistas…'
      : "Nenhuma conquista desbloqueada encontrada."}</div>`;
  }

  const groups = [];
  let cur = null;
  for (const a of recent) {
    const lbl = dateGroup(a.unlocktime);
    if (lbl !== cur) { cur = lbl; groups.push({ lbl, items: [] }); }
    groups.at(-1).items.push(a);
  }

  return `<div class="recent-list">${groups.map(g => `
    <div class="date-group-header">${g.lbl}</div>
    ${g.items.map(a => `
    <div class="recent-item" data-appid="${a.appid}" role="button" tabindex="0">
      <img class="recent-game-img" src="${steamImg(a.appid)}" alt="" loading="lazy" onerror="this.style.visibility='hidden'">
      ${a.icon ? `<img class="ach-icon recent-ach-icon" src="${esc(a.icon)}" alt="" loading="lazy" onerror="this.style.visibility='hidden'">` : `<div class="ach-icon recent-ach-icon"></div>`}
      <div class="recent-info">
        <div class="recent-ach-name">${esc(a.name)}</div>
        <div class="recent-game-name">${esc(a.gameName)}</div>
      </div>
      <div class="recent-date">${unlockDate(a.unlocktime)}</div>
    </div>`).join("")}`).join("")}</div>`;
}

// ── Export ────────────────────────────────────────────────────────────────────

function exportData() {
  const rows = [["Jogo", "App ID", "Tempo (hrs)", "Total Conquistas", "Desbloqueadas", "Conclusão %"]];
  for (const g of S.games) {
    const c = S.cache[g.appid];
    const pct = c && c.total > 0 ? Math.round(c.unlocked / c.total * 100) : "";
    rows.push([g.name || "", g.appid, Math.round((g.playtime_forever || 0) / 60), c?.total ?? "", c?.unlocked ?? "", pct]);
  }
  const csv = rows.map(r => r.map(v => `"${String(v).replace(/"/g, '""')}"`).join(",")).join("\n");
  const blob = new Blob(["﻿" + csv], { type: "text/csv;charset=utf-8" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `trophy-${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  URL.revokeObjectURL(a.href);
}

// ── Games view ────────────────────────────────────────────────────────────────

async function showGames() {
  S.view = "games";
  $app.innerHTML = renderNav() + `
    <main class="main">
      <div class="toolbar">
        <input id="search" class="search" type="text" placeholder="Buscar jogos… ( / )" value="${esc(S.search)}">
        <div class="tabs" id="game-tabs">
          ${["all","incomplete","perfect","none"].map(f =>
            `<button class="tab ${S.filter===f?"on":""}" data-f="${f}">${
              {all:"Todos",incomplete:"Em Progresso",perfect:"100%",none:"Sem Conquistas"}[f]
            }</button>`).join("")}
        </div>
        <select id="sort-sel" class="sort-sel">
          <option value="playtime">Mais jogados</option>
          <option value="pct-desc">Mais completos</option>
          <option value="pct-asc">Menos completos</option>
          <option value="alpha">A → Z</option>
          <option value="unlocked-desc">Mais desbloqueadas</option>
        </select>
        <span class="count" id="g-count"></span>
      </div>
      <div class="grid" id="grid">${skeletonCards(8)}</div>
    </main>`;

  bindNav();
  document.getElementById("search").addEventListener("input", e => { S.search = e.target.value; renderGrid(); });
  document.getElementById("game-tabs").addEventListener("click", e => {
    const btn = e.target.closest("[data-f]");
    if (!btn) return;
    S.filter = btn.dataset.f;
    document.querySelectorAll("#game-tabs .tab").forEach(t => t.classList.toggle("on", t.dataset.f === S.filter));
    renderGrid();
  });
  document.getElementById("sort-sel").value = S.sort;
  document.getElementById("sort-sel").addEventListener("change", e => { S.sort = e.target.value; renderGrid(); });

  if (!S.games.length) {
    try { S.games = await api("/api/games"); }
    catch {
      document.getElementById("grid").innerHTML = `<div class="err-box" style="grid-column:1/-1">Falha ao carregar jogos. Verifique se seu perfil Steam é público.</div>`;
      return;
    }
  }
  renderGrid();
  loadAchievementsBackground();
}

function filteredGames() {
  let g = S.games;
  if (S.search) { const q = S.search.toLowerCase(); g = g.filter(x => x.name?.toLowerCase().includes(q)); }
  if (S.filter !== "all") {
    g = g.filter(x => {
      const c = S.cache[x.appid];
      if (!c) return true;
      if (S.filter === "none")       return c.total === 0;
      if (S.filter === "perfect")    return c.total > 0 && c.unlocked === c.total;
      if (S.filter === "incomplete") return c.total > 0 && c.unlocked > 0 && c.unlocked < c.total;
      return false;
    });
  }
  return sortedGames(g);
}

function sortedGames(games) {
  if (S.sort === "playtime") return games;
  if (S.sort === "alpha") return [...games].sort((a, b) => (a.name||"").localeCompare(b.name||""));
  if (S.sort === "unlocked-desc") return [...games].sort((a, b) => (S.cache[b.appid]?.unlocked ?? -1) - (S.cache[a.appid]?.unlocked ?? -1));
  return [...games].sort((a, b) => {
    const ca = S.cache[a.appid], cb = S.cache[b.appid];
    const pA = (ca && ca.total > 0) ? ca.unlocked / ca.total : null;
    const pB = (cb && cb.total > 0) ? cb.unlocked / cb.total : null;
    if (pA === null && pB === null) return 0;
    if (pA === null) return 1; if (pB === null) return -1;
    return S.sort === "pct-desc" ? pB - pA : pA - pB;
  });
}

function renderGrid() {
  const grid = document.getElementById("grid");
  const cnt  = document.getElementById("g-count");
  if (!grid) return;
  const games = filteredGames();
  if (cnt) cnt.textContent = `${games.length} jogo${games.length !== 1 ? "s" : ""}`;
  if (!games.length) { grid.innerHTML = `<div class="empty" style="grid-column:1/-1"><h3>Nenhum jogo encontrado</h3><p>Tente ajustar a busca ou o filtro.</p></div>`; return; }
  grid.innerHTML = games.map(g => gameCard(g)).join("");
  grid.querySelectorAll(".card").forEach(card => card.addEventListener("click", () => goAchievements(card.dataset.id)));
}

function gameCard(g) {
  const c = S.cache[g.appid];
  let prog;
  if (!c) {
    prog = `<span class="prog-none">—</span>`;
  } else if (c.total === 0) {
    prog = `<span class="prog-none">Sem conquistas</span>`;
  } else {
    const pct = Math.round((c.unlocked / c.total) * 100), gold = c.unlocked === c.total;
    prog = `<div class="prog-block"><div class="prog-meta"><span class="prog-count">${c.unlocked}/${c.total}</span><span class="prog-pct${gold?" gold":""}">${pct}%</span></div><div class="prog-bar"><div class="prog-fill${gold?" gold":""}" style="width:${pct}%"></div></div></div>`;
  }
  return `<div class="card" data-id="${g.appid}"><img class="card-img" src="${steamImg(g.appid)}" alt="${esc(g.name)}" loading="lazy" onerror="this.style.visibility='hidden'"><div class="card-body"><div class="card-name" title="${esc(g.name)}">${esc(g.name||"Unknown Game")}</div><div class="card-playtime">${playtime(g.playtime_forever)}</div>${prog}</div></div>`;
}

function skeletonCards(n) {
  return Array.from({length:n},()=>`<div class="card" style="pointer-events:none"><div class="card-img skeleton"></div><div class="card-body"><div class="skeleton" style="height:13px;width:65%;margin-bottom:7px"></div><div class="skeleton" style="height:11px;width:38%;margin-bottom:9px"></div><div class="skeleton" style="height:3px"></div></div></div>`).join("");
}

async function loadAchievementsBackground() {
  const pending = S.games.filter(g => !S.cache[g.appid] || S.cache[g.appid]._stub);
  for (let i = 0; i < pending.length; i += 5) {
    await Promise.all(pending.slice(i,i+5).map(async g => {
      try { S.cache[g.appid] = await api(`/api/games/${g.appid}/achievements`); }
      catch { S.cache[g.appid] = { total:0, unlocked:0, achievements:[] }; }
      if (S.view === "games")     renderGrid();
      if (S.view === "dashboard") refreshDashboard();
    }));
    if (i + 5 < pending.length) await new Promise(r => setTimeout(r, 150));
  }
  persistCache();
}

// ── Achievements view ─────────────────────────────────────────────────────────

async function showAchievements(appId) {
  S.view = "achievements"; S.currentAppId = appId; S.achSearch = ""; S.achRarityFilter = "all";
  const game = S.games.find(g => String(g.appid) === String(appId));
  const name = game?.name || "Game";

  $app.innerHTML = renderNav() + `
    <main class="main">
      <button class="back" id="back">← Voltar <kbd>Esc</kbd></button>
      <div class="ach-wrap">
        <div class="gh">
          <img class="gh-img" src="${steamHeroImg(appId)}" alt="${esc(name)}" onerror="this.src='${steamImg(appId)}';this.onerror=null">
          <div class="gh-overlay">
            <div class="gh-info"><div class="gh-name" id="gh-name">${esc(name)}</div><div class="gh-stat" id="gh-stat">Carregando…</div></div>
            <div id="ring-slot"></div>
          </div>
        </div>
        <div class="ach-tools" id="ach-tabs">
          ${["all","unlocked","locked"].map(f=>`<button class="tab ${S.achFilter===f?"on":""}" data-f="${f}">${{all:"Todas",unlocked:"Desbloqueadas",locked:"Bloqueadas"}[f]}</button>`).join("")}
          <select id="ach-sort-sel" class="sort-sel ach-sort-sel">
            <option value="default">Padrão</option>
            <option value="rarity-asc">Mais raras</option>
            <option value="rarity-desc">Mais comuns</option>
          </select>
          <a class="btn btn-ghost ach-steam-btn" href="https://steamcommunity.com/profiles/${S.user.id}/stats/${appId}/achievements" target="_blank" rel="noopener">${SVG_EXT} Ver na Steam</a>
        </div>
        <div class="ach-rarity-bar" id="ach-rarity-tabs">
          ${["all","ultra","rare","uncommon","common"].map(r=>`<button class="tab rtab ${S.achRarityFilter===r?"on":""}" data-r="${r}">${{all:"Raridade",ultra:"&lt;1%",rare:"1–5%",uncommon:"5–20%",common:"&gt;20%"}[r]}</button>`).join("")}
        </div>
        <input id="ach-search-input" class="search" type="text" placeholder="Buscar conquista…" style="margin-bottom:12px">
        <div class="ach-list" id="ach-list">${skeletonAch(6)}</div>
      </div>
    </main>`;

  bindNav();
  document.getElementById("back").addEventListener("click", () => S.prevView === "dashboard" ? goDashboard() : goGames());
  document.getElementById("ach-tabs").addEventListener("click", e => {
    const btn = e.target.closest("[data-f]");
    if (!btn) return;
    S.achFilter = btn.dataset.f;
    document.querySelectorAll("#ach-tabs .tab").forEach(t => t.classList.toggle("on", t.dataset.f === S.achFilter));
    const c = S.cache[appId]; if (c?.achievements) renderAchList(c);
  });
  document.getElementById("ach-search-input").addEventListener("input", e => {
    S.achSearch = e.target.value;
    const c = S.cache[appId]; if (c?.achievements) renderAchList(c);
  });
  const sortSel = document.getElementById("ach-sort-sel");
  sortSel.value = S.achSort;
  sortSel.addEventListener("change", async e => {
    S.achSort = e.target.value;
    const c = S.cache[appId];
    if (!c?.achievements) return;
    if ((S.achSort === "rarity-asc" || S.achSort === "rarity-desc") && S.globalStats[appId] == null) {
      try {
        const r = await api(`/api/games/${appId}/global-stats`);
        S.globalStats[appId] = r.percentages || {};
      } catch { S.globalStats[appId] = {}; }
    }
    renderAchList(c);
  });
  document.getElementById("ach-rarity-tabs").addEventListener("click", e => {
    const btn = e.target.closest("[data-r]");
    if (!btn) return;
    S.achRarityFilter = btn.dataset.r;
    document.querySelectorAll("#ach-rarity-tabs .tab").forEach(t => t.classList.toggle("on", t.dataset.r === S.achRarityFilter));
    const c = S.cache[appId]; if (c?.achievements) renderAchList(c);
  });
  try {
    let data = S.cache[appId];
    if (!data || (!data.achievements && !data.error)) { data = await api(`/api/games/${appId}/achievements`); S.cache[appId] = data; }
    renderAchHeader(appId, data);
    renderAchList(data);
    if (S.globalStats[appId] == null) {
      api(`/api/games/${appId}/global-stats`)
        .then(r => {
          S.globalStats[appId] = r.percentages || {};
          if (S.view === "achievements" && S.currentAppId === appId) renderAchList(S.cache[appId]);
        })
        .catch(() => { S.globalStats[appId] = null; });
    }
  } catch {
    document.getElementById("gh-stat").textContent = "Falha ao carregar";
    document.getElementById("ach-list").innerHTML = `<div class="empty"><h3>Erro</h3><p>Não foi possível carregar conquistas.</p></div>`;
  }
}

function renderAchHeader(appId, data) {
  const nameEl = document.getElementById("gh-name"), statEl = document.getElementById("gh-stat"), ring = document.getElementById("ring-slot");
  if (!statEl) return;
  if (data.gameName && nameEl) nameEl.textContent = data.gameName;
  if (data.total === 0) { statEl.textContent = data.error || "Sem conquistas neste jogo"; return; }
  statEl.textContent = `${data.unlocked} / ${data.total} desbloqueadas`;
  const pct = Math.round(data.unlocked / data.total * 100), isGold = data.unlocked === data.total;
  setFavicon(pct, isGold);
  if (ring) {
    const R=21, C=2*Math.PI*R, off=C*(1-data.unlocked/data.total), col=isGold?"var(--gold)":"var(--success)";
    ring.innerHTML = `<svg class="ring" viewBox="0 0 54 54"><circle class="ring-track" cx="27" cy="27" r="${R}"/><circle class="ring-fill" cx="27" cy="27" r="${R}" stroke="${col}" stroke-dasharray="${C.toFixed(2)}" stroke-dashoffset="${off.toFixed(2)}"/><text class="ring-pct" x="27" y="28">${pct}%</text></svg>`;
  }
}

function renderAchList(data) {
  const el = document.getElementById("ach-list");
  if (!el) return;
  if (!data.achievements?.length) {
    el.innerHTML = `<div class="empty"><h3>${data.error||"Sem conquistas"}</h3><p>${data.error==="Profile is not public"?"Torne seu perfil público para visualizar conquistas.":"Este jogo não possui conquistas Steam."}</p></div>`;
    return;
  }
  let list = data.achievements;
  if (S.achFilter === "unlocked") list = list.filter(a => a.achieved);
  if (S.achFilter === "locked")   list = list.filter(a => !a.achieved);
  if (S.achSearch) { const q = S.achSearch.toLowerCase(); list = list.filter(a => a.name.toLowerCase().includes(q) || (a.description||"").toLowerCase().includes(q)); }
  if (S.achRarityFilter !== "all") {
    const rawGs = S.globalStats[S.currentAppId];
    if (rawGs == null) {
      el.innerHTML = `<div class="empty"><h3>${rawGs === undefined ? "Carregando raridade…" : "Dados de raridade indisponíveis"}</h3><p>${rawGs === undefined ? "Aguarde o carregamento dos percentuais globais." : "Não foi possível buscar os dados de raridade."}</p></div>`;
      return;
    }
    const ranges = { ultra: [0, 1], rare: [1, 5], uncommon: [5, 20], common: [20, 101] };
    const [lo, hi] = ranges[S.achRarityFilter];
    list = list.filter(a => { const p = rawGs[a.apiname]; return p != null && p >= lo && p < hi; });
  }
  if (!list.length) { el.innerHTML = `<div class="empty"><h3>Nada aqui</h3><p>Tente outro filtro ou busca.</p></div>`; return; }

  const gs = S.globalStats[S.currentAppId] || {};
  if (S.achSort === "rarity-asc")
    list = [...list].sort((a, b) => (gs[a.apiname] ?? 101) - (gs[b.apiname] ?? 101));
  else if (S.achSort === "rarity-desc")
    list = [...list].sort((a, b) => (gs[b.apiname] ?? -1) - (gs[a.apiname] ?? -1));

  el.innerHTML = list.map(a => {
    const gp = gs[a.apiname];
    let rarityHtml = "";
    if (gp != null) {
      const pStr = gp < 0.1 ? "< 0.1" : gp.toFixed(1);
      const cls  = gp < 5 ? " rare" : gp < 20 ? " uncommon" : "";
      rarityHtml = `<div class="ach-rarity${cls}">${pStr}% dos jogadores</div>`;
    }
    return `
    <div class="ach-item ${a.achieved?"unlocked":"locked"}">
      ${a.icon?`<img class="ach-icon" src="${esc(a.icon)}" alt="" loading="lazy" onerror="this.style.visibility='hidden'">`:`<div class="ach-icon"></div>`}
      <div class="ach-info">
        <div class="ach-name">${esc(a.name)}</div>
        ${a.description?`<div class="ach-desc">${esc(a.description)}</div>`:""}
        ${rarityHtml}
      </div>
      ${a.achieved&&a.unlocktime?`<div class="ach-date">${unlockDate(a.unlocktime)}</div>`:""}
      ${a.achieved?`<div class="ach-check">${SVG_CHK}</div>`:""}
    </div>`;
  }).join("");
}

function skeletonAch(n) {
  return Array.from({length:n},()=>`<div class="ach-item" style="pointer-events:none"><div class="ach-icon skeleton"></div><div class="ach-info"><div class="skeleton" style="height:13px;width:55%;margin-bottom:5px"></div><div class="skeleton" style="height:11px;width:75%"></div></div></div>`).join("");
}

// ── Friends list ──────────────────────────────────────────────────────────────

async function showFriends() {
  S.view = "friends";
  $app.innerHTML = renderNav() + `
    <main class="main">
      <div class="section-header">
        <span class="section-title">Amigos</span>
        <span class="section-count" id="f-count"></span>
      </div>
      <div class="tabs" id="friends-tabs" style="margin-bottom:12px">
        <button class="tab ${S.friendsTab==="list"?"on":""}" data-t="list">Lista</button>
        <button class="tab ${S.friendsTab==="leaderboard"?"on":""}" data-t="leaderboard">Ranking</button>
      </div>
      <input id="f-search" class="search" style="max-width:360px;margin-bottom:16px;display:${S.friendsTab==="list"?"":"none"}" type="text" placeholder="Buscar amigo…">
      <div id="f-list"><div class="spinner-screen" style="min-height:200px"><div class="spinner"></div></div></div>
    </main>`;
  bindNav();

  if (!S.games.length) {
    try { S.games = await api("/api/games"); } catch { /* counts will show as unknown */ }
  }

  if (!S.friends.length) {
    try {
      const data = await api("/api/friends");
      if (data.error === "friends_private") {
        document.getElementById("f-list").innerHTML = `<div class="friends-empty"><h3>Lista de amigos privada</h3><p>Torne sua lista de amigos pública nas configurações de privacidade do Steam.</p></div>`;
        return;
      }
      S.friends = data.friends || [];
    } catch {
      document.getElementById("f-list").innerHTML = `<div class="err-box">Falha ao carregar amigos.</div>`;
      return;
    }
  }

  if (S.friendsTab === "leaderboard") renderLeaderboard(); else renderFriendsList();
  document.getElementById("f-search").addEventListener("input", renderFriendsList);
  document.getElementById("friends-tabs")?.addEventListener("click", e => {
    const btn = e.target.closest("[data-t]");
    if (!btn) return;
    S.friendsTab = btn.dataset.t;
    document.querySelectorAll("#friends-tabs .tab").forEach(t => t.classList.toggle("on", t.dataset.t === S.friendsTab));
    const searchEl = document.getElementById("f-search");
    if (searchEl) searchEl.style.display = S.friendsTab === "list" ? "" : "none";
    if (S.friendsTab === "leaderboard") renderLeaderboard(); else renderFriendsList();
  });
  loadFriendCountsBackground(S.friends);
}

function renderFriendsList() {
  const q    = document.getElementById("f-search")?.value.toLowerCase() ?? "";
  const list = q ? S.friends.filter(f => f.displayName.toLowerCase().includes(q)) : S.friends;
  const cnt  = document.getElementById("f-count");
  if (cnt) cnt.textContent = `${list.length} amigo${list.length !== 1 ? "s" : ""}`;
  const el = document.getElementById("f-list");
  if (!el) return;
  if (!list.length) { el.innerHTML = `<div class="friends-empty"><h3>Nenhum amigo encontrado</h3></div>`; return; }
  el.innerHTML = `<div class="friends-list">${list.map(f => `
    <div class="friend-item" data-id="${f.id}">
      ${f.avatar?`<img class="friend-av" src="${esc(f.avatar)}" alt="" onerror="this.style.visibility='hidden'">`:`<div class="friend-av"></div>`}
      <div class="friend-meta">
        <span class="friend-name">${esc(f.displayName)}</span>
        ${friendCountBadge(f.id)}
      </div>
      <button class="btn btn-ghost friend-profile-btn" data-pid="${f.id}" title="Ver perfil">↗</button>
      <span class="friend-arrow">›</span>
    </div>`).join("")}</div>`;
  el.querySelectorAll(".friend-item").forEach(item => {
    item.addEventListener("click", e => {
      if (e.target.closest(".friend-profile-btn")) return;
      const fid = item.dataset.id;
      S.friendView = S.friends.find(f => f.id === fid) || null;
      goComparison(fid);
    });
  });
  el.querySelectorAll(".friend-profile-btn").forEach(btn => {
    btn.addEventListener("click", e => {
      e.stopPropagation();
      const fid = btn.dataset.pid;
      S.friendView = S.friends.find(f => f.id === fid) || null;
      goFriendProfile(fid);
    });
  });
}

function friendCountBadge(friendId) {
  const fg = S.friendGames[friendId];
  if (!fg) return `<span class="friend-count" data-fid="${friendId}">···</span>`;
  if (fg.error === "games_private") return `<span class="friend-count private" data-fid="${friendId}">Biblioteca privada</span>`;
  if (fg.error === "fetch_failed")  return `<span class="friend-count private" data-fid="${friendId}">Erro ao carregar</span>`;
  const userIds = new Set(S.games.map(g => String(g.appid)));
  const shared  = fg.games.filter(g => userIds.has(String(g.appid))).length;
  return `<span class="friend-count" data-fid="${friendId}">${shared} jogo${shared!==1?"s":""} em comum</span>`;
}

function updateFriendCountBadge(friendId) {
  const el = document.querySelector(`.friend-count[data-fid="${friendId}"]`);
  if (el) el.outerHTML = friendCountBadge(friendId);
}

function renderLeaderboard() {
  const el  = document.getElementById("f-list");
  const cnt = document.getElementById("f-count");
  if (!el) return;
  const userIds = new Set(S.games.map(g => String(g.appid)));
  const ranked = [...S.friends].map(f => {
    const fg = S.friendGames[f.id];
    if (!fg || fg.error) return { ...f, shared: null };
    return { ...f, shared: fg.games.filter(g => userIds.has(String(g.appid))).length };
  }).sort((a, b) => (b.shared ?? -1) - (a.shared ?? -1));
  if (cnt) cnt.textContent = `${S.friends.length} amigo${S.friends.length !== 1 ? "s" : ""}`;
  if (!ranked.length) { el.innerHTML = `<div class="friends-empty"><h3>Nenhum amigo</h3></div>`; return; }
  el.innerHTML = `<div class="friends-list">${ranked.map((f, i) => `
    <div class="friend-item" data-id="${f.id}">
      <span class="leader-rank">${i + 1}</span>
      ${f.avatar ? `<img class="friend-av" src="${esc(f.avatar)}" alt="" onerror="this.style.visibility='hidden'">` : `<div class="friend-av"></div>`}
      <div class="friend-meta">
        <span class="friend-name">${esc(f.displayName)}</span>
        <span class="friend-count">${f.shared !== null ? `${f.shared} jogo${f.shared !== 1 ? "s" : ""} em comum` : "···"}</span>
      </div>
      <span class="friend-arrow">›</span>
    </div>`).join("")}</div>`;
  el.querySelectorAll(".friend-item").forEach(item => {
    item.addEventListener("click", () => {
      const fid = item.dataset.id;
      S.friendView = S.friends.find(f => f.id === fid) || null;
      goComparison(fid);
    });
  });
}

async function loadFriendCountsBackground(list) {
  const pending = list.filter(f => S.friendGames[f.id] === undefined);
  for (let i = 0; i < pending.length; i += 5) {
    await Promise.all(pending.slice(i,i+5).map(async f => {
      try {
        const data = await api(`/api/friends/${f.id}/games`);
        S.friendGames[f.id] = data.error === "games_private"
          ? { games: [], error: "games_private" }
          : { games: data.games || [] };
      } catch {
        S.friendGames[f.id] = { games: [], error: "fetch_failed" };
      }
      if (S.view === "friends") {
        if (S.friendsTab === "leaderboard") renderLeaderboard();
        else updateFriendCountBadge(f.id);
      }
    }));
    if (i + 5 < pending.length) await new Promise(r => setTimeout(r, 150));
  }
}

// ── Friend profile ────────────────────────────────────────────────────────────

async function showFriendProfile(friendId) {
  S.view = "friend-profile";
  if (!S.friendView || S.friendView.id !== friendId)
    S.friendView = S.friends.find(f => f.id === friendId) || { id: friendId, displayName: "Amigo", avatar: null };
  const friend = S.friendView;

  $app.innerHTML = renderNav() + `
    <main class="main">
      <button class="back" id="back">← Amigos <kbd>Esc</kbd></button>
      <div class="profile-hero">
        ${friend.avatar ? `<img class="profile-av" src="${esc(friend.avatar)}" alt="">` : `<div class="profile-av"></div>`}
        <div class="profile-info">
          <div class="profile-name">${esc(friend.displayName)}</div>
          <div class="profile-stat" id="profile-stat">Carregando…</div>
        </div>
        <button class="btn btn-ghost" id="profile-cmp-btn">Comparar conquistas</button>
      </div>
      <div id="profile-body"><div class="spinner-screen" style="min-height:200px"><div class="spinner"></div></div></div>
    </main>`;

  bindNav();
  document.getElementById("back").addEventListener("click", goFriends);
  document.getElementById("profile-cmp-btn").addEventListener("click", () => {
    S.friendView = friend;
    goComparison(friendId);
  });

  if (!S.friendGames[friendId]) {
    try {
      const data = await api(`/api/friends/${friendId}/games`);
      S.friendGames[friendId] = data.error === "games_private"
        ? { games: [], error: "games_private" }
        : { games: data.games || [] };
    } catch {
      document.getElementById("profile-body").innerHTML = `<div class="err-box">Não foi possível carregar a biblioteca do amigo.</div>`;
      return;
    }
  }

  const fg = S.friendGames[friendId];
  const statEl = document.getElementById("profile-stat");

  if (fg.error === "games_private") {
    if (statEl) statEl.textContent = "Biblioteca privada";
    document.getElementById("profile-body").innerHTML = `<div class="friends-empty"><h3>Biblioteca privada</h3><p>Este amigo não tem os detalhes de jogo públicos nas configurações do Steam.</p></div>`;
    return;
  }

  const userIds = new Set(S.games.map(g => String(g.appid)));
  const sharedCount = fg.games.filter(g => userIds.has(String(g.appid))).length;
  if (statEl) statEl.textContent = `${fg.games.length} jogo${fg.games.length !== 1 ? "s" : ""} na biblioteca · ${sharedCount} em comum`;

  renderProfileBody(friendId, fg.games);
}

function renderProfileBody(friendId, games) {
  const el = document.getElementById("profile-body");
  if (!el) return;
  if (!games.length) {
    el.innerHTML = `<div class="empty"><h3>Sem jogos</h3><p>Biblioteca vazia.</p></div>`;
    return;
  }
  const userIds = new Set(S.games.map(g => String(g.appid)));
  const sorted = [...games].sort((a, b) => (a.name||"").localeCompare(b.name||""));

  el.innerHTML = `
    <div class="section-header" style="margin-top:20px;margin-bottom:12px">
      <span class="section-title">Biblioteca (${games.length} jogos)</span>
    </div>
    <div class="cmp-list">${sorted.map(g => {
      const fc = S.friendCache[`${friendId}/${g.appid}`];
      const isShared = userIds.has(String(g.appid));
      const pct = fc?.total > 0 ? Math.round(fc.unlocked / fc.total * 100) : null;
      const bar = fc?.total > 0
        ? `<div class="cmp-bar-row"><div class="prog-bar" style="flex:1"><div class="prog-fill${pct===100?" gold":""}" style="width:${pct}%"></div></div><span class="cmp-pct">${pct}%</span></div>`
        : `<span class="friend-count">${fc ? "Sem conquistas" : "—"}</span>`;
      return `<div class="cmp-item${isShared?" is-shared":""}" data-id="${g.appid}" style="${isShared?"":"opacity:0.5"}">
        <img class="cmp-img" src="${steamImg(g.appid)}" alt="" loading="lazy" onerror="this.style.visibility='hidden'">
        <div class="cmp-body">
          <div class="cmp-name">${esc(g.name||"Unknown Game")}</div>
          ${bar}
        </div>
        ${isShared ? `<span style="font-size:10px;color:var(--accent);flex-shrink:0">comum</span>` : ""}
      </div>`;
    }).join("")}</div>`;

  el.querySelectorAll(".cmp-item.is-shared").forEach(item => {
    item.addEventListener("click", () => {
      S.friendView = S.friends.find(f => f.id === friendId) || S.friendView;
      goAchComparison(friendId, item.dataset.id);
    });
  });
}

// ── Comparison view ───────────────────────────────────────────────────────────

async function showComparison(friendId) {
  S.view = "comparison";
  S.cmpFilter = "all";
  S.cmpSearch = "";
  if (!S.friendView || S.friendView.id !== friendId)
    S.friendView = S.friends.find(f => f.id === friendId) || { id: friendId, displayName: "Amigo", avatar: null };
  const friend = S.friendView;

  $app.innerHTML = renderNav() + `
    <main class="main">
      <button class="back" id="back">← Amigos <kbd>Esc</kbd></button>
      <div class="cmp-hero">
        ${friend.avatar?`<img class="cmp-hero-av" src="${esc(friend.avatar)}" alt="">`:`<div class="cmp-hero-av"></div>`}
        <div class="cmp-hero-info">
          <div class="cmp-hero-name">${esc(friend.displayName)}</div>
          <div class="cmp-hero-stat" id="cmp-stat">Carregando jogos em comum…</div>
          <button class="btn btn-ghost" id="cmp-profile-btn" style="margin-top:6px;font-size:11px">Ver perfil</button>
        </div>
        <div class="cmp-averages">
          <div class="cmp-avg"><span class="cmp-avg-val you" id="avg-you">—</span><span class="cmp-avg-lbl">Você</span></div>
          <div class="cmp-avg"><span class="cmp-avg-val friend" id="avg-friend">—</span><span class="cmp-avg-lbl">Amigo</span></div>
        </div>
      </div>
      <div class="tabs" id="cmp-tabs" style="margin-bottom:16px">
        ${["all","you","friend"].map(f=>`<button class="tab ${S.cmpFilter===f?"on":""}" data-f="${f}">${{all:"Todos",you:"Você na frente",friend:"Amigo na frente"}[f]}</button>`).join("")}
      </div>
      <input id="cmp-search-input" class="search" type="text" placeholder="Buscar jogo em comum…" style="margin-bottom:12px">
      <div id="cmp-list"><div class="spinner-screen" style="min-height:200px"><div class="spinner"></div></div></div>
    </main>`;

  bindNav();
  document.getElementById("back").addEventListener("click", goFriends);
  document.getElementById("cmp-profile-btn").addEventListener("click", () => {
    S.friendView = friend;
    goFriendProfile(friendId);
  });
  document.getElementById("cmp-search-input").addEventListener("input", e => {
    S.cmpSearch = e.target.value;
    renderCmpList(friendId);
  });
  document.getElementById("cmp-tabs").addEventListener("click", e => {
    const btn = e.target.closest("[data-f]");
    if (!btn) return;
    S.cmpFilter = btn.dataset.f;
    document.querySelectorAll("#cmp-tabs .tab").forEach(t => t.classList.toggle("on", t.dataset.f === S.cmpFilter));
    renderCmpList(friendId);
  });

  if (!S.games.length) {
    try { S.games = await api("/api/games"); } catch { /* continue */ }
  }
  if (!S.friendGames[friendId]) {
    try {
      const data = await api(`/api/friends/${friendId}/games`);
      S.friendGames[friendId] = data.error === "games_private"
        ? { games: [], error: "games_private" }
        : { games: data.games || [] };
    } catch {
      document.getElementById("cmp-list").innerHTML = `<div class="err-box">Não foi possível carregar a biblioteca do amigo. O perfil pode ser privado.</div>`;
      return;
    }
  }

  const fg = S.friendGames[friendId];
  if (fg.error === "games_private") {
    document.getElementById("cmp-stat").textContent = "Biblioteca privada";
    document.getElementById("cmp-list").innerHTML = `<div class="friends-empty"><h3>Biblioteca de jogos privada</h3><p>Este amigo precisa tornar os "Detalhes do jogo" públicos nas configurações de privacidade da Steam para permitir a comparação.</p></div>`;
    return;
  }

  const sharedGames = sharedGamesFor(friendId);
  document.getElementById("cmp-stat").textContent = `${sharedGames.length} jogo${sharedGames.length!==1?"s":""} em comum`;
  renderCmpList(friendId, sharedGames);
  if (sharedGames.length) loadComparisonBackground(friendId, sharedGames);
}

function sharedGamesFor(friendId) {
  const userAppIds = new Set(S.games.map(g => String(g.appid)));
  const fg = S.friendGames[friendId];
  if (!fg || fg.error) return [];
  return fg.games
    .filter(g => userAppIds.has(String(g.appid)))
    .sort((a,b) => (a.name||"").localeCompare(b.name||""));
}

function renderCmpList(friendId, sharedGames) {
  const el = document.getElementById("cmp-list");
  if (!el) return;
  let games = sharedGames || sharedGamesFor(friendId);
  if (S.cmpSearch) { const q = S.cmpSearch.toLowerCase(); games = games.filter(g => (g.name||"").toLowerCase().includes(q)); }

  let filtered = games.filter(g => {
    if (S.cmpFilter === "all") return true;
    const uc = S.cache[g.appid], fc = S.friendCache[`${friendId}/${g.appid}`];
    if (!uc || !fc || !uc.total || !fc.total) return true;
    const youP = uc.unlocked / uc.total, fP = fc.unlocked / fc.total;
    return S.cmpFilter === "you" ? youP > fP : fP > youP;
  });

  const withBoth = games.filter(g => {
    const uc = S.cache[g.appid], fc = S.friendCache[`${friendId}/${g.appid}`];
    return uc?.total > 0 && fc?.total > 0;
  });
  const fMap = {};
  withBoth.forEach(g => { const k=`${friendId}/${g.appid}`; if(S.friendCache[k]) fMap[g.appid]=S.friendCache[k]; });
  const yAvg = avgPct(withBoth, S.cache), fAvg = avgPct(withBoth, fMap);
  const avgYouEl = document.getElementById("avg-you"), avgFEl = document.getElementById("avg-friend");
  if (avgYouEl) avgYouEl.textContent = yAvg !== null ? yAvg + "%" : "—";
  if (avgFEl)   avgFEl.textContent   = fAvg !== null ? fAvg + "%" : "—";

  if (!filtered.length) { el.innerHTML = `<div class="empty"><h3>Nenhum jogo</h3><p>Tente outro filtro.</p></div>`; return; }

  el.innerHTML = `<div class="cmp-list">${filtered.map(g => cmpGameRow(friendId, g)).join("")}</div>`;
  el.querySelectorAll(".cmp-item").forEach(item => {
    item.addEventListener("click", () => {
      S.friendView = S.friends.find(f => f.id === friendId) || S.friendView;
      goAchComparison(friendId, item.dataset.id);
    });
  });
}

function cmpGameRow(friendId, g) {
  const uc = S.cache[g.appid];
  const fc = S.friendCache[`${friendId}/${g.appid}`];
  const youPct    = (uc && uc.total > 0) ? Math.round(uc.unlocked / uc.total * 100) : null;
  const friendPct = (fc && fc.total > 0) ? Math.round(fc.unlocked / fc.total * 100) : null;
  const barYou    = youPct !== null
    ? `<div class="cmp-bar-row"><span class="cmp-who">Você</span><div class="prog-bar"><div class="prog-fill" style="width:${youPct}%"></div></div><span class="cmp-pct">${youPct}%</span></div>`
    : `<div class="cmp-bar-row"><span class="cmp-who">Você</span><span class="cmp-loading">—</span></div>`;
  const barFriend = friendPct !== null
    ? `<div class="cmp-bar-row"><span class="cmp-who friend">Amigo</span><div class="prog-bar"><div class="prog-fill friend" style="width:${friendPct}%"></div></div><span class="cmp-pct friend">${friendPct}%</span></div>`
    : `<div class="cmp-bar-row"><span class="cmp-who friend">Amigo</span><span class="cmp-loading">—</span></div>`;
  return `<div class="cmp-item" data-id="${g.appid}">
    <img class="cmp-img" src="${steamImg(g.appid)}" alt="" loading="lazy" onerror="this.style.visibility='hidden'">
    <div class="cmp-body"><div class="cmp-name">${esc(g.name||"Unknown Game")}</div><div class="cmp-bars">${barYou}${barFriend}</div></div>
  </div>`;
}

async function loadComparisonBackground(friendId, sharedGames) {
  const pending = sharedGames.filter(g =>
    S.cache[g.appid] === undefined || S.friendCache[`${friendId}/${g.appid}`] === undefined
  );
  for (let i = 0; i < pending.length; i += 5) {
    await Promise.all(pending.slice(i,i+5).map(async g => {
      const [ucR, fcR] = await Promise.allSettled([
        S.cache[g.appid]
          ? Promise.resolve(S.cache[g.appid])
          : api(`/api/games/${g.appid}/achievements`),
        S.friendCache[`${friendId}/${g.appid}`]
          ? Promise.resolve(S.friendCache[`${friendId}/${g.appid}`])
          : api(`/api/games/${g.appid}/achievements?steamid=${friendId}`),
      ]);
      if (ucR.status === "fulfilled") S.cache[g.appid] = ucR.value;
      else if (!S.cache[g.appid])   S.cache[g.appid] = { total:0, unlocked:0, achievements:[] };
      const fKey = `${friendId}/${g.appid}`;
      if (fcR.status === "fulfilled") S.friendCache[fKey] = fcR.value;
      else if (!S.friendCache[fKey]) S.friendCache[fKey] = { total:0, unlocked:0, achievements:[] };
      if (S.view === "comparison") renderCmpList(friendId);
    }));
    if (i + 5 < pending.length) await new Promise(r => setTimeout(r, 150));
  }
}

// ── Achievement comparison ────────────────────────────────────────────────────

async function showAchComparison(friendId, appId) {
  S.view = "ach-compare";
  S.achCmpFilter = "all";
  if (!S.friendView || S.friendView.id !== friendId)
    S.friendView = S.friends.find(f => f.id === friendId) || { id: friendId, displayName: "Amigo", avatar: null };
  const friend = S.friendView;
  const game   = S.games.find(g => String(g.appid) === String(appId));
  const name   = game?.name || "Game";

  $app.innerHTML = renderNav() + `
    <main class="main">
      <button class="back" id="back">← ${esc(friend.displayName)} <kbd>Esc</kbd></button>
      <div class="ach-wrap">
        <div class="gh">
          <img class="gh-img" src="${steamHeroImg(appId)}" alt="${esc(name)}" onerror="this.src='${steamImg(appId)}';this.onerror=null">
          <div class="gh-overlay">
            <div class="gh-info"><div class="gh-name">${esc(name)}</div><div class="gh-stat" id="cmp-ach-stat">Carregando…</div></div>
          </div>
        </div>
        <div class="ach-tools" id="cmp-ach-tabs">
          ${["all","both","you","friend","none"].map(f=>`<button class="tab ${S.achCmpFilter===f?"on":""}" data-f="${f}">${{all:"Todas",both:"Ambos",you:"Só você",friend:"Só amigo",none:"Nenhum"}[f]}</button>`).join("")}
        </div>
        <div class="ach-list" id="cmp-ach-list">${skeletonAch(6)}</div>
      </div>
    </main>`;

  bindNav();
  document.getElementById("back").addEventListener("click", () => goComparison(friendId));
  document.getElementById("cmp-ach-tabs").addEventListener("click", e => {
    const btn = e.target.closest("[data-f]");
    if (!btn) return;
    S.achCmpFilter = btn.dataset.f;
    document.querySelectorAll("#cmp-ach-tabs .tab").forEach(t => t.classList.toggle("on", t.dataset.f === S.achCmpFilter));
    const uc = S.cache[appId], fc = S.friendCache[`${friendId}/${appId}`];
    if (uc && fc) renderAchCmpList(uc, fc);
  });

  try {
    const [ucRes, fcRes] = await Promise.all([
      S.cache[appId] ? Promise.resolve(S.cache[appId]) : api(`/api/games/${appId}/achievements`),
      S.friendCache[`${friendId}/${appId}`] ? Promise.resolve(S.friendCache[`${friendId}/${appId}`]) : api(`/api/games/${appId}/achievements?steamid=${friendId}`),
    ]);
    S.cache[appId] = ucRes;
    S.friendCache[`${friendId}/${appId}`] = fcRes;
    const stat = document.getElementById("cmp-ach-stat");
    if (stat) stat.textContent = `Você: ${ucRes.unlocked||0}/${ucRes.total||0}  ·  ${esc(friend.displayName)}: ${fcRes.unlocked||0}/${fcRes.total||0}`;
    renderAchCmpList(ucRes, fcRes);
  } catch {
    document.getElementById("cmp-ach-stat").textContent = "Falha ao carregar";
    document.getElementById("cmp-ach-list").innerHTML = `<div class="empty"><h3>Erro</h3><p>Não foi possível carregar conquistas.</p></div>`;
  }
}

function renderAchCmpList(userData, friendData) {
  const el = document.getElementById("cmp-ach-list");
  if (!el) return;
  if (!userData.achievements?.length) {
    el.innerHTML = `<div class="empty"><h3>Sem conquistas</h3><p>Este jogo não possui conquistas Steam.</p></div>`;
    return;
  }
  const friendMap = Object.fromEntries((friendData.achievements||[]).map(a => [a.apiname, a.achieved]));
  let list = userData.achievements.map(a => ({ ...a, youHave: a.achieved, friendHas: friendMap[a.apiname] ?? false }));

  const order = a => a.youHave && a.friendHas ? 0 : a.youHave ? 1 : a.friendHas ? 2 : 3;
  list.sort((a, b) => order(a) - order(b));

  if (S.achCmpFilter === "both")   list = list.filter(a => a.youHave && a.friendHas);
  if (S.achCmpFilter === "you")    list = list.filter(a => a.youHave && !a.friendHas);
  if (S.achCmpFilter === "friend") list = list.filter(a => !a.youHave && a.friendHas);
  if (S.achCmpFilter === "none")   list = list.filter(a => !a.youHave && !a.friendHas);

  if (!list.length) { el.innerHTML = `<div class="empty"><h3>Nada aqui</h3><p>Tente outro filtro.</p></div>`; return; }

  el.innerHTML = `
    <div class="ach-cmp-header">
      <span class="ach-cmp-lbl you">V</span>
      <span class="ach-cmp-lbl friend">A</span>
    </div>` +
    list.map(a => `
    <div class="ach-cmp-item${!a.youHave&&!a.friendHas?" dim":""}">
      ${a.icon?`<img class="ach-icon" src="${esc(a.icon)}" alt="" loading="lazy" onerror="this.style.visibility='hidden'">`:`<div class="ach-icon"></div>`}
      <div class="ach-info"><div class="ach-name">${esc(a.name)}</div>${a.description?`<div class="ach-desc">${esc(a.description)}</div>`:""}</div>
      <div class="ach-dots">
        <div class="ach-dot${a.youHave?" you-on":""}">${a.youHave?SVG_CHK:""}</div>
        <div class="ach-dot${a.friendHas?" friend-on":""}">${a.friendHas?SVG_CHK:""}</div>
      </div>
    </div>`).join("");
}

// ── Global search ─────────────────────────────────────────────────────────────

function toggleGlobalSearch() {
  if (S.searchOpen) {
    S.searchOpen = false;
    document.getElementById("search-overlay")?.remove();
  } else {
    S.searchOpen = true;
    openGlobalSearch();
  }
}

function openGlobalSearch() {
  const overlay = document.createElement("div");
  overlay.id = "search-overlay";
  overlay.className = "search-overlay";
  overlay.innerHTML = `
    <div class="search-modal">
      <input id="global-search-input" class="search search-global" type="text" placeholder="Buscar jogos e conquistas…" autocomplete="off">
      <div id="search-results" class="search-results"></div>
    </div>`;
  document.body.appendChild(overlay);
  overlay.addEventListener("click", e => {
    if (e.target === overlay) { S.searchOpen = false; overlay.remove(); }
  });
  const input = document.getElementById("global-search-input");
  input.focus();
  input.addEventListener("input", () => renderGlobalResults(input.value));
}

function renderGlobalResults(q) {
  const el = document.getElementById("search-results");
  if (!el) return;
  if (!q.trim()) { el.innerHTML = ""; return; }
  const lower = q.toLowerCase();

  const gameMatches = S.games.filter(g => g.name?.toLowerCase().includes(lower)).slice(0, 6);

  const achMatches = [];
  outer: for (const [appIdStr, cache] of Object.entries(S.cache)) {
    if (!cache?.achievements?.length) continue;
    const game = S.games.find(g => String(g.appid) === appIdStr);
    for (const a of cache.achievements) {
      if (a.name.toLowerCase().includes(lower) || (a.description||"").toLowerCase().includes(lower)) {
        achMatches.push({ ...a, appid: appIdStr, gameName: cache.gameName || game?.name || "" });
        if (achMatches.length >= 6) break outer;
      }
    }
  }

  if (!gameMatches.length && !achMatches.length) {
    el.innerHTML = `<div class="search-empty">Nenhum resultado para "${esc(q)}"</div>`;
    return;
  }

  let html = "";
  if (gameMatches.length) {
    html += `<div class="search-section-lbl">Jogos</div>`;
    html += gameMatches.map(g => `
      <div class="search-result-item" data-id="${g.appid}">
        <img class="search-result-img" src="${steamImg(g.appid)}" alt="" loading="lazy" onerror="this.style.visibility='hidden'">
        <div class="search-result-info">
          <div class="search-result-name">${esc(g.name || "Unknown Game")}</div>
          ${S.cache[g.appid]?.total > 0 ? `<div class="search-result-sub">${S.cache[g.appid].unlocked}/${S.cache[g.appid].total} conquistas</div>` : ""}
        </div>
      </div>`).join("");
  }
  if (achMatches.length) {
    html += `<div class="search-section-lbl">Conquistas</div>`;
    html += achMatches.map(a => `
      <div class="search-result-item" data-id="${a.appid}">
        ${a.icon ? `<img class="search-result-ach-icon" src="${esc(a.icon)}" alt="" loading="lazy" onerror="this.style.visibility='hidden'">` : `<div class="search-result-ach-icon"></div>`}
        <div class="search-result-info">
          <div class="search-result-name">${esc(a.name)}</div>
          <div class="search-result-sub">${esc(a.gameName)}</div>
        </div>
        ${a.achieved ? `<div class="ach-check" style="flex-shrink:0">${SVG_CHK}</div>` : ""}
      </div>`).join("");
  }

  el.innerHTML = html;
  el.querySelectorAll(".search-result-item").forEach(item => {
    item.addEventListener("click", () => {
      S.searchOpen = false;
      document.getElementById("search-overlay")?.remove();
      goAchievements(item.dataset.id);
    });
  });
}

// ── Nav ───────────────────────────────────────────────────────────────────────

function renderNav() {
  if (!S.user) return "";
  const onFriends = ["friends","comparison","ach-compare","friend-profile"].includes(S.view);
  const onGames   = ["games","achievements"].includes(S.view);
  const onDash    = S.view === "dashboard";
  return `
    <nav class="nav">
      <span class="nav-brand" id="nav-brand">Trophy<em>.</em></span>
      <div class="nav-right">
        <button class="nav-link ${onDash   ?"on":""}" id="nav-inicio">Início</button>
        <button class="nav-link ${onGames  ?"on":""}" id="nav-games">Jogos</button>
        <button class="nav-link ${onFriends?"on":""}" id="nav-friends">Amigos</button>
        ${S.user.avatar?`<img class="nav-avatar" src="${esc(S.user.avatar)}" alt="">`:""}<span class="nav-name">${esc(S.user.displayName)}</span>
        <button id="nav-search-btn" class="btn btn-ghost" title="Pesquisa global (⌕)">⌕</button>
        <button id="theme-btn" class="btn btn-ghost" title="Alternar tema">${S.theme==="dark"?SVG_SUN:SVG_MOON}</button>
        <a href="/auth/logout" class="btn btn-ghost nav-logout">Sair</a>
      </div>
    </nav>
    <nav class="bottom-nav">
      <button class="bottom-nav-btn ${onDash?"on":""}" id="bnav-inicio">
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/></svg>
        <span>Início</span>
      </button>
      <button class="bottom-nav-btn ${onGames?"on":""}" id="bnav-games">
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="3" width="20" height="14" rx="2"/><polyline points="8 21 12 17 16 21"/></svg>
        <span>Jogos</span>
      </button>
      <button class="bottom-nav-btn ${onFriends?"on":""}" id="bnav-friends">
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>
        <span>Amigos</span>
      </button>
      <button class="bottom-nav-btn" id="bnav-search">
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
        <span>Busca</span>
      </button>
    </nav>`;
}

function bindNav() {
  document.getElementById("nav-brand")  ?.addEventListener("click", goDashboard);
  document.getElementById("nav-inicio") ?.addEventListener("click", goDashboard);
  document.getElementById("nav-games")  ?.addEventListener("click", goGames);
  document.getElementById("nav-friends")?.addEventListener("click", goFriends);
  document.getElementById("nav-search-btn")?.addEventListener("click", toggleGlobalSearch);
  document.getElementById("bnav-inicio")?.addEventListener("click", goDashboard);
  document.getElementById("bnav-games") ?.addEventListener("click", goGames);
  document.getElementById("bnav-friends")?.addEventListener("click", goFriends);
  document.getElementById("bnav-search")?.addEventListener("click", toggleGlobalSearch);
  const themeBtn = document.getElementById("theme-btn");
  if (themeBtn) themeBtn.addEventListener("click", () => {
    applyTheme(S.theme === "dark" ? "light" : "dark");
    themeBtn.innerHTML = S.theme === "dark" ? SVG_SUN : SVG_MOON;
  });
}
