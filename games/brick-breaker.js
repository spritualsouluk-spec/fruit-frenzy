(() => {
'use strict';
const $ = id => document.getElementById(id);
const cv = $('game'), g = cv.getContext('2d'), W = 480, H = 600, R = 7, PY = 565;
const DIFF = { easy:{sp:4,pw:110,lives:5}, medium:{sp:5,pw:88,lives:3}, hard:{sp:6,pw:70,lives:3} };
// . empty, 1-3 hits, B bonus, S special
const LEVELS = [
 ['11111111','11S11S11','1111B111','11111111'],
 ['...22...','..1SS1..','.11BB11.','11S11S11','22222222'],
 ['2S2..2S2','111..111','BB1..1BB','222..222','111SS111'],
 ['33333333','1S1B1B1S','2.2.2.2.','.2.2.2.2','S111111S'],
 ['3B3333B3','32222223','32S11S23','32222223','33333333','S.S..S.S']];
const POWERS = { life:'♥', wide:'↔', multi:'●', slow:'S', fire:'F' };
const NAMES = { life:'Extra life', wide:'Wide paddle', multi:'Multi-ball', slow:'Slow ball', fire:'Fireball' };
const store = {
  get(k){ try { return +localStorage.getItem(k) || 0; } catch { return 0; } },
  set(k,v){ try { localStorage.setItem(k,v); } catch {} }
};
let state = 'menu', resume = 'ready', d = DIFF.medium, score, lives, level = 0, best = store.get('bb_best'),
    bricks = [], balls = [], drops = [], bits = [], texts = [], px = W/2, fx = {}, shake = 0, age = 0, muted = false, ac;
const keys = {};

function beep(f, t = .08, type = 'square') {
  if (muted) return;
  try {
    ac = ac || new (window.AudioContext || window.webkitAudioContext)();
    ac.resume();
    const o = ac.createOscillator(), v = ac.createGain();
    o.type = type; o.frequency.value = f;
    v.gain.setValueAtTime(.06, ac.currentTime);
    v.gain.exponentialRampToValueAtTime(.001, ac.currentTime + t);
    o.connect(v).connect(ac.destination); o.start(); o.stop(ac.currentTime + t);
  } catch {}
}
const tune = notes => notes.forEach((f,i) => setTimeout(() => beep(f, .15, 'triangle'), i*110));
const paddleW = () => d.pw * (fx.wide > 0 ? 1.5 : 1);
const speed = () => Math.min(d.sp * (1 + level*.08) * (1 + Math.min(age/7200, .3)) * (fx.slow > 0 ? .7 : 1), 10);

function load() {
  const rows = LEVELS[level].slice();
  if (d === DIFF.hard) rows.push('22.22.22');
  bricks = [];
  rows.forEach((row,r) => [...row].forEach((c,i) => {
    if (c === '.') return;
    const hp = +c || 1;
    bricks.push({ x:8+i*58.25, y:50+r*26, w:54, h:20, hp, type:c, pts:c === 'B' ? 50 : hp*10 });
  }));
  serve();
}
function serve() {
  fx = {}; drops = []; age = 0; state = 'ready';
  balls = [{ x:px, y:PY-R-1, vx:0, vy:0 }];
}
function newGame() {
  d = DIFF[$('diff').value]; score = 0; level = 0; lives = d.lives; px = W/2; load();
}
function launch() {
  if (state !== 'ready') return;
  const a = (Math.random() - .5) * .8, b = balls[0];
  b.vx = Math.sin(a) * speed(); b.vy = -Math.cos(a) * speed(); state = 'play'; beep(440);
}
function show(title, msg, label, pick, again) {
  $('title').textContent = title; $('msg').textContent = msg; $('go').textContent = label;
  $('pick').hidden = !pick; $('again').hidden = !again; $('screen').hidden = false;
}
function save() {
  if (score > best) { best = score; store.set('bb_best', best); }
}
function pause() {
  if (state === 'paused') { state = resume; $('screen').hidden = true; }
  else if (state === 'play' || state === 'ready') {
    resume = state; state = 'paused'; show('Paused', '', 'Resume game', false, true);
  }
  $('pause').textContent = state === 'paused' ? 'Resume' : 'Pause';
}
function hit(b) {
  b.hp = fx.fire > 0 ? 0 : b.hp - 1;
  if (b.hp > 0) { beep(300); return; }
  score += b.pts; save(); beep(b.type === '1' ? 520 : 700);
  texts.push({ x:b.x+27, y:b.y+14, s:'+'+b.pts, t:40 });
  for (let i = 0; i < 10; i++) bits.push({ x:b.x+27, y:b.y+10, vx:Math.random()*6-3, vy:Math.random()*6-3, t:30, c:color(b) });
  if (b.type === 'S') {
    const list = Object.keys(POWERS);
    drops.push({ x:b.x+27, y:b.y+10, k:list[Math.random()*list.length|0] });
    shake = 8;
  }
}
function collect(k) {
  if (k === 'life') lives++;
  else if (k === 'multi') {
    if (!balls.length) return;
    const b = balls[0];
    [-.5,.5].forEach(a => { if (balls.length < 9) balls.push({ x:b.x, y:b.y, vx:b.vx*Math.cos(a)-b.vy*Math.sin(a), vy:b.vx*Math.sin(a)+b.vy*Math.cos(a) }); });
  } else fx[k] = 600;
  $('power').textContent = NAMES[k] + ' activated'; tune([660,880]);
}
const touching = (b,r) => (b.x - Math.max(r.x, Math.min(b.x, r.x+r.w)))**2 + (b.y - Math.max(r.y, Math.min(b.y, r.y+r.h)))**2 < R*R;

function moveBall(b) {
  // keep the set speed and never let the ball travel almost flat
  const s = speed(), m = Math.hypot(b.vx, b.vy) || 1;
  b.vx *= s/m; b.vy *= s/m;
  if (Math.abs(b.vy) < s*.25) { b.vy = (b.vy < 0 ? -1 : 1) * s*.25; b.vx = Math.sign(b.vx) * Math.sqrt(s*s - b.vy*b.vy); }
  const steps = Math.ceil(s/3);
  for (let i = 0; i < steps; i++) {
    for (const axis of ['x','y']) {
      const v = 'v' + axis;
      b[axis] += b[v] / steps;
      const list = bricks.filter(r => r.hp > 0 && touching(b,r));
      if (!list.length) continue;
      if (fx.fire > 0) list.forEach(hit);
      else { b[axis] -= b[v] / steps; b[v] *= -1; hit(list[0]); }
    }
    if (b.x < R) { b.x = R; b.vx = Math.abs(b.vx); }
    if (b.x > W-R) { b.x = W-R; b.vx = -Math.abs(b.vx); }
    if (b.y < R) { b.y = R; b.vy = Math.abs(b.vy); }
    const w = paddleW();
    if (b.vy > 0 && touching(b, { x:px-w/2, y:PY, w, h:12 }) && b.y <= PY+4) {
      const a = Math.max(-1, Math.min(1, (b.x-px)/(w/2))) * 1.1;
      b.vx = Math.sin(a)*s; b.vy = -Math.cos(a)*s; b.y = PY-R-1; beep(240);
    }
  }
}
function update() {
  if (state !== 'ready' && state !== 'play') return;
  const dir = (keys.ArrowRight || keys.d || keys.right ? 1 : 0) - (keys.ArrowLeft || keys.a || keys.left ? 1 : 0);
  px = Math.max(paddleW()/2, Math.min(W - paddleW()/2, px + dir*8));
  if (state === 'ready') { balls[0].x = px; return; }
  age++;
  for (const k in fx) if (fx[k] > 0 && --fx[k] === 0) $('power').textContent = '';
  balls.forEach(moveBall);
  balls = balls.filter(b => b.y < H+R);
  drops.forEach(p => {
    p.y += 2.5;
    if (p.y > PY-8 && p.y < PY+16 && Math.abs(p.x-px) < paddleW()/2+10) { p.gone = true; collect(p.k); }
  });
  drops = drops.filter(p => !p.gone && p.y < H);
  bricks = bricks.filter(b => b.hp > 0);
  if (!bricks.length) {
    save(); store.set('bb_level', Math.max(store.get('bb_level'), level+1));
    const last = level === LEVELS.length-1;
    state = last ? 'won' : 'clear'; tune([523,659,784,1047]);
    show('Congratulations!', `Level ${level+1} complete. Score: ${score}. Best: ${best}`, last ? 'Play again' : 'Next level', last, !last);
  } else if (!balls.length) {
    lives--; shake = 14; beep(110, .4, 'sawtooth'); $('power').textContent = '';
    if (lives > 0) serve();
    else {
      state = 'over'; save(); tune([300,220,150]);
      show('Game over', `Score: ${score}. Best: ${best}. Level reached: ${level+1}`, 'Play again', true, false);
    }
  }
}
const color = b => b.type === 'B' ? '#ffd83d' : b.type === 'S' ? '#e65cff' : ['#31d9ff','#ff9d2e','#ff3d6e'][b.hp-1] || '#31d9ff';
function box(x,y,w,h,c) { g.fillStyle = g.shadowColor = c; g.shadowBlur = 10; g.fillRect(x,y,w,h); }
function draw() {
  g.save(); g.shadowBlur = 0; g.clearRect(0,0,W,H);
  if (shake > .5) { g.translate((Math.random()-.5)*shake, (Math.random()-.5)*shake); shake *= .85; }
  g.textAlign = 'center'; g.font = 'bold 14px system-ui';
  bricks.forEach(b => {
    box(b.x,b.y,b.w,b.h,color(b));
    if (b.type === 'S' || b.type === 'B') { g.shadowBlur = 0; g.fillStyle = '#000'; g.fillText(b.type === 'S' ? '★' : '50', b.x+27, b.y+15); }
  });
  const w = paddleW(), grad = g.createLinearGradient(px-w/2,0,px+w/2,0);
  grad.addColorStop(0,'#ff3dcb'); grad.addColorStop(1,'#31d9ff');
  g.shadowColor = '#a7f'; g.fillStyle = grad; g.fillRect(px-w/2,PY,w,12);
  balls.forEach(b => {
    const c = fx.fire > 0 ? '#ff6a00' : '#fff';
    for (let i = 3; i >= 0; i--) {
      g.globalAlpha = 1 - i*.27; g.fillStyle = g.shadowColor = c;
      g.beginPath(); g.arc(b.x-b.vx*i*1.4, b.y-b.vy*i*1.4, R-i, 0, 7); g.fill();
    }
    g.globalAlpha = 1;
  });
  drops.forEach(p => { box(p.x-12,p.y-10,24,20,'#7fff6a'); g.fillStyle = '#000'; g.fillText(POWERS[p.k], p.x, p.y+5); });
  bits.forEach(p => { p.x += p.vx; p.y += p.vy; p.t--; box(p.x,p.y,3,3,p.c); });
  texts.forEach(p => { p.y -= .7; p.t--; g.fillStyle = '#fff'; g.fillText(p.s, p.x, p.y); });
  bits = bits.filter(p => p.t > 0); texts = texts.filter(p => p.t > 0);
  g.restore();
  $('score').textContent = score || 0; $('best').textContent = best;
  $('lives').textContent = lives ?? 3; $('level').textContent = level+1;
  $('speed').textContent = d ? (speed()/5).toFixed(1)+'x' : '1.0x';
  const done = store.get('bb_level'); $('done').textContent = done ? `Highest level completed: ${done}` : '';
}
let last = 0, acc = 0;
function loop(t) {
  acc += Math.min(t - last, 100); last = t;
  while (acc >= 1000/60) { update(); acc -= 1000/60; } // same speed on any screen
  draw(); requestAnimationFrame(loop);
}
$('go').onclick = () => {
  if (state === 'paused') return pause();
  if (state === 'clear') { level++; load(); } else newGame();
  $('screen').hidden = true; launch();
  // bring the board and controls into view when they are below the fold
  if ($('sound').getBoundingClientRect().bottom > innerHeight || cv.getBoundingClientRect().top < 0) cv.parentElement.scrollIntoView({ block: 'start' });
};
$('again').onclick = $('restart').onclick = () => { newGame(); $('screen').hidden = true; $('pause').textContent = 'Pause'; };
$('pause').onclick = pause;
$('sound').onclick = e => { muted = !muted; e.target.textContent = muted ? 'Sound off' : 'Sound on'; };
$('reset').onclick = () => { if (confirm('Reset your high score?')) { best = 0; store.set('bb_best', 0); } };
document.querySelectorAll('button').forEach(b => b.addEventListener('pointerup', () => b.blur()));
['left','right'].forEach(k => {
  const el = $(k);
  el.onpointerdown = () => keys[k] = true;
  el.onpointerup = el.onpointerleave = el.onpointercancel = () => keys[k] = false;
  el.oncontextmenu = e => e.preventDefault();
});
function point(e) {
  if (state !== 'play' && state !== 'ready') return;
  const r = cv.getBoundingClientRect();
  px = Math.max(paddleW()/2, Math.min(W - paddleW()/2, (e.clientX - r.left) * W / r.width));
}
cv.onpointermove = point;
cv.onpointerdown = e => { cv.setPointerCapture(e.pointerId); point(e); };
cv.onpointerup = launch;
addEventListener('keydown', e => {
  if (e.target.tagName === 'SELECT') return;
  const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
  if (k === ' ' && state !== 'ready' && state !== 'play') return;
  if ([' ','ArrowLeft','ArrowRight'].includes(k)) e.preventDefault();
  keys[k] = true;
  if (k === ' ') launch();
  if (k === 'p' || k === 'Escape') pause();
});
addEventListener('keyup', e => keys[e.key.length === 1 ? e.key.toLowerCase() : e.key] = false);
addEventListener('blur', () => { for (const k in keys) keys[k] = false; if (state === 'play') pause(); });
requestAnimationFrame(t => { last = t; loop(t); });
})();
