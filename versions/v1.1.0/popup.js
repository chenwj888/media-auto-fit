/* 媒体自适应缩放 —— 设置面板逻辑  v1.1.0 */

const DEFAULTS = {
  enabled: true,
  scale: 0.95,
  background: false,
  dblclick: true
};

const AS_DEFAULTS = {
  asEnabled: true,
  asRules: []
};

const el = {
  enabled: document.getElementById('enabled'),
  scale: document.getElementById('scale'),
  scaleVal: document.getElementById('scaleVal'),
  background: document.getElementById('background'),
  dblclick: document.getElementById('dblclick'),
  asEnabled: document.getElementById('asEnabled'),
  asDesc: document.getElementById('asDesc'),
  addSite: document.getElementById('addSite'),
  openOptions: document.getElementById('openOptions'),
  scrollNow: document.getElementById('scrollNow'),
  reset: document.getElementById('reset'),
  statusText: document.getElementById('statusText'),
  tip: document.getElementById('tip'),
  toast: document.getElementById('toast')
};

let settings = Object.assign({}, DEFAULTS);
let as = Object.assign({}, AS_DEFAULTS);
let activeTab = null;
let injectable = true;
let toastTimer = null;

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

  el.asEnabled.checked = as.asEnabled !== false;
  const n = (as.asRules || []).length;
  el.asDesc.textContent = n === 0 ? '暂无规则，点下方按钮添加' : `已保存 ${n} 条规则`;
}

function toast(msg) {
  el.toast.textContent = msg;
  el.toast.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.toast.classList.remove('show'), 2000);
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
  if (!activeTab || activeTab.id == null || !injectable) return;
  try {
    await chrome.tabs.sendMessage(activeTab.id, { type: 'maf-apply', settings });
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

function saveAs(patch) {
  Object.assign(as, patch);
  chrome.storage.sync.set(patch);
  render();
}

/* ---------- 规则 ---------- */

function sitePatternOf(url) {
  try {
    const u = new URL(url);
    if (!/^https?:$/.test(u.protocol)) return null;
    let host = u.hostname.replace(/^www\./, '');
    if (!host) return null;
    return `*${host}/*`;
  } catch (e) {
    return null;
  }
}

function addRule(pattern) {
  const rules = (as.asRules || []).slice();
  if (rules.some((r) => r && r.p === pattern)) return false;
  rules.push({ p: pattern, on: true });
  saveAs({ asRules: rules });
  return true;
}

/* ---------- 初始化 ---------- */

async function init() {
  const stored = await chrome.storage.sync.get(Object.assign({}, DEFAULTS, AS_DEFAULTS));
  settings = Object.assign({}, DEFAULTS, stored || {});
  as.asEnabled = stored.asEnabled !== false;
  as.asRules = Array.isArray(stored.asRules) ? stored.asRules : [];
  render();

  activeTab = await getActiveTab();
  if (!activeTab || activeTab.id == null) {
    el.statusText.textContent = '未获取到当前标签页';
    injectable = false;
    return;
  }

  injectable = await ensureInjected(activeTab.id);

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

el.asEnabled.addEventListener('change', () => {
  saveAs({ asEnabled: el.asEnabled.checked });
  if (!el.asEnabled.checked && activeTab && injectable) {
    chrome.tabs.sendMessage(activeTab.id, { type: 'maf-scroll-stop' }).catch(() => {});
  }
  toast(el.asEnabled.checked ? '已开启自动滚动' : '已关闭自动滚动');
});

el.addSite.addEventListener('click', () => {
  const url = activeTab && activeTab.url;
  const pattern = url ? sitePatternOf(url) : null;
  if (!pattern) {
    toast('当前页面无法添加（仅支持 http/https 网站）');
    return;
  }
  const added = addRule(pattern);
  toast(added ? `已添加：${pattern}` : '该网站已在规则列表中');
});

el.openOptions.addEventListener('click', () => {
  if (chrome.runtime.openOptionsPage) chrome.runtime.openOptionsPage();
  else window.open(chrome.runtime.getURL('options.html'));
});

el.scrollNow.addEventListener('click', async () => {
  if (!activeTab || !injectable) {
    toast('当前页面无法执行');
    return;
  }
  try {
    await chrome.tabs.sendMessage(activeTab.id, { type: 'maf-scroll-now' });
    toast('开始滚动到底部，手动滚动即停止');
  } catch (e) {
    toast('页面脚本未就绪，请刷新后再试');
  }
});

el.reset.addEventListener('click', () => {
  settings = Object.assign({}, DEFAULTS);
  chrome.storage.sync.set(DEFAULTS);
  render();
  pushToPage();
  el.statusText.textContent = settings.enabled ? '正在生效' : '已暂停';
  toast('已恢复默认（滚动规则保留）');
});

init();