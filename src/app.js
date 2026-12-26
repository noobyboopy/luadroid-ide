import { EditorView, keymap, lineNumbers, highlightActiveLine, highlightActiveLineGutter, drawSelection } from '@codemirror/view';
import { EditorState } from '@codemirror/state';
import { defaultKeymap, history, historyKeymap, indentWithTab } from '@codemirror/commands';
import { StreamLanguage } from '@codemirror/language';
import { lua } from '@codemirror/legacy-modes/mode/lua';
import { python } from '@codemirror/lang-python';
import { oneDark } from '@codemirror/theme-one-dark';

// ---------- State ----------
const STORAGE_KEY = 'luadroid.files.v1';

const SAMPLES = [
  {
    name: 'main.luau',
    code: `-- Luau: типы, интерполяция строк, дженерики
local function greet(name: string): string
    return \`Привет, {name}! Luau версии {_VERSION}\`
end

local function map<T, U>(list: {T}, fn: (T) -> U): {U}
    local out = {}
    for i, v in list do
        out[i] = fn(v)
    end
    return out
end

local nums = {1, 2, 3, 4, 5}
local squares = map(nums, function(n: number): number
    return n * n
end)

print(greet("мир"))
local sum = 0
for _, v in squares do
    sum += v
end
print("Квадраты:", table.concat(squares, ", "))
print("Сумма:", sum)
`,
  },
  {
    name: 'main.py',
    code: `# Python: приветствие и вычисления
def fibonacci(n: int):
    a, b = 0, 1
    for _ in range(n):
        yield a
        a, b = b, a + b

# Ввод из поля «Ввод» внизу доступен через input()
name = "мир"
print(f"Привет, {name}!")
print("Числа Фибоначчи:", list(fibonacci(10)))
`,
  },
  {
    name: 'fizzbuzz.luau',
    code: `for i = 1, 20 do
    if i % 15 == 0 then
        print("FizzBuzz")
    elseif i % 3 == 0 then
        print("Fizz")
    elseif i % 5 == 0 then
        print("Buzz")
    else
        print(i)
    end
end
`,
  },
];

let files = [];
let activeId = null;
let running = false;
let editor = null;
let currentLang = 'luau';

// ---------- Helpers ----------
const $ = (id) => document.getElementById(id);

function langOf(name) {
  const ext = (name.split('.').pop() || '').toLowerCase();
  return ext === 'py' ? 'python' : ext === 'luau' || ext === 'lua' ? 'luau' : 'luau';
}
function langLabel(lang) { return lang === 'python' ? 'Python' : 'Luau'; }
function uid() { return Math.random().toString(36).slice(2, 10); }

function toast(msg) {
  const t = $('toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toast._t);
  toast._t = setTimeout(() => t.classList.remove('show'), 1800);
}

function save() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify({ files, activeId }));
}

function load() {
  try {
    const data = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
    if (data && Array.isArray(data.files) && data.files.length) {
      files = data.files;
      activeId = data.activeId && files.some((f) => f.id === data.activeId) ? data.activeId : files[0].id;
      return;
    }
  } catch (_) {}
  files = SAMPLES.map((s) => ({ id: uid(), name: s.name, code: s.code }));
  activeId = files[0].id;
  save();
}

// ---------- Editor ----------
function extensionsFor(lang) {
  const langExt = lang === 'python' ? python() : StreamLanguage.define(lua);
  return [
    lineNumbers(),
    highlightActiveLine(),
    highlightActiveLineGutter(),
    drawSelection(),
    history(),
    keymap.of([
      { key: 'Mod-Enter', run: () => { runCode(); return true; } },
      { key: 'Mod-s', run: () => { save(); toast('Сохранено'); return true; } },
      ...defaultKeymap,
      ...historyKeymap,
      indentWithTab,
    ]),
    langExt,
    oneDark,
    EditorView.lineWrapping,
    EditorView.updateListener.of((u) => {
      if (u.docChanged && activeId) {
        const f = files.find((x) => x.id === activeId);
        if (f) { f.code = u.state.doc.toString(); saveDebounced(); }
      }
    }),
  ];
}

let saveTimer = null;
function saveDebounced() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(save, 400);
}

function openFile(id) {
  activeId = id;
  const f = files.find((x) => x.id === id);
  currentLang = langOf(f.name);
  const state = EditorState.create({ doc: f.code, extensions: extensionsFor(currentLang) });
  if (editor) editor.setState(state);
  else {
    editor = new EditorView({ state, parent: $('editor') });
  }
  renderTabs();
  save();
  editor.focus();
}

function renderTabs() {
  const nav = $('tabs');
  nav.innerHTML = '';
  for (const f of files) {
    const lang = langOf(f.name);
    const tab = document.createElement('div');
    tab.className = 'tab' + (f.id === activeId ? ' active' : '');
    tab.innerHTML = `<span class="lang ${lang === 'python' ? 'py' : 'luau'}">${lang === 'python' ? 'PY' : 'LUAU'}</span><span class="tname"></span><button class="close" title="Закрыть">×</button>`;
    tab.querySelector('.tname').textContent = f.name;
    tab.addEventListener('click', (e) => {
      if (e.target.classList.contains('close')) return;
      if (f.id !== activeId) openFile(f.id);
    });
    tab.querySelector('.close').addEventListener('click', (e) => {
      e.stopPropagation();
      closeFile(f.id);
    });
    nav.appendChild(tab);
  }
  const add = document.createElement('button');
  add.className = 'tab-add';
  add.title = 'Новый файл';
  add.textContent = '+';
  add.addEventListener('click', newFile);
  nav.appendChild(add);
}

