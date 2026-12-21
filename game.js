(() => {
  'use strict';
  const canvas = document.getElementById('gameCanvas');
  const ctx = canvas.getContext('2d');
  const $ = (id) => document.getElementById(id);
  const scoreEl = $('score'), timerEl = $('timer'), bestEl = $('best');
  const overlay = $('overlay'), startBtn = $('startBtn'), pauseBtn = $('pauseBtn'), restartBtn = $('restartBtn');
  const pauseChip = $('pauseChip'), soundBtn = $('soundBtn'), soundIcon = $('soundIcon');
  const comboPop = $('comboPop'), comboHud = $('comboHud');
  const GAME_SECONDS = 60;
  const fruitTypes = [
    {name:'watermelon',color:'#fa5572',light:'#ff9a9c',leaf:'#7be08a'},
    {name:'orange',color:'#ff9c36',light:'#ffd16c',leaf:'#7bd77d'},
    {name:'lime',color:'#a6dc4d',light:'#d7f47b',leaf:'#4cae68'},
    {name:'blueberry',color:'#7b8ff2',light:'#b9c5ff',leaf:'#d7e1ff'},
    {name:'peach',color:'#ff8b70',light:'#ffc18b',leaf:'#7bd77d'},
    {name:'plum',color:'#a77ce8',light:'#d3aaff',leaf:'#7bd77d'}
  ];
  let width = 0, height = 0, dpr = 1, state = 'ready', score = 0, best = 0, timeLeft = GAME_SECONDS;
  let objects = [], particles = [], trail = [], lastFrame = 0, spawnClock = 0, elapsed = 0;
  let pointerDown = false, lastSliceAt = 0, combo = 1, comboWindow = 0, soundOn = true, audioCtx = null;
  try { best = Number(localStorage.getItem('fruitFrenzyBest') || 0) || 0; } catch (_) { best = 0; }
  bestEl.textContent = format(best);

  function format(n) { return String(Math.max(0, Math.floor(n))).padStart(4, '0'); }
  function resize() {
    const rect = canvas.getBoundingClientRect();
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    width = Math.max(1, rect.width); height = Math.max(1, rect.height);
    canvas.width = Math.round(width * dpr); canvas.height = Math.round(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  const resizeObserver = new ResizeObserver(resize); resizeObserver.observe(canvas); resize();

  function unlockAudio() {
    if (!soundOn) return;
    try { if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)(); if (audioCtx.state === 'suspended') audioCtx.resume(); } catch (_) { audioCtx = null; }
  }
  function tone(freq, duration, type='sine', volume=.045, slide=0) {
    if (!soundOn || !audioCtx) return;
    try {
      const osc = audioCtx.createOscillator(), gain = audioCtx.createGain();
      osc.type = type; osc.frequency.setValueAtTime(freq, audioCtx.currentTime);
      if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(40, freq + slide), audioCtx.currentTime + duration);
      gain.gain.setValueAtTime(volume, audioCtx.currentTime); gain.gain.exponentialRampToValueAtTime(.001, audioCtx.currentTime + duration);
      osc.connect(gain); gain.connect(audioCtx.destination); osc.start(); osc.stop(audioCtx.currentTime + duration);
    } catch (_) { /* Audio is optional; gameplay continues silently. */ }
  }
  function updateScore() { scoreEl.textContent = format(score); }
  function setTime() { timerEl.innerHTML = `${Math.ceil(timeLeft)}<span>s</span>`; }
  function showOverlay(tag, title, text, emoji, buttonText='PLAY AGAIN') {
    $('overlayTag').textContent = tag; $('overlayTitle').textContent = title;
    $('overlayText').textContent = text; $('overlayEmoji').textContent = emoji;
    startBtn.innerHTML = `${buttonText} <span>→</span>`; overlay.classList.remove('hidden');
  }
  function startGame() {
    unlockAudio(); score = 0; timeLeft = GAME_SECONDS; elapsed = 0; spawnClock = 0;
    objects = []; particles = []; trail = []; combo = 1; comboWindow = 0;
    state = 'playing'; pointerDown = false; pauseBtn.disabled = false; pauseBtn.innerHTML = '<span>Ⅱ</span> PAUSE';
    pauseChip.hidden = true; overlay.classList.add('hidden'); updateScore(); setTime(); tone(520,.08,'triangle');
    lastFrame = performance.now(); requestAnimationFrame(loop);
  }
  function pauseGame() {
    if (state === 'playing') { state = 'paused'; pointerDown = false; pauseBtn.innerHTML = '<span>▶</span> RESUME'; pauseChip.hidden = false; }
    else if (state === 'paused') { state = 'playing'; pauseBtn.innerHTML = '<span>Ⅱ</span> PAUSE'; pauseChip.hidden = true; lastFrame = performance.now(); requestAnimationFrame(loop); }
  }
  function endGame(reason='TIME UP') {
    if (state !== 'playing') return;
    state = 'over'; pointerDown = false; pauseBtn.disabled = true; pauseChip.hidden = true;
    const isBest = score > best;
    if (isBest) { best = score; bestEl.textContent = format(best); try { localStorage.setItem('fruitFrenzyBest', String(best)); } catch (_) {} }
    showOverlay(isBest ? 'NEW PERSONAL BEST' : reason, isBest ? 'Fresh record!' : 'Nice slicing!', `You scored ${score} points. ${isBest ? 'That is your new high score — amazing work!' : 'Ready to jump back in and beat your best?'}`, isBest ? '🏆' : '🍍', 'PLAY AGAIN');
    tone(isBest ? 760 : 330,.22,'triangle',.06);
  }
  function spawn() {
    const bomb = Math.random() < .13;
    const r = bomb ? rand(18,23) : rand(19,27);
    const x = rand(r+12, width-r-12), y = height + r + 12;
    const targetX = rand(width*.16, width*.84);
    const vx = (targetX-x) * rand(.45,.85) / 1.2;
    const vy = -rand(height*.95, height*1.23);
    objects.push({x,y,vx,vy,r,rotation:rand(-.6,.6),spin:rand(-2.2,2.2),type:bomb?'bomb':'fruit',fruit:fruitTypes[Math.floor(Math.random()*fruitTypes.length)],sliced:false,age:0});
  }
  function rand(a,b) { return a + Math.random()*(b-a); }
  function addParticles(x,y,color,count=12) {
    for(let i=0;i<count;i++){const a=rand(0,Math.PI*2),s=rand(55,230);particles.push({x,y,vx:Math.cos(a)*s,vy:Math.sin(a)*s-rand(15,65),life:rand(.35,.7),max:.7,size:rand(2,5),color});}
  }
  function hitTest(x1,y1,x2,y2,o) {
    const dx=x2-x1,dy=y2-y1,len2=dx*dx+dy*dy;
    const t=len2 ? Math.max(0,Math.min(1,((o.x-x1)*dx+(o.y-y1)*dy)/len2)) : 0;
    const px=x1+t*dx,py=y1+t*dy; return Math.hypot(o.x-px,o.y-py) < o.r+7;
  }
  function sliceSegment(a,b) {
    if (state !== 'playing') return;
    const now = performance.now(); let slicedCount = 0;
    for (const o of objects) {
      if (o.sliced || !hitTest(a.x,a.y,b.x,b.y,o)) continue;
      o.sliced = true;
      if (o.type === 'bomb') { addParticles(o.x,o.y,'#ff7086',24); tone(95,.35,'sawtooth',.08,-40); endGame('BOMB HIT'); return; }
      slicedCount++; addParticles(o.x,o.y,o.fruit.color,14); tone(440 + Math.random()*260,.09,'sine',.035,160);
    }
    if (slicedCount) {
      if (now-lastSliceAt < 950) combo = Math.min(combo+ slicedCount, 8); else combo = slicedCount;
      comboWindow = 1.05; lastSliceAt = now;
      const gained = slicedCount*10 + Math.max(0,slicedCount-1)*5 + (slicedCount>1 ? (combo-1)*2 : 0);
      score += gained; updateScore(); comboHud.textContent = `COMBO ×${combo}`;
      if (slicedCount > 1 || combo > 1) { comboPop.textContent = `${combo}× COMBO  +${gained}`; comboPop.classList.remove('show'); void comboPop.offsetWidth; comboPop.classList.add('show'); }
    }
  }
  function pointFromEvent(e) { const r=canvas.getBoundingClientRect(); return {x:e.clientX-r.left,y:e.clientY-r.top}; }
  canvas.addEventListener('pointerdown',e=>{if(state!=='playing')return; pointerDown=true; canvas.setPointerCapture(e.pointerId); const p=pointFromEvent(e); trail=[{...p,life:.18}];});
  canvas.addEventListener('pointermove',e=>{if(!pointerDown||state!=='playing')return; const p=pointFromEvent(e),prev=trail[trail.length-1]; if(prev){sliceSegment(prev,p); } trail.push({...p,life:.2}); if(trail.length>12)trail.shift();});
  const release=()=>{pointerDown=false;}; canvas.addEventListener('pointerup',release); canvas.addEventListener('pointercancel',release); canvas.addEventListener('lostpointercapture',release);
  // Only the playfield suppresses touch scrolling; the rest of the page remains navigable.
  canvas.addEventListener('touchmove',e=>{if(pointerDown)e.preventDefault();},{passive:false});
  startBtn.addEventListener('click',startGame); restartBtn.addEventListener('click',()=>{unlockAudio();startGame();}); pauseBtn.addEventListener('click',pauseGame);
  soundBtn.addEventListener('click',()=>{soundOn=!soundOn;soundIcon.textContent=soundOn?'♫':'♪̸';soundBtn.setAttribute('aria-label',soundOn?'Turn sound off':'Turn sound on');if(soundOn){unlockAudio();tone(600,.08);} });
  document.addEventListener('keydown',e=>{if(e.code==='Space'){e.preventDefault();if(state==='ready'||state==='over')startGame();else pauseGame();}if(e.key.toLowerCase()==='r')startGame();if(e.key.toLowerCase()==='m')soundBtn.click();});
  document.addEventListener('visibilitychange',()=>{if(document.hidden&&state==='playing')pauseGame();});

  function drawFruit(o) {
    ctx.save();ctx.translate(o.x,o.y);ctx.rotate(o.rotation);const r=o.r;
    if(o.type==='bomb'){
      ctx.fillStyle='#202633';ctx.beginPath();ctx.arc(0,2,r,0,Math.PI*2);ctx.fill();ctx.strokeStyle='#586176';ctx.lineWidth=2;ctx.stroke();
      ctx.fillStyle='#ff7789';ctx.beginPath();ctx.moveTo(3,-r+2);ctx.quadraticCurveTo(r*.45,-r-12,r*.72,-r-14);ctx.strokeStyle='#d4a06c';ctx.lineWidth=4;ctx.stroke();ctx.fill();
      ctx.fillStyle='#ffb66f';ctx.beginPath();ctx.arc(r*.73,-r-14,3,0,Math.PI*2);ctx.fill();
      ctx.fillStyle='#e9edf7';ctx.font=`bold ${r*.65}px sans-serif`;ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText('✦',0,3);
    } else {
      const f=o.fruit;const g=ctx.createRadialGradient(-r*.35,-r*.45,2,0,0,r*1.2);g.addColorStop(0,f.light);g.addColorStop(.55,f.color);g.addColorStop(1,shade(f.color,-25));
      ctx.fillStyle=g;ctx.beginPath();ctx.arc(0,0,r,0,Math.PI*2);ctx.fill();
      ctx.strokeStyle='rgba(255,255,255,.2)';ctx.lineWidth=1.5;ctx.stroke();
      ctx.fillStyle='rgba(255,255,255,.32)';ctx.beginPath();ctx.ellipse(-r*.3,-r*.38,r*.19,r*.09,-.6,0,Math.PI*2);ctx.fill();
      if(f.name==='watermelon'){ctx.strokeStyle='#bce86a';ctx.lineWidth=2;for(let i=-1;i<=1;i++){ctx.beginPath();ctx.moveTo(i*r*.38,-r*.72);ctx.quadraticCurveTo(i*r*.2,0,i*r*.38,r*.72);ctx.stroke();}}
      if(f.name==='orange'||f.name==='lime'){ctx.strokeStyle='rgba(255,255,255,.25)';ctx.lineWidth=1;for(let i=0;i<7;i++){let a=i*Math.PI/3.5;ctx.beginPath();ctx.moveTo(0,0);ctx.lineTo(Math.cos(a)*r*.8,Math.sin(a)*r*.8);ctx.stroke();}}
      ctx.strokeStyle='#6a9e54';ctx.lineWidth=3;ctx.beginPath();ctx.moveTo(0,-r*.83);ctx.quadraticCurveTo(4,-r*1.12,9,-r*1.05);ctx.stroke();ctx.fillStyle=f.leaf;ctx.beginPath();ctx.ellipse(9,-r*1.02,7,3,-.45,0,Math.PI*2);ctx.fill();
    }
    ctx.restore();
  }
  function shade(hex,amt){const n=parseInt(hex.slice(1),16);const r=Math.max(0,Math.min(255,(n>>16)+amt)),g=Math.max(0,Math.min(255,((n>>8)&255)+amt)),b=Math.max(0,Math.min(255,(n&255)+amt));return `rgb(${r},${g},${b})`;}
  function draw() {
    ctx.clearRect(0,0,width,height);
    for(const o of objects)if(!o.sliced)drawFruit(o);
    for(const p of particles){ctx.globalAlpha=Math.max(0,p.life/p.max);ctx.fillStyle=p.color;ctx.beginPath();ctx.arc(p.x,p.y,p.size,0,Math.PI*2);ctx.fill();}ctx.globalAlpha=1;
    if(trail.length>1){ctx.save();ctx.lineCap='round';ctx.lineJoin='round';ctx.shadowColor='#d9ff9a';ctx.shadowBlur=17;ctx.strokeStyle='rgba(218,255,165,.9)';ctx.lineWidth=4;ctx.beginPath();ctx.moveTo(trail[0].x,trail[0].y);for(let i=1;i<trail.length;i++){ctx.globalAlpha=i/trail.length;ctx.lineTo(trail[i].x,trail[i].y);}ctx.stroke();ctx.restore();}
  }
  function loop(now) {
    if(state!=='playing')return;
    const dt=Math.min(.035,Math.max(0,(now-lastFrame)/1000));lastFrame=now;elapsed+=dt;timeLeft=Math.max(0,GAME_SECONDS-elapsed);setTime();
    spawnClock+=dt;const interval=Math.max(.42,.95-elapsed*.006);
    if(spawnClock>interval){spawnClock=0;spawn();if(Math.random()<.23)spawn();}
    for(const o of objects){if(o.sliced)continue;o.age+=dt;o.x+=o.vx*dt;o.y+=o.vy*dt;o.vy+=590*dt;o.rotation+=o.spin*dt;}
    objects=objects.filter(o=>!o.sliced && o.y<height+o.r+35);
    for(const p of particles){p.life-=dt;p.x+=p.vx*dt;p.y+=p.vy*dt;p.vy+=380*dt;p.vx*=.99;}
    particles=particles.filter(p=>p.life>0);for(const t of trail)t.life-=dt;trail=trail.filter(t=>t.life>0);
    if(comboWindow>0){comboWindow-=dt;if(comboWindow<=0){combo=1;comboHud.textContent='COMBO ×1';}}
    draw();if(timeLeft<=0){draw();endGame();return;}requestAnimationFrame(loop);
  }
  // Idle scene gives the first-time overlay a little life without starting the clock.
  function idleLoop(now){if(state!=='ready')return;ctx.clearRect(0,0,width,height);const t=now/1000;for(let i=0;i<4;i++){const x=width*(.17+i*.22)+Math.sin(t*.8+i)*13,y=height*.72+Math.sin(t*1.1+i*1.5)*12;drawFruit({x,y,r:18,rotation:Math.sin(t+i)*.2,type:'fruit',fruit:fruitTypes[i]});}requestAnimationFrame(idleLoop);}
  requestAnimationFrame(idleLoop);
})();
