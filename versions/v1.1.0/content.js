/* 媒体自适应缩放 —— 页面内脚本  v1.1.0
 * 1) 把页面中的 <img> / <video> 限制在窗口大小内（等比），不改字号、不改文字排版。
 * 2) 命中「自动滚动规则」的页面，加载后自动滚到底部；后台标签页同样执行。
 * 3) 双击图片/视频可在遮罩层里看大图；可选处理 CSS 背景图。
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

  /* ================= 自动滚动到底部 ================= */

  const AS = {
    stepDelay: 320,        // 每步间隔（后台标签页会被浏览器限到 ≥1000ms）
    stepRatio: 0.9,        // 每步前进的视口比例
    totalBudget: 180000,   // 单次任务最长耗时
    quietMs: 12000,        // 触底后连续无新增内容多久算“真的到底了”
    pollMs: 1200           // 触底后检查内容是否继续加载的间隔
  };

  let asTimer = null;
  let asAborted = false;
  let asRunning = false;
  let asCleanup = null;

  function pageHeight() {
    const de = document.documentElement;
    const b = document.body;
    return Math.max(
      de ? de.scrollHeight : 0,
      b ? b.scrollHeight : 0,
      de ? de.offsetHeight : 0
    );
  }

  function viewHeight() {
    return window.innerHeight || 800;
  }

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

    asCleanup = () => {
      window.removeEventListener('keydown', onKey, true);
      window.removeEventListener('wheel', onWheel, { capture: true });
      window.removeEventListener('touchmove', onTouch, { capture: true });
    };
  }

  function startAutoScroll() {
    if (window.top !== window.self) return;   // 只在顶层窗口滚动
    stopAutoScroll();

    asAborted = false;
    asRunning = true;
    const startedAt = Date.now();
    let steps = 0;

    function finish() {
      if (asRunning) {
        window.scrollTo(0, pageHeight());
      }
      stopAutoScroll();
    }

    function phaseWatch() {
      if (asAborted) return;
      let lastH = pageHeight();
      let stable = 0;

      const tick = () => {
        if (asAborted) return;
        if (Date.now() - startedAt > AS.totalBudget) { finish(); return; }

        const h = pageHeight();
        if (h > lastH + 4) {
          lastH = h;
          stable = 0;
          window.scrollTo(0, h);          // 又长出来了，继续跟到底
        } else {
          stable += AS.pollMs;
          if (stable >= AS.quietMs) { finish(); return; }
        }
        asTimer = setTimeout(tick, AS.pollMs);
      };
      tick();
    }

    function phaseStep() {
      if (asAborted) return;
      if (Date.now() - startedAt > AS.totalBudget) { finish(); return; }

      const vh = viewHeight();
      const target = pageHeight() - vh;
      const next = Math.min(window.scrollY + vh * AS.stepRatio, target);

      window.scrollTo(0, next);
      steps++;

      if (next >= target - 2 || steps > 2000) {
        phaseWatch();
        return;
      }
      asTimer = setTimeout(phaseStep, AS.stepDelay);
    }

    watchUserInput();
    phaseStep();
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

  function maybeAutoScroll() {
    try {
      chrome.storage.sync.get(AS_DEFAULTS, (st) => {
        if (asAborted) return;
        if (st.asEnabled === false) return;
        if (!rulesHit(st.asRules, location.href)) return;

        const begin = () => setTimeout(() => {
          if (!asAborted) startAutoScroll();
        }, 600);

        if (document.readyState === 'complete') begin();
        else window.addEventListener('load', begin, { once: true });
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
      if (!touched) return;
      applySettings();
      afterApply();
      if (!settings.background) {
        document.querySelectorAll('[data-maf-bg]').forEach((n) => n.removeAttribute('data-maf-bg'));
      }
    });
  } catch (e) { /* ignore */ }

  try {
    chrome.runtime.onMessage.addListener((msg, sender, reply) => {
      if (!msg) return;
      if (msg.type === 'maf-ping') {
        reply({ ok: true, enabled: settings.enabled, scrolling: asRunning });
      } else if (msg.type === 'maf-apply' && msg.settings) {
        settings = Object.assign({}, settings, msg.settings);
        applySettings();
        afterApply();
        reply({ ok: true });
      } else if (msg.type === 'maf-scroll-now') {
        stopAutoScroll();
        startAutoScroll();
        reply({ ok: true });
      } else if (msg.type === 'maf-scroll-stop') {
        stopAutoScroll();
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

  if (window.top === window.self) maybeAutoScroll();
})();