function newFile() {
  const name = prompt('Имя файла (.luau или .py):', 'script.luau');
  if (!name) return;
  let n = name.trim();
  if (!/\.(luau|lua|py)$/i.test(n)) n += '.luau';
  if (files.some((f) => f.name.toLowerCase() === n.toLowerCase())) {
    toast('Файл с таким именем уже есть');
    return;
  }
  const f = { id: uid(), name: n, code: '' };
  files.push(f);
  save();
  openFile(f.id);
}

function closeFile(id) {
  const f = files.find((x) => x.id === id);
  if (!f) return;
  if (files.length === 1) { toast('Нельзя закрыть последний файл'); return; }
  if (f.code.trim() && !confirm(`Закрыть ${f.name}? Код будет потерян.`)) return;
  files = files.filter((x) => x.id !== id);
  save();
  if (activeId === id) openFile(files[0].id);
  else renderTabs();
}

// ---------- Output ----------
function clearOutput() { $('output').innerHTML = ''; }
function print(text, cls) {
  const out = $('output');
  const span = document.createElement('span');
  if (cls) span.className = cls;
  span.textContent = text;
  out.appendChild(span);
  out.scrollTop = out.scrollHeight;
}
function setStatus(kind, text) {
  const dot = $('statusDot');
  dot.className = 'dot' + (kind ? ' ' + kind : '');
  $('statusText').textContent = text;
}

// ---------- Run ----------
let controller = null;
let currentJob = 0;

// Android app (WebView) bridge: runs code natively on the device.
const pendingNative = new Map();
window.__nativeResult = (jobId, json) => {
  const resolve = pendingNative.get(jobId);
  if (resolve) {
    pendingNative.delete(jobId);
    resolve(JSON.parse(json));
  }
};
function isNative() { return !!(window.AndroidBridge && window.AndroidBridge.start); }
function runNative(jobId, language, code, stdin) {
  return new Promise((resolve) => {
    pendingNative.set(jobId, resolve);
    window.AndroidBridge.start(jobId, language, code, stdin);
  });
}

async function runCode() {
  if (running) return;
  const f = files.find((x) => x.id === activeId);
  if (!f) return;
  if (!f.code.trim()) { toast('Пустой файл'); return; }

  running = true;
  const job = ++currentJob;
  $('btnRun').disabled = true;
  $('btnStop').disabled = false;
  setStatus('running', `Выполняется ${f.name}…`);
  clearOutput();

  controller = new AbortController();
  const lang = langOf(f.name);
  const stdin = lang === 'python' ? $('stdin').value + '\n' : '';

  try {
    let data;
    if (isNative()) {
      const t0 = performance.now();
      data = await runNative(String(job), lang, f.code, stdin);
      if (job !== currentJob) return;
      if (data.error) {
        print(data.error + '\n', 'err');
        setStatus('err', 'Ошибка');
        return;
      }
      data.ms = Math.round(performance.now() - t0);
    } else {
      const resp = await fetch('/api/run', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ language: lang, code: f.code, stdin }),
        signal: controller.signal,
      });
      data = await resp.json();
      if (job !== currentJob) return;

      if (!resp.ok) {
        print((data.error || 'Ошибка запуска') + '\n', 'err');
        setStatus('err', 'Ошибка');
        return;
      }
    }
    if (data.stdout) print(data.stdout);
    if (data.stderr) print((data.stdout && !data.stdout.endsWith('\n') ? '\n' : '') + data.stderr, 'err');
    if (!data.stdout && !data.stderr) print('(нет вывода)\n', 'meta');
    print(`\n— ${data.timedOut ? 'остановлено по таймауту' : 'код выхода ' + data.exitCode} · ${data.ms} мс —\n`, 'meta');
    setStatus(data.exitCode === 0 && !data.timedOut ? 'ok' : 'err', data.timedOut ? 'Таймаут' : data.exitCode === 0 ? 'Готово' : 'Ошибка');
  } catch (e) {
    if (job !== currentJob) return;
    if (e.name === 'AbortError') {
      print('— остановлено пользователем —\n', 'meta');
      setStatus('', 'Остановлено');
    } else {
      print('Нет связи с сервером: ' + e.message + '\n', 'err');
      setStatus('err', 'Ошибка сети');
    }
  } finally {
    if (job === currentJob) {
      running = false;
      controller = null;
      $('btnRun').disabled = false;
      $('btnStop').disabled = true;
    }
  }
}

function stopCode() {
  if (!running) return;
  if (isNative() && window.AndroidBridge.stop) window.AndroidBridge.stop(String(currentJob));
  currentJob++;
  if (controller) controller.abort();
  running = false;
  controller = null;
  $('btnRun').disabled = false;
  $('btnStop').disabled = true;
  print('— остановлено пользователем —\n', 'meta');
  setStatus('', 'Остановлено');
}

// ---------- Init ----------
function init() {
  load();
  renderTabs();
  openFile(activeId);

  $('btnRun').addEventListener('click', runCode);
  $('btnStop').addEventListener('click', stopCode);
  $('btnClear').addEventListener('click', clearOutput);
  $('btnSave').addEventListener('click', () => { save(); toast('Сохранено'); });
  $('btnExamples').addEventListener('click', () => {
    for (const s of SAMPLES) {
      const base = s.name.replace(/\.(luau|py)$/, '');
      let name = s.name;
      let i = 2;
      while (files.some((f) => f.name === name)) name = `${base}${i++}.${s.name.split('.').pop()}`;
      files.push({ id: uid(), name, code: s.code });
    }
    save();
    renderTabs();
    toast('Примеры добавлены');
  });
}

init();
