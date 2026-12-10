/* 媒体自适应缩放 —— 页面内脚本
 * 作用：把页面中的 <img> / <video> 限制在窗口大小内（等比），不改字号、不改文字排版。
 * 额外：双击图片/视频可在遮罩层里看大图；可选处理 CSS 背景图。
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
    const src = (isVideo ? (el.currentSrc || el.src) : (el.currentSrc || el.src));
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
      media.loop = false;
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
      // 忽略头像、图标、验证码这类小图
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
        reply({ ok: true, enabled: settings.enabled });
      } else if (msg.type === 'maf-apply' && msg.settings) {
        settings = Object.assign({}, settings, msg.settings);
        applySettings();
        afterApply();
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
})();