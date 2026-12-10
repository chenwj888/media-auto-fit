/* 自动滚动规则 + 边缘箭头 —— 设置页逻辑  v1.2.0 */

const AS_DEFAULTS = { asEnabled: true, asRules: [] };
const EDGE_DEFAULTS = { edgeEnabled: true, edgeOnAll: false };

const el = {
  asEnabled: document.getElementById('asEnabled'),
  edgeEnabled: document.getElementById('edgeEnabled'),
  edgeOnAll: document.getElementById('edgeOnAll'),
  patternInput: document.getElementById('patternInput'),
  addBtn: document.getElementById('addBtn'),
  errorBox: document.getElementById('errorBox'),
  ruleList: document.getElementById('ruleList'),
  emptyBox: document.getElementById('emptyBox'),
  count: document.getElementById('count'),
  clearBtn: document.getElementById('clearBtn')
};

let state = {
  asEnabled: true,
  asRules: [],
  edgeEnabled: true,
  edgeOnAll: false
};

/* ---------- 读写 ---------- */

async function load() {
  const stored = await chrome.storage.sync.get(Object.assign({}, AS_DEFAULTS, EDGE_DEFAULTS));
  state.asEnabled = stored.asEnabled !== false;
  state.asRules = Array.isArray(stored.asRules) ? stored.asRules : [];
  state.edgeEnabled = stored.edgeEnabled !== false;
  state.edgeOnAll = stored.edgeOnAll === true;
  render();
}

function persist() {
  chrome.storage.sync.set({
    asEnabled: state.asEnabled,
    asRules: state.asRules,
    edgeEnabled: state.edgeEnabled,
    edgeOnAll: state.edgeOnAll
  });
}

/* ---------- 渲染 ---------- */

function message(text, ok) {
  el.errorBox.textContent = text || '';
  el.errorBox.style.color = ok ? '#2f8f5b' : '#d64545';
}

function render() {
  el.asEnabled.checked = state.asEnabled;
  el.edgeEnabled.checked = state.edgeEnabled;
  el.edgeOnAll.checked = state.edgeOnAll;
  el.count.textContent = state.asRules.length + ' 条';

  el.ruleList.innerHTML = '';
  state.asRules.forEach((rule, index) => {
    const li = document.createElement('li');
    li.className = 'rule-item' + (rule.on === false ? ' off' : '');

    const pattern = document.createElement('span');
    pattern.className = 'pattern';
    pattern.textContent = rule.p;

    const sw = document.createElement('label');
    sw.className = 'switch';
    const cb = document.createElement('input');
    cb.type = 'checkbox';
    cb.checked = rule.on !== false;
    cb.addEventListener('change', () => {
      state.asRules[index].on = cb.checked;
      persist();
      render();
    });
    const swi = document.createElement('i');
    sw.append(cb, swi);

    const del = document.createElement('button');
    del.className = 'icon-btn';
    del.type = 'button';
    del.textContent = '删除';
    del.addEventListener('click', () => {
      state.asRules.splice(index, 1);
      persist();
      render();
      message('已删除', true);
    });

    li.append(pattern, sw, del);
    el.ruleList.appendChild(li);
  });

  el.emptyBox.classList.toggle('hide', state.asRules.length > 0);
}

/* ---------- 添加 ---------- */

function normalize(input) {
  let p = String(input || '').trim();
  if (!p) return '';
  p = p.replace(/\s+/g, '');
  if (p.indexOf('*') === -1) {
    // 直接粘网址时按“以此开头”处理
    if (!/\/$/.test(p)) p += '*';
  }
  return p;
}

function looksValid(p) {
  if (!p) return false;
  if (!/[*.\/]/.test(p)) return false;
  if (p.length < 3) return false;
  if (/\s/.test(p)) return false;
  return true;
}

function addRule() {
  const p = normalize(el.patternInput.value);
  if (!looksValid(p)) {
    message('请输入有效的网址或域名，可用 * 通配，例如 example.com/*');
    return;
  }
  if (state.asRules.some((r) => r.p === p)) {
    message('这条规则已经存在', true);
    return;
  }
  state.asRules.push({ p, on: true });
  persist();
  render();
  el.patternInput.value = '';
  message('已添加：' + p, true);
}

/* ---------- 事件 ---------- */

el.addBtn.addEventListener('click', addRule);

el.patternInput.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') addRule();
});

el.asEnabled.addEventListener('change', () => {
  state.asEnabled = el.asEnabled.checked;
  persist();
});

el.edgeEnabled.addEventListener('change', () => {
  state.edgeEnabled = el.edgeEnabled.checked;
  persist();
  message(state.edgeEnabled ? '已开启边缘箭头' : '已关闭边缘箭头', true);
});

el.edgeOnAll.addEventListener('change', () => {
  state.edgeOnAll = el.edgeOnAll.checked;
  persist();
  message(state.edgeOnAll ? '所有网页都会显示箭头（刷新后生效）' : '仅规则命中的页面显示箭头', true);
});

el.clearBtn.addEventListener('click', () => {
  if (!state.asRules.length) {
    message('列表已经是空的', true);
    return;
  }
  if (!confirm('确定清空全部 ' + state.asRules.length + ' 条规则？')) return;
  state.asRules = [];
  persist();
  render();
  message('已清空', true);
});

load();