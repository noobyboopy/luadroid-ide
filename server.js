const express = require('express');
const { spawn } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;
const LUAU = path.join(__dirname, 'bin', 'luau');
const TIMEOUT_MS = 8000;
const MAX_OUTPUT = 200 * 1024;

app.use(express.json({ limit: '2mb' }));
app.use(express.static(path.join(__dirname, 'public')));

app.post('/api/run', (req, res) => {
  const { language, code = '', stdin = '' } = req.body || {};
  let cmd, args, file;

  if (language === 'python') {
    cmd = 'python3';
    args = (f) => ['-I', '-u', f];
  } else if (language === 'luau') {
    cmd = LUAU;
    args = (f) => [f];
  } else {
    return res.status(400).json({ error: 'Unknown language' });
  }

  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'luadroid-'));
  const cleanup = () => fs.rm(dir, { recursive: true, force: true }, () => {});

  try {
    file = path.join(dir, language === 'python' ? 'main.py' : 'main.luau');
    fs.writeFileSync(file, String(code));
  } catch (e) {
    cleanup();
    return res.status(500).json({ error: 'Cannot prepare files: ' + e.message });
  }

  const started = Date.now();
  const child = spawn(cmd, args(file), {
    cwd: dir,
    env: { PATH: process.env.PATH, HOME: dir, LANG: 'C.UTF-8', LC_ALL: 'C.UTF-8' },
  });

  let stdout = '';
  let stderr = '';
  let timedOut = false;
  let finished = false;

  const append = (current, chunk) =>
    current.length < MAX_OUTPUT ? current + chunk.toString() : current;

  child.stdout.on('data', (d) => (stdout = append(stdout, d)));
  child.stderr.on('data', (d) => (stderr = append(stderr, d)));

  const timer = setTimeout(() => {
    timedOut = true;
    child.kill('SIGKILL');
  }, TIMEOUT_MS);

  child.on('error', (e) => {
    if (finished) return;
    finished = true;
    clearTimeout(timer);
    cleanup();
    res.status(500).json({ error: 'Cannot start runtime: ' + e.message });
  });

  child.on('close', (exitCode, signal) => {
    if (finished) return;
    finished = true;
    clearTimeout(timer);
    cleanup();
    if (timedOut) {
      stderr += `\n[Прервано: превышен лимит ${TIMEOUT_MS / 1000} с]`;
    }
    res.json({
      stdout,
      stderr,
      exitCode,
      signal,
      timedOut,
      ms: Date.now() - started,
    });
  });

  if (child.stdin) {
    child.stdin.on('error', () => {});
    child.stdin.end(String(stdin || ''));
  }
});

app.listen(PORT, '0.0.0.0', () => {
  console.log(`LuauDroid is running on http://localhost:${PORT}`);
});
