(() => {
  'use strict';

  const GRID = 20;
  // step = milliseconds per move; min = fastest; ramp = speed-up per food
  const LEVELS = {
    easy:   { name: 'Easy',   step: 180, min: 120, ramp: 2 },
    medium: { name: 'Medium', step: 130, min: 80,  ramp: 2.5 },
    hard:   { name: 'Hard',   step: 90,  min: 55,  ramp: 2 }
  };
  const DIRS = { up: { x: 0, y: -1 }, down: { x: 0, y: 1 }, left: { x: -1, y: 0 }, right: { x: 1, y: 0 } };
  const KEYS = { arrowup: 'up', w: 'up', arrowdown: 'down', s: 'down', arrowleft: 'left', a: 'left', arrowright: 'right', d: 'right' };
  const CODES = { KeyW: 'up', KeyA: 'left', KeyS: 'down', KeyD: 'right' };

  const $ = (id) => document.getElementById(id);
  const canvas = $('canvas'), ctx = canvas.getContext('2d'), board = $('board'), game = $('game');
  const levelButtons = [...document.querySelectorAll('[data-level]')];

  const store = {
    get(key) { try { return localStorage.getItem(key); } catch (_) { return null; } },
    set(key, value) { try { localStorage.setItem(key, value); } catch (_) { /* storage blocked */ } }
  };

  let level = LEVELS[store.get('snakeLevel')] ? store.get('snakeLevel') : 'medium';
  let soundOn = store.get('snakeSound') !== 'off';
  let audio = null;

  // state: ready | countdown | playing | paused | over
  let state = 'ready';
  let snake, previous, dir, queue, food, score, best, stepMs;
  let rafId = 0, lastTime = 0, accumulator = 0, countTimer = 0, size = 0;
  let startBest = 0;      // best score when this game began
  let started = false;    // false if paused before the first move

  const bestKey = () => 'snakeBest_' + level;
  const readBest = () => Number(store.get(bestKey())) || 0;

  /* ---------- Sound (generated, no audio files) ---------- */
  function tone(freq, duration, type = 'square', delay = 0) {
    if (!soundOn) return;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    try {
      audio = audio || new AudioCtx();
      if (audio.state === 'suspended') audio.resume();
      const t = audio.currentTime + delay;
      const osc = audio.createOscillator(), gain = audio.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.07, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + duration);
      osc.connect(gain).connect(audio.destination);
      osc.start(t);
      osc.stop(t + duration);
    } catch (_) { /* audio unavailable */ }
  }

  /* ---------- Game logic ---------- */
  function reset() {
    const mid = GRID / 2;
    snake = [{ x: 6, y: mid }, { x: 5, y: mid }, { x: 4, y: mid }];
    previous = snake.map((p) => ({ ...p }));
    dir = DIRS.right;
    queue = [];
    score = 0;
    best = readBest();
    stepMs = LEVELS[level].step;
    accumulator = 0;
    placeFood();
    updateScores();
  }

  function placeFood() {
    const used = new Set(snake.map((p) => p.y * GRID + p.x));
    const free = [];
    for (let i = 0; i < GRID * GRID; i++) if (!used.has(i)) free.push(i);
    if (!free.length) { food = null; return; }
    const i = free[Math.floor(Math.random() * free.length)];
    food = { x: i % GRID, y: Math.floor(i / GRID) };
  }

  // Queue up to two turns so quick key presses are not lost, never a reversal.
  function turn(name) {
    if (state !== 'playing' && state !== 'countdown') return;
    const next = DIRS[name];
    const last = queue.length ? queue[queue.length - 1] : dir;
    if (queue.length >= 2 || (next.x === last.x && next.y === last.y) || (next.x === -last.x && next.y === -last.y)) return;
    queue.push(next);
  }

  function step() {
    if (queue.length) dir = queue.shift();
    const head = { x: snake[0].x + dir.x, y: snake[0].y + dir.y };
    if (head.x < 0 || head.y < 0 || head.x >= GRID || head.y >= GRID) return end('You hit the wall.');
    const eating = food && head.x === food.x && head.y === food.y;
    // The tail cell is free this turn unless the snake is growing.
    const body = eating ? snake : snake.slice(0, -1);
    if (body.some((p) => p.x === head.x && p.y === head.y)) return end('You ran into yourself.');

    previous = snake.map((p) => ({ ...p }));
    snake.unshift(head);
    if (!eating) { snake.pop(); return; }

    score += 10;
    stepMs = Math.max(LEVELS[level].min, stepMs - LEVELS[level].ramp);
    tone(620, 0.08);
    tone(930, 0.1, 'square', 0.06);
    if (score > best) { best = score; store.set(bestKey(), String(best)); }
    placeFood();
    updateScores();
    if (!food) end('You filled the whole board!');
  }

  /* ---------- Single animation loop ---------- */
  function startLoop() {
    stopLoop();
    lastTime = performance.now();
    rafId = requestAnimationFrame(frame);
  }
  function stopLoop() {
    cancelAnimationFrame(rafId);
    rafId = 0;
  }
  function frame(now) {
    // Cap the delta so a stalled tab cannot make the snake jump.
    accumulator += Math.min(now - lastTime, 100);
    lastTime = now;
    while (state === 'playing' && accumulator >= stepMs) {
      accumulator -= stepMs;
      step();
    }
    draw(now);
    if (state === 'playing') rafId = requestAnimationFrame(frame);
  }

  /* ---------- State changes ---------- */
  function setState(next) {
    state = next;
    const busy = state === 'countdown' || state === 'playing' || state === 'paused';
    $('readyScreen').hidden = state !== 'ready';
    $('pauseScreen').hidden = state !== 'paused';
    $('overScreen').hidden = state !== 'over';
    $('countdown').hidden = state !== 'countdown';
    $('startBtn').disabled = busy;
    $('pauseBtn').hidden = state === 'paused';
    $('pauseBtn').disabled = state !== 'playing' && state !== 'countdown';
    $('resumeBtn').hidden = state !== 'paused';
    levelButtons.forEach((b) => { b.disabled = busy; });
    board.classList.toggle('active', state === 'countdown' || state === 'playing');
    $('status').textContent = { ready: 'Ready', countdown: 'Get ready', playing: 'Game running', paused: 'Game paused', over: 'Game over. Score ' + score }[state];
  }

  function countdown(n) {
    const el = $('countdown');
    el.textContent = n || 'GO';
    el.classList.remove('pop');
    void el.offsetWidth; // restart the CSS animation
    el.classList.add('pop');
    tone(n ? 440 : 880, 0.12, 'sine');
    countTimer = setTimeout(() => {
      if (n > 0) return countdown(n - 1);
      started = true;
      setState('playing');
      startLoop();
    }, n ? 700 : 400);
  }

  function start() {
    clearTimeout(countTimer);
    stopLoop();
    reset();
    setState('countdown');
    draw(0);
    if (document.activeElement instanceof HTMLButtonElement) document.activeElement.blur();
    // Bring board and controls into view on small screens.
    const sideways = matchMedia('(orientation: landscape) and (max-height: 560px)').matches;
    const touch = matchMedia('(pointer: coarse), (max-width: 760px)').matches;
    const target = touch && !sideways ? board : game;
    const top = target.getBoundingClientRect().top;
    const lowest = document.querySelector(sideways ? '#board' : touch ? '.dpad' : '.controls').getBoundingClientRect().bottom;
    if (lowest > innerHeight || top < 0) target.scrollIntoView({ block: 'start', behavior: 'smooth' });
    countdown(3);
  }

  function pause() {
    if (state !== 'playing' && state !== 'countdown') return;
    clearTimeout(countTimer);
    stopLoop();
    setState('paused');
    draw(performance.now());
  }

  function resume() {
    if (state !== 'paused') return;
    if (document.activeElement instanceof HTMLButtonElement) document.activeElement.blur();
    if (!started) { setState('countdown'); countdown(3); return; }
    setState('playing');
    startLoop();
  }

  function end(reason) {
    stopLoop();
    setState('over');
    $('overReason').textContent = reason;
    $('finalScore').textContent = score;
    $('finalBest').textContent = best;
    $('newBest').hidden = !(score > 0 && score >= best && score > startBest);
    tone(220, 0.2, 'sawtooth');
    tone(130, 0.35, 'sawtooth', 0.18);
  }

  function updateScores() {
    $('score').textContent = score;
    $('best').textContent = best;
    $('level').textContent = LEVELS[level].name;
  }

  /* ---------- Drawing ---------- */
  function resize() {
    const width = board.clientWidth;
    if (!width) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    size = width;
    canvas.width = canvas.height = Math.round(width * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    draw(performance.now());
  }

  function draw(now) {
    if (!size || !snake) return;
    const cell = size / GRID;
    ctx.clearRect(0, 0, size, size);

    ctx.strokeStyle = 'rgba(57,255,136,.09)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let i = 1; i < GRID; i++) {
      const p = Math.round(i * cell) + 0.5;
      ctx.moveTo(p, 0); ctx.lineTo(p, size);
      ctx.moveTo(0, p); ctx.lineTo(size, p);
    }
    ctx.stroke();

    if (food) {
      const pulse = 1 + Math.sin(now / 180) * 0.1;
      ctx.shadowColor = '#ff4f8b';
      ctx.shadowBlur = cell;
      ctx.fillStyle = '#ff4f8b';
      ctx.beginPath();
      ctx.arc((food.x + 0.5) * cell, (food.y + 0.5) * cell, cell * 0.34 * pulse, 0, Math.PI * 2);
      ctx.fill();
    }

    // Glide each segment from its previous cell to its current one.
    const t = state === 'playing' || state === 'paused' ? Math.min(accumulator / stepMs, 1) : 1;
    const points = snake.map((p, i) => {
      const from = previous[i] || previous[previous.length - 1];
      return { x: (from.x + (p.x - from.x) * t + 0.5) * cell, y: (from.y + (p.y - from.y) * t + 0.5) * cell };
    });

    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.shadowColor = '#39ff88';
    ctx.shadowBlur = cell * 0.8;
    ctx.strokeStyle = '#2be374';
    ctx.lineWidth = cell * 0.72;
    ctx.beginPath();
    ctx.moveTo(points[0].x, points[0].y);
    for (let i = 1; i < points.length; i++) {
      // Pass through the cell between two segments so corners stay square while gliding.
      const corner = previous[i - 1];
      if (corner) ctx.lineTo((corner.x + 0.5) * cell, (corner.y + 0.5) * cell);
      ctx.lineTo(points[i].x, points[i].y);
    }
    ctx.stroke();

    const head = points[0];
    ctx.fillStyle = '#8dffbd';
    ctx.beginPath();
    ctx.arc(head.x, head.y, cell * 0.44, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.fillStyle = '#04110a';
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.arc(head.x + dir.x * cell * 0.14 - dir.y * side * cell * 0.17, head.y + dir.y * cell * 0.14 + dir.x * side * cell * 0.17, cell * 0.08, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  /* ---------- Input ---------- */
  function newGame() {
    startBest = readBest();
    started = false;
    start();
  }

  function setLevel(name) {
    if (state !== 'ready' && state !== 'over') return;
    level = name;
    store.set('snakeLevel', level);
    levelButtons.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.level === level)));
    reset();
    setState('ready');
    draw(performance.now());
  }

  function toggleSound() {
    soundOn = !soundOn;
    store.set('snakeSound', soundOn ? 'on' : 'off');
    showSound();
    tone(660, 0.1, 'sine');
  }
  function showSound() {
    $('soundBtn').textContent = 'Sound: ' + (soundOn ? 'On' : 'Off');
    $('soundBtn').setAttribute('aria-pressed', String(soundOn));
  }

  const gameOnScreen = () => {
    const r = board.getBoundingClientRect();
    return r.bottom > 0 && r.top < innerHeight;
  };

  document.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const key = e.key.toLowerCase();
    const onControl = e.target instanceof Element && e.target.closest('button, a, summary, input, select, textarea');
    const direction = KEYS[key] || CODES[e.code];
    if (direction) {
      // Keep the page still once a game has begun; scroll normally otherwise.
      if (state !== 'ready' && gameOnScreen()) e.preventDefault();
      turn(direction);
      return;
    }
    if (key === ' ' || key === 'enter') {
      if (onControl) return; // let the focused button or link act normally
      if (state === 'ready' || state === 'over') {
        if (gameOnScreen()) { e.preventDefault(); if (!e.repeat) newGame(); }
        return;
      }
      if (key === ' ') { e.preventDefault(); if (!e.repeat) (state === 'paused' ? resume() : pause()); }
      return;
    }
    if (e.repeat) return;
    if (key === 'p') state === 'paused' ? resume() : pause();
    else if (key === 'r' && state !== 'ready') newGame();
    else if (key === 'm') toggleSound();
  });

  document.querySelectorAll('[data-dir]').forEach((button) => {
    button.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      button.classList.add('pressed');
      turn(button.dataset.dir);
    });
    ['pointerup', 'pointercancel', 'pointerleave'].forEach((type) => button.addEventListener(type, () => button.classList.remove('pressed')));
    // Keyboard or assistive-technology activation
    button.addEventListener('click', (e) => { if (e.detail === 0) turn(button.dataset.dir); });
    button.addEventListener('contextmenu', (e) => e.preventDefault());
  });

  // Swipe: turns as soon as the finger travels far enough, and can chain turns.
  let swipe = null;
  board.addEventListener('pointerdown', (e) => {
    if (state === 'playing' || state === 'countdown') swipe = { x: e.clientX, y: e.clientY, id: e.pointerId };
  });
  board.addEventListener('pointermove', (e) => {
    if (!swipe || e.pointerId !== swipe.id) return;
    const dx = e.clientX - swipe.x, dy = e.clientY - swipe.y;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < 24) return;
    turn(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up'));
    swipe.x = e.clientX;
    swipe.y = e.clientY;
  });
  ['pointerup', 'pointercancel'].forEach((type) => window.addEventListener(type, () => { swipe = null; }));
  board.addEventListener('touchmove', (e) => { if (board.classList.contains('active')) e.preventDefault(); }, { passive: false });

  ['startBtn', 'overlayStart', 'againBtn', 'restartBtn'].forEach((id) => $(id).addEventListener('click', newGame));
  $('pauseBtn').addEventListener('click', pause);
  ['resumeBtn', 'overlayResume'].forEach((id) => $(id).addEventListener('click', resume));
  $('soundBtn').addEventListener('click', toggleSound);
  levelButtons.forEach((b) => b.addEventListener('click', () => setLevel(b.dataset.level)));

  document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });
  window.addEventListener('blur', pause);
  if (window.ResizeObserver) new ResizeObserver(resize).observe(board);
  else window.addEventListener('resize', resize);

  showSound();
  setLevel(level);
  resize();
})();
