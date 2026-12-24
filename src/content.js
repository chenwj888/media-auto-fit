/* 媒体自适应缩放 —— 页面内脚本  v1.12.0
 * 1) 把页面中的 <img> / <video> 限制在窗口大小内（等比），不改字号、不改文字排版。
 * 2) 命中「页面规则」的页面：加载后自动滚到底部（后台标签页同样执行）。
 * 3) 右下角彩色按钮：四向滚到边界、⇊ 一键到底、+ / − 直接调媒体尺寸。
 * 4) 每个按钮都能单独隐藏，大小可调；Alt 拖动后自动对齐网格并记住位置。
 * v1.11.0：新增站点排除名单（只停箭头，不影响自动滚到底）；整组按钮向左、向上各移约 1cm。
 * v1.12.0：按钮组新增 × 关闭按钮，点击后把当前站点加入排除名单，整组按钮在此网站持久隐藏。
 */
(() => {
  'use strict';

  if (window.__MAF_LOADED__) return;
  window.__MAF_LOADED__ = true;

  const DEFAULTS = {
    enabled: true,      // 总开关
    scale: 0.95,        // 媒体最大尺寸占窗口的比例（0.5 ~ 1）
    background: false,  // 是否同时处理 CSS 背景图
    dblclick: true      // 双击放大预览
  };

  const AS_DEFAULTS = {
    asEnabled: true,    // 自动滚动功能总开关
    asRules: []         // [{ p: "example.com/*", on: true }]
  };

  const EDGE_DEFAULTS = {
    edgeEnabled: true,  // 边缘箭头按钮开关
    edgeOnAll: true,    // 默认所有网页都显示（自动滚动仍只对规则页生效）
    exRules: [],        // 站点排除名单：命中后本页不显示按钮组（不影响自动滚到底）
    edgeOpacity: 0.7,   // 箭头透明度
    edgeSize: 42,       // 按钮直径（px），28~64
    edgeSnap: true,     // Alt 拖动松手后自动吸附到网格
    edgePos: {},        // 拖动过的按钮位置（未拖动的不写，走默认布局）
    edgePreset: null,   // 「保存当前设置为默认」存下的自定义默认值
    edgeColors: {       // 每个按钮各自颜色
      up: '#2f6bff',
      down: '#f59e0b',
      left: '#a855f7',
      right: '#10b981',
      jump: '#f43f5e',   // 一键直达最底部
      zoomIn: '#06b6d4', // 放大媒体
      zoomOut: '#64748b', // 缩小媒体
      close: '#94a3b8'    // × 关闭：隐藏此网站全部按钮
    },
    edgeShow: {         // 每个按钮是否显示，设置页可单独关掉
      up: true,
      down: true,
      left: true,
      right: true,
      jump: true,
      zoomIn: true,
      zoomOut: true
    }
  };

  const EDGE_GAP = 10;   // 按钮之间固定留 10px 空隙
  const EDGE_MARGIN = 54; // 离屏幕右 / 下边缘的距离（16px 基础 + 约 1cm ≈ 38px，整体向左、向上收）

  /* 默认布局由按钮直径算出来：右下角 3×3 网格
   *   ·    ·    ↑      右上 = 回顶部
   *   ←    →    ↓      中排 = 到最左 / 到最右 / 到最底
   *   −    ＋   ⇊      下排 = 缩小 / 放大 / 立即到底
   * 记法：col 1=最左，col 3=最右；row 1=最下，row 3=最上
   */
  function sizeDefaults(size) {
    const s = Math.min(64, Math.max(28, Number(size) || 42));
    const u = s + EDGE_GAP;                  // 一格 = 直径 + 间隙
    const cell = (col, row) => ({
      right: EDGE_MARGIN + (3 - col) * u,
      bottom: EDGE_MARGIN + (row - 1) * u
    });
    return {
      up: cell(3, 3),        // 右上
      left: cell(1, 2),      // 中左
      right: cell(2, 2),     // 中中
      down: cell(3, 2),      // 中右
      zoomOut: cell(1, 1),   // 左下
      zoomIn: cell(2, 1),    // 中下
      jump: cell(3, 1),      // 右下
      close: cell(1, 3)      // 左上：× 关闭
    };
  }

  const root = document.documentElement;
  let settings = Object.assign({}, DEFAULTS);

  /* ---------------- 应用设置 ---------------- */

  function applySettings() {
    const pct = Math.min(1, Math.max(0.5, Number(settings.scale) || DEFAULTS.scale));
    root.style.setProperty('--maf-max-w', (pct * 100).toFixed(1) + 'vw');
    root.style.setProperty('--maf-max-h', (pct * 100).toFixed(1) + 'vh');
    root.classList.toggle('maf-on', settings.enabled !== false);
    root.classList.toggle('maf-bg', settings.enabled !== false && !!settings.background);
  }

  /* ---------------- CSS 背景图标记 ---------------- */

  const BG_SELECTOR = 'div,section,article,header,footer,main,aside,nav,a,span,li,figure,p,td,th,h1,h2,h3';
  let bgTimer = null;

  function idle(fn) {
    if ('requestIdleCallback' in window) requestIdleCallback(fn, { timeout: 1200 });
    else setTimeout(fn, 200);
  }

  function tagBackgrounds() {
    if (!settings.enabled || !settings.background || !document.body) return;
    const nodes = document.body.querySelectorAll(BG_SELECTOR);
    let checked = 0;
    for (const el of nodes) {
      if (checked++ > 4000) break;
      if (el.hasAttribute('data-maf-bg')) continue;
      let bg;
      try { bg = getComputedStyle(el).backgroundImage; } catch (e) { continue; }
      if (bg && bg !== 'none' && bg.indexOf('url(') !== -1) {
        el.setAttribute('data-maf-bg', '');
      }
    }
  }

  function scheduleBackgroundScan(delay) {
    if (!settings.enabled || !settings.background) return;
    clearTimeout(bgTimer);
    bgTimer = setTimeout(() => idle(tagBackgrounds), delay || 800);
  }

  /* ---------------- 双击放大预览 ---------------- */

  let viewer = null;
  let viewerTarget = null;

  function closeViewer() {
    if (!viewer) return;
    document.removeEventListener('keydown', onViewerKey, true);
    viewer.remove();
    viewer = null;
    if (viewerTarget && viewerTarget.tagName === 'VIDEO') {
      try { viewerTarget.play().catch(() => {}); } catch (e) { /* ignore */ }
    }
    viewerTarget = null;
  }

  function onViewerKey(e) {
    if (e.key === 'Escape' || e.key === 'Esc') {
      e.preventDefault();
      e.stopPropagation();
      closeViewer();
    }
  }

  function openViewer(el) {
    closeViewer();

    const isVideo = el.tagName === 'VIDEO';
    const src = el.currentSrc || el.src;
    if (!src) return;

    const overlay = document.createElement('div');
    overlay.className = 'maf-viewer';
    overlay.setAttribute('data-maf-viewer', '');

    let media;
    if (isVideo) {
      media = document.createElement('video');
      media.controls = true;
      media.autoplay = true;
      media.playsInline = true;
      try { media.currentTime = el.currentTime || 0; } catch (e) { /* ignore */ }
      try { el.pause(); } catch (e) { /* ignore */ }
    } else {
      media = document.createElement('img');
      media.alt = el.alt || '';
    }
    media.className = 'maf-viewer-media';
    media.src = src;

    const hint = document.createElement('div');
    hint.className = 'maf-viewer-hint';
    hint.textContent = '单击空白处或按 Esc 关闭';

    overlay.appendChild(media);
    overlay.appendChild(hint);
    overlay.addEventListener('click', (e) => {
      if (e.target === overlay || e.target === hint) closeViewer();
    });
    overlay.addEventListener('dblclick', (e) => e.stopPropagation(), true);

    document.body.appendChild(overlay);
    viewer = overlay;
    viewerTarget = el;
    document.addEventListener('keydown', onViewerKey, true);
  }

  function isRealMedia(el) {
    if (!(el instanceof HTMLImageElement) && !(el instanceof HTMLVideoElement)) return false;
    if (el.closest('[data-maf-viewer]')) return false;
    if (el instanceof HTMLImageElement) {
      const w = el.naturalWidth || el.width || 0;
      const h = el.naturalHeight || el.height || 0;
      if (w && h && w < 160 && h < 160) return false;
      if (el.hasAttribute('data-maf-ignore')) return false;
    }
    return true;
  }

  document.addEventListener('dblclick', (e) => {
    if (!settings.dblclick) return;
    const el = e.target;
    if (!isRealMedia(el)) return;
    e.preventDefault();
    e.stopPropagation();
    openViewer(el);
  }, true);

  /* ================= 滚动目标识别 ================= */
  /* 后台系统（Vue/React SPA）常把内容放在固定高度、overflow:auto 的 div 里，
     整页 window 根本滚不动；也有站点用 overflow:hidden + JS 接管滚动，
     或者嵌套好几层滚动容器。所以不再只猜“一个”元素，而是：
       1) 从视口几个采样点向上找所有可滚容器（内层优先）
       2) 再补上全页扫描出来最大的那个容器
       3) 最后补上 window（整页滚动）
     点击时对这批目标同时发力，谁真能滚谁就动，不会再“按了没反应”。 */

  const SCROLL_SELECTOR = 'div,main,section,article,aside,nav,ul,ol,dl,table,form,[role="main"],[role="grid"],[role="list"]';
  const scrollCache = {
    y: { el: null, at: 0, hit: false, hidden: false },
    x: { el: null, at: 0, hit: false, hidden: false }
  };

  function scrollRange(el, axis) {
    if (!el || el === window || el.nodeType === 9 ||
        el === document.documentElement || el === document.body) {
      const de = document.documentElement;
      const b = document.body;
      const total = axis === 'y'
        ? Math.max(de ? de.scrollHeight : 0, b ? b.scrollHeight : 0)
        : Math.max(de ? de.scrollWidth : 0, b ? b.scrollWidth : 0);
      const view = axis === 'y' ? window.innerHeight : window.innerWidth;
      return {
        pos: axis === 'y' ? window.scrollY : window.scrollX,
        max: Math.max(0, total - view),
        view
      };
    }
    return {
      pos: axis === 'y' ? el.scrollTop : el.scrollLeft,
      max: Math.max(0, axis === 'y' ? el.scrollHeight - el.clientHeight : el.scrollWidth - el.clientWidth),
      view: axis === 'y' ? el.clientHeight : el.clientWidth
    };
  }

  function overflowOk(el, axis, allowHidden) {
    let s;
    try { s = getComputedStyle(el); } catch (e) { return false; }
    const ov = axis === 'y' ? s.overflowY : s.overflowX;
    return allowHidden ? /auto|scroll|overlay|hidden/.test(ov) : /auto|scroll|overlay/.test(ov);
  }

  /* 真的能滚：overflow 允许 + 有可滚距离 + 面积够大 + 在视口里 */
  function scrollable(el, axis, allowHidden) {
    if (!el || el.nodeType !== 1) return false;
    if (el.closest && el.closest('[data-maf-edge],[data-maf-viewer],[data-maf-toast]')) return false;
    if (!overflowOk(el, axis, allowHidden)) return false;

    const r = scrollRange(el, axis);
    if (r.max <= 8 || r.view < 60) return false;

    const box = el.getBoundingClientRect();
    if (box.bottom <= 0 || box.top >= window.innerHeight) return false;
    if (axis === 'x' && (box.right <= 0 || box.left >= window.innerWidth)) return false;
    return true;
  }

  /* 全页扫描：按面积 × 可滚距离挑最像“主内容区”的容器 */
  function findScroller(axis, allowHidden) {
    const cache = scrollCache[axis];
    const wantHidden = !!allowHidden;
    if (cache.hit && cache.el && !cache.el.isConnected) { cache.hit = false; cache.el = null; }
    if (cache.hit && cache.hidden === wantHidden && Date.now() - cache.at < 1200) return cache.el;

    let found = null;
    let best = 0;
    let i = 0;
    const nodes = document.querySelectorAll(SCROLL_SELECTOR);

    for (const el of nodes) {
      if (i++ > 6000) break;
      if (!scrollable(el, axis, wantHidden)) continue;
      const box = el.getBoundingClientRect();
      const score = box.width * box.height * Math.min(scrollRange(el, axis).max, 4000);
      if (score > best) { best = score; found = el; }
    }

    cache.el = found;
    cache.at = Date.now();
    cache.hit = true;
    cache.hidden = wantHidden;
    return found;
  }

  function resetScrollerCache() {
    scrollCache.y.hit = false;
    scrollCache.x.hit = false;
  }

  /* 汇总这一页所有“可能是滚动主体”的目标 */
  function collectTargets(axis) {
    const auto = [];
    const hidden = [];

    const addTo = (arr, el) => {
      if (el === document.documentElement || el === document.body) el = window;
      if (arr.indexOf(el) === -1) arr.push(el);
    };

    const consider = (el) => {
      if (scrollable(el, axis, false)) addTo(auto, el);
      else if (scrollable(el, axis, true)) addTo(hidden, el);
    };

    const w = window.innerWidth;
    const h = window.innerHeight;
    const pts = [
      [w * 0.5, h * 0.5], [w * 0.5, h * 0.35], [w * 0.5, h * 0.65],
      [w * 0.3, h * 0.5], [w * 0.7, h * 0.5], [w * 0.5, h * 0.15]
    ];

    for (const p of pts) {
      let el = null;
      try { el = document.elementFromPoint(p[0], p[1]); } catch (e) { el = null; }
      let depth = 0;
      while (el && depth++ < 80) {
        consider(el);
        el = el.parentElement;
      }
    }

    const scanned = findScroller(axis, false);
    if (scanned) consider(scanned);
    if (!hidden.length) {
      const scannedHidden = findScroller(axis, true);
      if (scannedHidden) consider(scannedHidden);
    }

    if (windowScrollable(axis)) addTo(auto, window);

    return { auto, hidden };
  }

  /* 整页能不能滚：html 的 overflow 被设成 hidden 时，window 其实滚不动，
     这时不能把 window 当成目标，否则点了没反应还挡掉了内部容器 */
  function windowScrollable(axis) {
    const de = document.documentElement;
    if (!de) return false;
    let s;
    try { s = getComputedStyle(de); } catch (e) { return false; }
    const ov = axis === 'y' ? s.overflowY : s.overflowX;
    if (/hidden|clip/.test(ov)) return false;
    return scrollRange(window, axis).max > 8;
  }

  function setScrollPos(el, axis, v) {
    if (!el || el === window || el.nodeType === 9) {
      if (axis === 'y') window.scrollTo({ top: v, left: window.scrollX, behavior: 'auto' });
      else window.scrollTo({ top: window.scrollY, left: v, behavior: 'auto' });
      return;
    }
    if (axis === 'y') el.scrollTop = v;
    else el.scrollLeft = v;
  }

  /* 自己算动画：目标滚不动时能立刻知道，也不会被站点的 scroll-behavior 打断 */
  const animRecs = new WeakMap();

  function animateScroll(el, axis, target) {
    const r = scrollRange(el, axis);
    const to = Math.max(0, Math.min(Math.round(target), r.max));
    const from = r.pos;
    if (Math.abs(to - from) < 2) return;

    let rec = animRecs.get(el);
    if (rec && rec[axis]) cancelAnimationFrame(rec[axis]);
    if (!rec) { rec = { y: 0, x: 0 }; animRecs.set(el, rec); }

    const dist = Math.abs(to - from);
    const dur = Math.min(1100, Math.max(240, 240 + Math.sqrt(dist) * 9));
    const t0 = performance.now();

    const tick = (now) => {
      const p = Math.min(1, (now - t0) / dur);
      const e = p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2;   // easeInOutQuad
      setScrollPos(el, axis, from + (to - from) * e);
      if (p < 1) rec[axis] = requestAnimationFrame(tick);
      else { rec[axis] = 0; setScrollPos(el, axis, to); }
    };
    rec[axis] = requestAnimationFrame(tick);
  }

  /* 一键直达底部（不带动画，并连跳几次把懒加载的内容也带到底） */
  function jumpToBottom() {
    resetScrollerCache();
    const t = collectTargets('y');
    const list = t.auto.length ? t.auto : t.hidden;
    if (!list.length) { toast('这一页没有可滚动的区域'); return; }

    const go = () => list.forEach((el) => setScrollPos(el, 'y', scrollRange(el, 'y').max));
    go();
    [300, 800, 1600].forEach((d) => setTimeout(go, d));
  }

  let toastEl = null;
  let toastTimer = null;

  function toast(text) {
    if (!document.body) return;
    if (!toastEl || !toastEl.isConnected) {
      toastEl = document.createElement('div');
      toastEl.className = 'maf-toast';
      toastEl.setAttribute('data-maf-toast', '');
      document.body.appendChild(toastEl);
    }
    toastEl.textContent = text;
    toastEl.classList.add('maf-show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { if (toastEl) toastEl.classList.remove('maf-show'); }, 1800);
  }

  /* ================= 自动滚动到底部 ================= */

  const AS = {
    stepDelay: 320,        // 前台每步间隔
    stepRatio: 0.9,        // 前台每步前进的视口比例
    totalBudget: 180000,   // 前台单次任务最长耗时
    quietMs: 12000,        // 触底后连续无新增内容多久算“真的到底了”
    pollMs: 1200,          // 前台触底后检查内容是否继续加载的间隔
    hiddenPoll: 1000,      // 后台每一步的间隔（会被浏览器压到 ≥1000ms）
    hiddenQuiet: 6000,     // 后台连续 6 秒没有新内容就收工
    hiddenBudget: 150000   // 后台单次任务最长耗时
  };

  let asTimer = null;
  let asAborted = false;
  let asRunning = false;
  let asCleanup = null;

  function stopAutoScroll() {
    asAborted = true;
    asRunning = false;
    if (asTimer) { clearTimeout(asTimer); asTimer = null; }
    if (asCleanup) { asCleanup(); asCleanup = null; }
  }

  /* 用户一动（滚轮、触摸、方向键）就立刻让位，避免和用户抢滚动条 */
  function watchUserInput() {
    const keys = ['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End', ' ', 'Spacebar'];
    const onKey = (e) => {
      if (keys.indexOf(e.key) !== -1) stopAutoScroll();
    };
    const onTouch = () => stopAutoScroll();
    const onWheel = () => stopAutoScroll();

    window.addEventListener('keydown', onKey, true);
    window.addEventListener('wheel', onWheel, { capture: true, passive: true });
    window.addEventListener('touchmove', onTouch, { capture: true, passive: true });

    const prevCleanup = asCleanup;
    asCleanup = () => {
      if (prevCleanup) prevCleanup();
      window.removeEventListener('keydown', onKey, true);
      window.removeEventListener('wheel', onWheel, { capture: true });
      window.removeEventListener('touchmove', onTouch, { capture: true });
    };
  }

  /* 自动滚动的主目标：可滚距离最长的那个容器 */
  function primaryScrollTarget() {
    resetScrollerCache();
    const t = collectTargets('y');
    const list = t.auto.length ? t.auto : t.hidden;
    if (!list.length) return windowScrollable('y') ? window : null;

    let best = list[0];
    let bestMax = -1;
    list.forEach((el) => {
      const m = scrollRange(el, 'y').max;
      if (m > bestMax) { bestMax = m; best = el; }
    });
    return best;
  }

  function startAutoScroll() {
    if (window.top !== window.self) return;   // 只在顶层窗口滚动
    stopAutoScroll();

    asAborted = false;
    asRunning = true;
    const startedAt = Date.now();
    let target = primaryScrollTarget();
    if (!target) return;                   // 这一页真的没有可滚区域

    let steps = 0;
    let lastMax = -1;          // 记录“内容长到多高”，用来判断还在不在加载
    let quiet = 0;             // 触底后累计的静默时长
    let hiddenMode = document.visibilityState === 'hidden';

    // 用户切回前台/又切后台时，立刻换成对应的节奏，不用重启任务
    const onVis = () => {
      hiddenMode = document.visibilityState === 'hidden';
      quiet = 0;
      lastMax = -1;
      if (!asTimer && asRunning) arm(0);
    };
    document.addEventListener('visibilitychange', onVis);
    window.addEventListener('focus', onVis);

    function arm(delay) {
      if (asAborted) return;
      asTimer = setTimeout(tick, delay);
    }

    function finish() {
      if (asRunning && target) setScrollPos(target, 'y', scrollRange(target, 'y').max);
      stopAutoScroll();
    }

    function tick() {
      if (asAborted) return;
      asTimer = null;

      const budget = hiddenMode ? AS.hiddenBudget : AS.totalBudget;
      if (Date.now() - startedAt > budget) { finish(); return; }

      let s = scrollRange(target, 'y');
      if (s.max <= 8) {                    // 目标失效（被替换 / 关闭），重选一次
        const next = primaryScrollTarget();
        if (!next) { finish(); return; }
        target = next;
        s = scrollRange(target, 'y');
        if (s.max <= 8) { finish(); return; }
      }

      /* 后台标签页：定时器被浏览器限到 1 秒、5 分钟后甚至 1 分钟一次，
         所以这里不做“一小步一小步”，每一步都直接跳到当前最底部，
         用最少的定时器触发把懒加载内容推出来。 */
      if (hiddenMode) {
        setScrollPos(target, 'y', s.max);
        if (s.max > lastMax + 4) {
          lastMax = s.max;
          quiet = 0;
        } else {
          quiet += AS.hiddenPoll;
          if (quiet >= AS.hiddenQuiet) { finish(); return; }
        }
        arm(AS.hiddenPoll);
        return;
      }

      /* 前台：先分步推进，好让懒加载一点点触发出来 */
      if (steps <= 3000 && s.pos < s.max - 2) {
        setScrollPos(target, 'y', Math.min(s.pos + s.view * AS.stepRatio, s.max));
        steps++;
        arm(AS.stepDelay);
        return;
      }

      /* 已经到底：盯着内容有没有继续长出来 */
      if (s.max > lastMax + 4) {
        lastMax = s.max;
        quiet = 0;
        setScrollPos(target, 'y', s.max);
      } else {
        quiet += AS.pollMs;
        if (quiet >= AS.quietMs) { finish(); return; }
      }
      arm(AS.pollMs);
    }

    watchUserInput();
    const prevCleanup = asCleanup;
    asCleanup = () => {
      if (prevCleanup) prevCleanup();
      document.removeEventListener('visibilitychange', onVis);
      window.removeEventListener('focus', onVis);
    };

    tick();
  }

  /* ================= 四边箭头：点击滚到对应边界 ================= */

  const EDGE_DIRS = [
    ['up', '回到顶部'],
    ['right', '到最右侧'],
    ['down', '到底部'],
    ['left', '到最左侧'],
    ['jump', '立即到底部'],
    ['zoomIn', '放大媒体'],
    ['zoomOut', '缩小媒体'],
    ['close', '隐藏此网站全部按钮']
  ];

  /* zoomIn → zoom-in：CSS 类名与变量名统一用连字符形式 */
  const dirClass = (dir) => String(dir).replace(/[A-Z]/g, (c) => '-' + c.toLowerCase());
  const dirVar = (dir, tail) => '--maf-edge-' + dirClass(dir) + (tail || '');

  let edgeEl = null;
  let edgeCfg = {
    edgeOpacity: EDGE_DEFAULTS.edgeOpacity,
    edgeSize: EDGE_DEFAULTS.edgeSize,
    edgeSnap: EDGE_DEFAULTS.edgeSnap,
    edgeColors: Object.assign({}, EDGE_DEFAULTS.edgeColors),
    edgePos: {},                         // 只在用户 Alt 拖动后才有值
    edgePreset: null,                    // 用户“保存为默认”的自定义布局
    edgeShow: Object.assign({}, EDGE_DEFAULTS.edgeShow)
  };

  const clampSize = (v) => Math.min(64, Math.max(28, Number(v) || EDGE_DEFAULTS.edgeSize));

  /* 某个方向的基准位置：用户拖动过就用拖动的，否则用「自定义默认」或内置网格 */
  function basePositions() {
    const size = clampSize(edgeCfg.edgeSize);
    const out = sizeDefaults(size);
    const preset = edgeCfg.edgePreset;
    if (preset && preset.pos && clampSize(preset.size) === size) {
      EDGE_DIRS.forEach((item) => {
        const p = preset.pos[item[0]];
        if (p && isFinite(p.right) && isFinite(p.bottom)) out[item[0]] = { right: p.right, bottom: p.bottom };
      });
    }
    return out;
  }

  /* 把落点吸附到「54px 边距 + 直径 + 10px 间隙」这套网格上，保证和其他按钮对齐 */
  function snapToGrid(right, bottom, size) {
    const s = clampSize(size);
    const u = s + EDGE_GAP;
    const maxRight = Math.max(EDGE_MARGIN, window.innerWidth - s - 8);
    const maxBottom = Math.max(EDGE_MARGIN, window.innerHeight - s - 8);
    const col = Math.round((Math.min(right, maxRight) - EDGE_MARGIN) / u);
    const row = Math.round((Math.min(bottom, maxBottom) - EDGE_MARGIN) / u);
    return {
      right: Math.round(Math.min(EDGE_MARGIN + Math.max(0, col) * u, maxRight)),
      bottom: Math.round(Math.min(EDGE_MARGIN + Math.max(0, row) * u, maxBottom))
    };
  }

  /* 这个按钮该不该显示（没存过的方向默认显示；× 关闭按钮始终保留） */
  function isShown(dir) {
    if (dir === 'close') return true;
    const m = edgeCfg.edgeShow || {};
    return m[dir] !== false;
  }

  /* 把颜色和透明度写到根元素的 CSS 变量上，改设置立即生效 */
  function applyEdgeStyle(st) {
    if (st) {
      if (st.edgeOpacity !== undefined) edgeCfg.edgeOpacity = st.edgeOpacity;
      if (st.edgeSize !== undefined) edgeCfg.edgeSize = st.edgeSize;
      if (st.edgeSnap !== undefined) edgeCfg.edgeSnap = st.edgeSnap !== false;
      if (st.edgeColors) edgeCfg.edgeColors = Object.assign({}, edgeCfg.edgeColors, st.edgeColors);
      if (st.edgePos) edgeCfg.edgePos = Object.assign({}, edgeCfg.edgePos, st.edgePos);
      if (st.edgePreset !== undefined) edgeCfg.edgePreset = st.edgePreset;
      if (st.edgeShow) edgeCfg.edgeShow = Object.assign({}, edgeCfg.edgeShow, st.edgeShow);
    }
    const c = edgeCfg.edgeColors || EDGE_DEFAULTS.edgeColors;
    const d = EDGE_DEFAULTS.edgeColors;
    const op = Math.min(1, Math.max(0.1, Number(edgeCfg.edgeOpacity) || EDGE_DEFAULTS.edgeOpacity));
    const size = clampSize(edgeCfg.edgeSize);

    EDGE_DIRS.forEach((item) => {
      const dir = item[0];
      root.style.setProperty(dirVar(dir), c[dir] || d[dir]);
    });
    root.style.setProperty('--maf-edge-op', String(op));
    root.style.setProperty('--maf-edge-size', size + 'px');
  }

  /* 位置用 CSS 变量下发到按钮上：--maf-edge-<方向>-x / -y */
  function applyEdgePositions(wrap) {
    const target = wrap || edgeEl;
    if (!target) return;

    // 清掉拖动时写在按钮上的临时变量，统一由容器变量控制
    target.querySelectorAll('.maf-edge-btn').forEach((b) => {
      EDGE_DIRS.forEach((item) => {
        const d = item[0];
        b.style.removeProperty(dirVar(d, '-x'));
        b.style.removeProperty(dirVar(d, '-y'));
      });
    });

    const base = basePositions();
    const saved = edgeCfg.edgePos || {};
    EDGE_DIRS.forEach((item) => {
      const dir = item[0];
      const p = saved[dir] || base[dir];        // 拖过的用记下来的，没拖过的用默认 / 自定义默认
      const x = Number(p && p.right);
      const y = Number(p && p.bottom);
      target.style.setProperty(dirVar(dir, '-x'), (isFinite(x) ? x : EDGE_MARGIN) + 'px');
      target.style.setProperty(dirVar(dir, '-y'), (isFinite(y) ? y : EDGE_MARGIN) + 'px');
    });
  }

  function saveEdgePos() {
    try { chrome.storage.sync.set({ edgePos: edgeCfg.edgePos }); } catch (e) { /* ignore */ }
  }

  /* 按住 Alt 拖动单个箭头：跟手移动 → 松手吸附网格 → 立刻落盘 */
  function enableEdgeDrag(btn, dir) {
    btn.addEventListener('pointerdown', (e) => {
      if (!e.altKey || e.button !== 0) return;
      e.preventDefault();
      e.stopPropagation();

      const rect = btn.getBoundingClientRect();
      const startX = e.clientX;
      const startY = e.clientY;
      const baseRight = Math.max(0, window.innerWidth - rect.right);
      const baseBottom = Math.max(0, window.innerHeight - rect.bottom);
      const size = clampSize(edgeCfg.edgeSize);
      const limitX = Math.max(4, window.innerWidth - size - 4);
      const limitY = Math.max(4, window.innerHeight - size - 4);
      let moved = false;
      let pos = null;

      try { btn.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
      btn.classList.add('maf-dragging');

      const onMove = (ev) => {
        const dx = ev.clientX - startX;
        const dy = ev.clientY - startY;
        if (!moved && (Math.abs(dx) > 3 || Math.abs(dy) > 3)) moved = true;
        if (!moved) return;

        const nr = Math.min(Math.max(4, baseRight - dx), limitX);
        const nb = Math.min(Math.max(4, baseBottom - dy), limitY);

        // 拖动过程中就给到“即将落位”的预览：开了吸附就显示吸附后的位置
        const shown = edgeCfg.edgeSnap ? snapToGrid(nr, nb, size) : { right: nr, bottom: nb };
        btn.style.setProperty(dirVar(dir, '-x'), shown.right + 'px');
        btn.style.setProperty(dirVar(dir, '-y'), shown.bottom + 'px');
        pos = { right: Math.round(nr), bottom: Math.round(nb) };
      };

      const finish = (commit) => {
        // 事件在 window 上监听，pointerup 落在页面任何位置都能收到，避免“拖完没保存”
        window.removeEventListener('pointermove', onMove, true);
        window.removeEventListener('pointerup', onUp, true);
        window.removeEventListener('pointercancel', onUp, true);
        window.removeEventListener('blur', onCancel, true);
        btn.classList.remove('maf-dragging');
        try { btn.releasePointerCapture(e.pointerId); } catch (err) { /* ignore */ }

        if (commit && moved && pos) {
          const final = edgeCfg.edgeSnap ? snapToGrid(pos.right, pos.bottom, size) : pos;
          edgeCfg.edgePos = Object.assign({}, edgeCfg.edgePos, { [dir]: final });
          saveEdgePos();                       // 立即写入 storage，刷新后依然是这个位置
          btn.__mafPos = final;
          btn.dataset.dragged = '1';
          setTimeout(() => { delete btn.dataset.dragged; }, 120);
          if (edgeCfg.edgeSnap) toast('已对齐网格 · ' + final.right + ' / ' + final.bottom);
        }
        pos = null;
        if (edgeEl) applyEdgePositions(edgeEl);
      };

      const onUp = () => finish(true);
      const onCancel = () => finish(false);

      window.addEventListener('pointermove', onMove, true);
      window.addEventListener('pointerup', onUp, true);
      window.addEventListener('pointercancel', onUp, true);
      window.addEventListener('blur', onCancel, true);
    }, true);
  }

  /* 按住 Alt 时把光标切成抓取态，给个“可以拖”的暗示 */
  function watchAltKey() {
    if (window.__mafAltBound) return;
    window.__mafAltBound = true;
    const setAlt = (on) => {
      const el = document.querySelector('.maf-edge');
      if (el) el.classList.toggle('maf-alt', on);
    };
    window.addEventListener('keydown', (e) => { if (e.key === 'Alt') setAlt(true); }, true);
    window.addEventListener('keyup', (e) => { if (e.key === 'Alt') setAlt(false); }, true);
    window.addEventListener('blur', () => setAlt(false), true);
  }

  function scrollToBoundary(dir) {
    resetScrollerCache();                 // 每次点击都重新确认这一页谁在滚
    const axis = (dir === 'up' || dir === 'down') ? 'y' : 'x';
    const toMax = (dir === 'down' || dir === 'right');

    const t = collectTargets(axis);
    let list = t.auto;
    if (!list.length) list = t.hidden;    // 有些站点用 overflow:hidden + JS 滚动，兜底也认
    if (!list.length) { toast('这一页没有可滚动的区域'); return; }

    list.forEach((el) => {
      const r = scrollRange(el, axis);
      animateScroll(el, axis, toMax ? r.max : 0);
    });
  }

  /* 放大 / 缩小：直接调媒体的最大尺寸百分比（50%~100%），不改网页字号 */
  function stepMediaScale(step) {
    const cur = Math.min(1, Math.max(0.5, Number(settings.scale) || DEFAULTS.scale));
    const next = Math.min(1, Math.max(0.5, Math.round((cur + step) * 100) / 100));
    if (next === cur) {
      toast(step > 0 ? '已经是最大 100%' : '已经是最小 50%');
      return;
    }
    settings.scale = next;
    applySettings();
    try { chrome.storage.sync.set({ scale: next }); } catch (e) { /* ignore */ }
    toast('媒体尺寸 ' + Math.round(next * 100) + '%');
  }

  /* 把当前网址转成站点通配规则（与弹窗「加入当前网站」同一套口径） */
  function sitePatternOf(url) {
    try {
      const u = new URL(url);
      if (!/^https?:$/.test(u.protocol)) return null;
      const host = u.hostname.replace(/^www\./, '');
      return host ? `*${host}/*` : null;
    } catch (e) { return null; }
  }

  /* × 关闭：把当前站点加入排除名单，整组按钮在此网站持久隐藏（自动滚到底不受影响） */
  function excludeCurrentSite() {
    const pattern = sitePatternOf(location.href);
    if (!pattern) { toast('当前页面无法排除（仅支持 http/https 网站）'); return; }
    try {
      chrome.storage.sync.get({ exRules: [] }, (st) => {
        const rules = Array.isArray(st.exRules) ? st.exRules.slice() : [];
        if (!rules.some((r) => r && r.p === pattern)) rules.push({ p: pattern, on: true });
        chrome.storage.sync.set({ exRules: rules }, () => {
          unmountEdgeNav();
          toast('已在此网站隐藏全部按钮，可在设置页「排除名单」中恢复');
        });
      });
    } catch (e) { /* ignore */ }
  }

  function mountEdgeNav() {
    if (window.top !== window.self) return;   // 只在顶层窗口显示
    if (edgeEl && edgeEl.isConnected) return;

    applyEdgeStyle();

    const wrap = document.createElement('div');
    wrap.className = 'maf-edge';
    wrap.setAttribute('data-maf-edge', '');

    // 指向右侧的折线，靠 CSS 旋转成四个方向；中间那颗「⇊」单独一个图标
    const chevron = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 4.5l7.5 7.5L9 19.5"/></svg>';
    const dblDown = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 5.5l7 6 7-6"/><path d="M5 12.5l7 6 7-6"/></svg>';
    const plusIco = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14"/><path d="M5 12h14"/></svg>';
    const minusIco = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14"/></svg>';
    const closeIco = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12"/><path d="M18 6L6 18"/></svg>';

    EDGE_DIRS.forEach((item) => {
      const dir = item[0];
      const label = item[1];
      if (!isShown(dir)) return;          // 设置页关掉的按钮不挂载

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'maf-edge-btn maf-edge-btn--' + dirClass(dir);
      btn.title = label;
      btn.setAttribute('aria-label', label);
      if (dir === 'jump') btn.innerHTML = dblDown;
      else if (dir === 'zoomIn') btn.innerHTML = plusIco;
      else if (dir === 'zoomOut') btn.innerHTML = minusIco;
      else if (dir === 'close') btn.innerHTML = closeIco;
      else btn.innerHTML = chevron;

      btn.title = (dir === 'jump' ? label + '（不用等动画）' : label) + (dir === 'close' ? '' : ' · 按住 Alt 可拖动位置');
      btn.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        if (e.altKey || btn.dataset.dragged) return;
        if (dir === 'close') excludeCurrentSite();
        else if (dir === 'jump') jumpToBottom();
        else if (dir === 'zoomIn') stepMediaScale(0.05);
        else if (dir === 'zoomOut') stepMediaScale(-0.05);
        else scrollToBoundary(dir);
      });
      enableEdgeDrag(btn, dir);
      wrap.appendChild(btn);
    });

    document.documentElement.appendChild(wrap);
    edgeEl = wrap;
    applyEdgePositions(wrap);
    watchAltKey();
  }

  function unmountEdgeNav() {
    if (edgeEl) { edgeEl.remove(); edgeEl = null; }
    document.querySelectorAll('[data-maf-edge]').forEach((n) => n.remove());
  }

  /* 规则匹配：支持 * 通配，写不写 https:// 都行 */
  function urlMatches(url, rawPattern) {
    const p = String(rawPattern || '').trim();
    if (!p) return false;
    const escaped = p.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*');
    let re;
    try { re = new RegExp('^' + escaped + '$', 'i'); } catch (e) { return false; }
    const noProto = url.replace(/^[a-z]+:\/\//i, '');
    const noWww = noProto.replace(/^www\./i, '');
    return re.test(url) || re.test(noProto) || re.test(noWww);
  }

  function rulesHit(rules, url) {
    if (!Array.isArray(rules)) return false;
    return rules.some((r) => r && r.on !== false && urlMatches(url, r.p));
  }

  /* 页面打开后统一判断：要不要挂箭头、要不要自动滚到底 */
  function initPageRules() {
    try {
      chrome.storage.sync.get(Object.assign({}, AS_DEFAULTS, EDGE_DEFAULTS), (st) => {
        const hit = rulesHit(st.asRules, location.href);
        const excluded = rulesHit(st.exRules, location.href);
        applyEdgeStyle(st);

        if (st.edgeEnabled !== false && !excluded && (st.edgeOnAll || hit)) mountEdgeNav();
        else unmountEdgeNav();

        if (st.asEnabled === false || !hit) return;
        const begin = () => setTimeout(() => {
          if (!asAborted) startAutoScroll();
        }, 600);

        if (document.readyState === 'complete') begin();
        else window.addEventListener('load', begin, { once: true });
      });
    } catch (e) { /* ignore */ }
  }

  /* 只更新箭头显隐（改规则/设置时用，不重新触发自动滚动） */
  function updateEdgeNav() {
    try {
      chrome.storage.sync.get(Object.assign({}, AS_DEFAULTS, EDGE_DEFAULTS), (st) => {
        const hit = rulesHit(st.asRules, location.href);
        const excluded = rulesHit(st.exRules, location.href);
        applyEdgeStyle(st);
        if (st.edgeEnabled !== false && !excluded && (st.edgeOnAll || hit)) mountEdgeNav();
        else unmountEdgeNav();
      });
    } catch (e) { /* ignore */ }
  }

  /* ---------------- 读取 / 监听设置 ---------------- */

  function afterApply() {
    if (settings.enabled && settings.background) scheduleBackgroundScan(600);
  }

  function loadSettings() {
    try {
      chrome.storage.sync.get(DEFAULTS, (stored) => {
        settings = Object.assign({}, DEFAULTS, stored || {});
        applySettings();
        afterApply();
      });
    } catch (e) {
      applySettings();
    }
  }

  try {
    chrome.storage.onChanged.addListener((changes, area) => {
      if (area !== 'sync') return;

      let touched = false;
      for (const key of Object.keys(DEFAULTS)) {
        if (key in changes) {
          settings[key] = changes[key].newValue;
          touched = true;
        }
      }
      if (touched) {
        applySettings();
        afterApply();
        if (!settings.background) {
          document.querySelectorAll('[data-maf-bg]').forEach((n) => n.removeAttribute('data-maf-bg'));
        }
      }

      if ('edgeEnabled' in changes) {
        if (changes.edgeEnabled.newValue === false) unmountEdgeNav();
        else updateEdgeNav();
      }
      if ('edgeOnAll' in changes || 'asRules' in changes || 'exRules' in changes) updateEdgeNav();

      if ('edgeOpacity' in changes) {
        edgeCfg.edgeOpacity = changes.edgeOpacity.newValue;
        applyEdgeStyle();
      }
      if ('edgeColors' in changes && changes.edgeColors.newValue) {
        edgeCfg.edgeColors = Object.assign({}, edgeCfg.edgeColors, changes.edgeColors.newValue);
        applyEdgeStyle();
      }
      if ('edgePos' in changes && changes.edgePos.newValue) {
        edgeCfg.edgePos = changes.edgePos.newValue;
        applyEdgePositions(edgeEl);
      }
      if ('edgeSize' in changes) {
        edgeCfg.edgeSize = changes.edgeSize.newValue;
        applyEdgeStyle();
        applyEdgePositions(edgeEl);
      }
      if ('edgeSnap' in changes) edgeCfg.edgeSnap = changes.edgeSnap.newValue !== false;
      if ('edgePreset' in changes) {
        edgeCfg.edgePreset = changes.edgePreset.newValue;
        applyEdgePositions(edgeEl);       // 自定义默认变了，没拖过的按钮立刻跟着变
      }
      if ('edgeShow' in changes && changes.edgeShow.newValue) {
        edgeCfg.edgeShow = Object.assign({}, edgeCfg.edgeShow, changes.edgeShow.newValue);
        unmountEdgeNav();
        updateEdgeNav();           // 按新的显隐重新挂载
      }
    });
  } catch (e) { /* ignore */ }

  try {
    chrome.runtime.onMessage.addListener((msg, sender, reply) => {
      if (!msg) return;
      if (msg.type === 'maf-ping') {
        reply({ ok: true, enabled: settings.enabled, scrolling: asRunning, edge: !!edgeEl });
      } else if (msg.type === 'maf-apply' && msg.settings) {
        settings = Object.assign({}, settings, msg.settings);
        applySettings();
        afterApply();
        reply({ ok: true });
      } else if (msg.type === 'maf-scroll-now') {
        stopAutoScroll();
        startAutoScroll();
        reply({ ok: true });
      } else if (msg.type === 'maf-jump-bottom') {
        jumpToBottom();
        reply({ ok: true });
      } else if (msg.type === 'maf-scroll-stop') {
        stopAutoScroll();
        reply({ ok: true });
      } else if (msg.type === 'maf-edge-show') {
        updateEdgeNav();
        reply({ ok: !!edgeEl });
      } else if (msg.type === 'maf-edge-hide') {
        unmountEdgeNav();
        reply({ ok: true });
      }
    });
  } catch (e) { /* ignore */ }

  // 页面动态加载的内容：仅背景图需要重新扫描，普通媒体由 CSS 自动生效
  try {
    const mo = new MutationObserver(() => scheduleBackgroundScan(800));
    mo.observe(document.documentElement, { childList: true, subtree: true });
  } catch (e) { /* ignore */ }

  loadSettings();

  window.addEventListener('resize', resetScrollerCache, { passive: true });

  if (window.top === window.self) initPageRules();
})();
