/* 媒体自适应缩放 —— 设置面板逻辑 */

const DEFAULTS = {
  enabled: true,
  scale: 0.95,
  background: false,
  dblclick: true
};

const el = {
  enabled: document.getElementById('enabled'),
  scale: document.getElementById('scale'),
  scaleVal: document.getElementById('scaleVal'),
  background: document.getElementById('background'),
  dblclick: document.getElementById('dblclick'),
  reset: document.getElementById('reset'),
  statusText: document.getElementById('statusText'),
  tip: document.getElementById('tip')
};

let settings = Object.assign({}, DEFAULTS);
let activeTabId = null;
let injectable = true;

/* ---------- 工具 ---------- */

function paintSlider() {
  const min = Number(el.scale.min);
  const max = Number(el.scale.max);
  const val = Number(el.scale.value);
  const pct = ((val - min) / (max - min)) * 100;
  el.scale.style.background =
    `linear-gradient(90deg, #2f6bff 0%, #2f6bff ${pct}%, #e2e5ec ${pct}%, #e2e5ec 100%)`;
  el.scaleVal.textContent = val + '%';
}

function render() {
  el.enabled.checked = !!settings.enabled;
  el.background.checked = !!settings.background;
  el.dblclick.checked = !!settings.dblclick;
  el.scale.value = Math.round((Number(settings.scale) || 0.95) * 100);
  paintSlider();
}

async function getActiveTab() {
  try {
    const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
    return tabs && tabs[0] ? tabs[0] : null;
  } catch (e) {
    return null;
  }
}

/* 页面打开早于安装/更新时，按需注入一次 */
async function ensureInjected(tabId) {
  try {
    await chrome.tabs.sendMessage(tabId, { type: 'maf-ping' });
    return true;
  } catch (e) {
    // 没有内容脚本，尝试注入
  }
  try {
    await chrome.scripting.insertCSS({ target: { tabId, allFrames: true }, files: ['content.css'] });
    await chrome.scripting.executeScript({ target: { tabId, allFrames: true }, files: ['content.js'] });
    return true;
  } catch (e) {
    return false;
  }
}

async function pushToPage() {
  if (activeTabId == null || !injectable) return;
  try {
    await chrome.tabs.sendMessage(activeTabId, { type: 'maf-apply', settings });
  } catch (e) {
    // content script 不在（如 chrome:// 页面），忽略
  }
}

function save(patch) {
  Object.assign(settings, patch);
  chrome.storage.sync.set(patch);
  render();
  pushToPage();
}

/* ---------- 初始化 ---------- */

async function init() {
  const stored = await chrome.storage.sync.get(DEFAULTS);
  settings = Object.assign({}, DEFAULTS, stored || {});
  render();

  const tab = await getActiveTab();
  if (!tab || tab.id == null) {
    el.statusText.textContent = '未获取到当前标签页';
    injectable = false;
    return;
  }
  activeTabId = tab.id;
  injectable = await ensureInjected(activeTabId);

  if (!injectable) {
    el.statusText.textContent = '此页面不支持（如浏览器内置页）';
    el.tip.textContent = '请切换到普通网页后再试';
    return;
  }

  el.statusText.textContent = settings.enabled ? '正在生效' : '已暂停';
  await pushToPage();
}

/* ---------- 事件 ---------- */

el.enabled.addEventListener('change', () => {
  save({ enabled: el.enabled.checked });
  el.statusText.textContent = el.enabled.checked ? '正在生效' : '已暂停';
});

el.background.addEventListener('change', () => save({ background: el.background.checked }));
el.dblclick.addEventListener('change', () => save({ dblclick: el.dblclick.checked }));

el.scale.addEventListener('input', () => {
  paintSlider();
  settings.scale = Number(el.scale.value) / 100;
  pushToPage();
});

el.scale.addEventListener('change', () => {
  chrome.storage.sync.set({ scale: Number(el.scale.value) / 100 });
});

el.reset.addEventListener('click', () => {
  settings = Object.assign({}, DEFAULTS);
  chrome.storage.sync.set(DEFAULTS);
  render();
  pushToPage();
  el.statusText.textContent = settings.enabled ? '正在生效' : '已暂停';
});

init();