// ============================================================
//  ЭФФЕКТЫ (Canvas) + РЕТРОВЕЙВ-МУЗЫКА
// ============================================================

// ----- DOM-элементы, которые нужны эффектам -----
const canvas = document.getElementById('fx-canvas');
const ctx = canvas.getContext('2d');

const musicToggle = document.getElementById('music-toggle');
const musicLabel = document.getElementById('music-label');
const retroEq = document.getElementById('retro-eq');

let particles = [];
let rafId = null;
let flashAlpha = 0;
let flashColor = '#ffffff';
let screenShake = 0;

function resizeCanvas() {
  const dpr = window.devicePixelRatio || 1;
  canvas.width = window.innerWidth * dpr;
  canvas.height = window.innerHeight * dpr;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
resizeCanvas();
window.addEventListener('resize', resizeCanvas);

function rand(min, max) { return Math.random() * (max - min) + min; }

const ALL_NEON = ['#ff2bd6', '#00f0ff', '#39ff88', '#a6ff00', '#ff2e5b', '#b26bff', '#ffb300', '#00ffd5', '#ffffff'];

// ============================================================
//  ЧАСТИЦЫ
// ============================================================
function spawnFirework(x, y, colors = ALL_NEON, count = 90) {
  for (let i = 0; i < count; i++) {
    const angle = rand(0, Math.PI * 2);
    const speed = rand(1.5, 10);
    particles.push({
      x, y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      gravity: rand(0.04, 0.12),
      friction: rand(0.96, 0.99),
      life: 1,
      decay: rand(0.008, 0.025),
      size: rand(1.5, 5),
      color: colors[Math.floor(Math.random() * colors.length)],
      shape: 'circle'
    });
  }
}

function spawnRing(x, y, color = '#ff2e5b', speed = 7) {
  particles.push({
    x, y, vx: 0, vy: 0, gravity: 0,
    friction: 1, life: 1, decay: 0.035,
    size: 10, color, shape: 'ring',
    ringRadius: 0, ringSpeed: speed
  });
}

function spawnStars(x, y, count = 40) {
  for (let i = 0; i < count; i++) {
    const angle = rand(0, Math.PI * 2);
    const speed = rand(1, 6);
    particles.push({
      x, y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      gravity: 0.03,
      friction: 0.97,
      life: 1,
      decay: rand(0.01, 0.02),
      size: rand(3, 7),
      color: ALL_NEON[Math.floor(Math.random() * ALL_NEON.length)],
      shape: 'star',
      rotation: rand(0, Math.PI * 2),
      rotSpeed: rand(-0.2, 0.2)
    });
  }
}

function drawStar(c, cx, cy, spikes, outer, inner) {
  let rot = Math.PI / 2 * 3;
  let x = cx;
  let y = cy;
  const step = Math.PI / spikes;

  c.beginPath();
  c.moveTo(cx, cy - outer);
  for (let i = 0; i < spikes; i++) {
    x = cx + Math.cos(rot) * outer;
    y = cy + Math.sin(rot) * outer;
    c.lineTo(x, y);
    rot += step;
    x = cx + Math.cos(rot) * inner;
    y = cy + Math.sin(rot) * inner;
    c.lineTo(x, y);
    rot += step;
  }
  c.lineTo(cx, cy - outer);
  c.closePath();
  c.fill();
}

function spawnExpenseStorm(x, y) {
  spawnRing(x, y, '#ff2e5b', 8);
  spawnRing(x, y, '#ff7a92', 4);
  for (let i = 0; i < 120; i++) {
    particles.push({
      x: x + rand(-60, 60),
      y: y + rand(-30, 30),
      vx: rand(-5, 5),
      vy: rand(-4, 5),
      gravity: 0.3,
      friction: 0.98,
      life: 1,
      decay: rand(0.008, 0.02),
      size: rand(2, 6),
      color: Math.random() < 0.5 ? '#ff2e5b' : '#ff7a92',
      shape: 'circle'
    });
  }
  flashColor = '#ff2e5b';
  flashAlpha = 0.35;
  screenShake = 12;
}

// ============================================================
//  ЗАПУСК САЛЮТОВ
// ============================================================
function fireIncome(x, y) {
  spawnFirework(x, y, ALL_NEON, 120);
  spawnStars(x, y, 50);
  spawnRing(x, y, '#39ff88', 6);

  setTimeout(() => spawnFirework(x + rand(-80, 80), y - rand(20, 80), ALL_NEON, 90), 100);
  setTimeout(() => spawnFirework(x + rand(-120, 120), y - rand(0, 120), ALL_NEON, 80), 200);
  setTimeout(() => spawnFirework(x + rand(-150, 150), y - rand(-20, 100), ALL_NEON, 70), 320);

  setTimeout(() => spawnStars(x - 150, y - 80, 30), 150);
  setTimeout(() => spawnStars(x + 150, y - 80, 30), 250);

  flashColor = '#39ff88';
  flashAlpha = 0.4;
  screenShake = 10;

  startAnimation();
}

function fireExpense(x, y) {
  spawnExpenseStorm(x, y);
  startAnimation();

  const txForm = document.getElementById('tx-form');
  if (txForm) {
    txForm.classList.remove('shake');
    void txForm.offsetWidth;
    txForm.classList.add('shake');
  }
}

function fireMegaDonate() {
  const cx = window.innerWidth / 2;
  const cy = window.innerHeight / 2;
  for (let i = 0; i < 6; i++) {
    setTimeout(() => {
      spawnFirework(cx + rand(-300, 300), cy + rand(-200, 200), ALL_NEON, 120);
      spawnStars(cx + rand(-300, 300), cy + rand(-200, 200), 40);
    }, i * 120);
  }
  spawnRing(cx, cy, '#ffb300', 12);
  spawnRing(cx, cy, '#ff2bd6', 8);
  flashColor = '#ffb300';
  flashAlpha = 0.5;
  screenShake = 16;
  startAnimation();
}

// ============================================================
//  АНИМАЦИЯ CANVAS
// ============================================================
function animate() {
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  if (flashAlpha > 0) {
    ctx.save();
    ctx.globalAlpha = flashAlpha;
    ctx.fillStyle = flashColor;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.restore();
    flashAlpha *= 0.85;
    if (flashAlpha < 0.01) flashAlpha = 0;
  }

  if (screenShake > 0) {
    const dx = rand(-screenShake, screenShake);
    const dy = rand(-screenShake, screenShake);
    document.body.style.transform = `translate(${dx}px, ${dy}px)`;
    screenShake *= 0.9;
    if (screenShake < 0.5) {
      screenShake = 0;
      document.body.style.transform = '';
    }
  }

  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];

    if (p.shape === 'ring') {
      p.ringRadius += p.ringSpeed;
      p.life -= p.decay;
      if (p.life <= 0) { particles.splice(i, 1); continue; }
      ctx.save();
      ctx.globalAlpha = p.life;
      ctx.strokeStyle = p.color;
      ctx.lineWidth = 3;
      ctx.shadowColor = p.color;
      ctx.shadowBlur = 25;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.ringRadius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
      continue;
    }

    p.vx *= p.friction;
    p.vy *= p.friction;
    p.vy += p.gravity;
    p.x += p.vx;
    p.y += p.vy;
    p.life -= p.decay;

    if (p.life <= 0) { particles.splice(i, 1); continue; }

    if (p.shape === 'star') {
      p.rotation += p.rotSpeed;
      ctx.save();
      ctx.globalAlpha = Math.max(p.life, 0);
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rotation);
      ctx.fillStyle = p.color;
      ctx.shadowColor = p.color;
      ctx.shadowBlur = 18;
      drawStar(ctx, 0, 0, 5, p.size * p.life, p.size * p.life * 0.45);
      ctx.restore();
      continue;
    }

    ctx.save();
    ctx.globalAlpha = Math.max(p.life, 0);
    ctx.fillStyle = p.color;
    ctx.shadowColor = p.color;
    ctx.shadowBlur = 14;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size * p.life, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  if (particles.length > 0 || flashAlpha > 0 || screenShake > 0) {
    rafId = requestAnimationFrame(animate);
  } else {
    rafId = null;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
  }
}

function startAnimation() {
  if (!rafId) rafId = requestAnimationFrame(animate);
}

// ============================================================
//  РЕТРОВЕЙВ-МУЗЫКА (Web Audio API)
// ============================================================
let audioCtx = null;
let retroGain = null;
let retroTimer = null;
let retroStep = 0;
let retroWanted = true;

const retroScale = [220.00, 246.94, 277.18, 329.63, 369.99, 415.30, 440.00, 493.88];

function ensureAudio() {
  if (audioCtx) return;
  const AC = window.AudioContext || window.webkitAudioContext;
  audioCtx = new AC();
  retroGain = audioCtx.createGain();
  retroGain.gain.value = 0.0001;
  retroGain.connect(audioCtx.destination);
}

function playTone(freq, time, dur, type = 'sawtooth', vol = 0.12) {
  const osc = audioCtx.createOscillator();
  const g = audioCtx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, time);
  g.gain.setValueAtTime(0.0001, time);
  g.gain.exponentialRampToValueAtTime(vol, time + 0.02);
  g.gain.exponentialRampToValueAtTime(0.0001, time + dur);
  osc.connect(g);
  g.connect(retroGain);
  osc.start(time);
  osc.stop(time + dur + 0.05);
}

function playBass(freq, time, dur) {
  const osc = audioCtx.createOscillator();
  const g = audioCtx.createGain();
  osc.type = 'triangle';
  osc.frequency.setValueAtTime(freq, time);
  g.gain.setValueAtTime(0.0001, time);
  g.gain.exponentialRampToValueAtTime(0.18, time + 0.03);
  g.gain.exponentialRampToValueAtTime(0.0001, time + dur);
  osc.connect(g);
  g.connect(retroGain);
  osc.start(time);
  osc.stop(time + dur + 0.05);
}

function playHat(time, vol = 0.05) {
  const bufferSize = audioCtx.sampleRate * 0.05;
  const buffer = audioCtx.createBuffer(1, bufferSize, audioCtx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < bufferSize; i++) data[i] = Math.random() * 2 - 1;
  const noise = audioCtx.createBufferSource();
  noise.buffer = buffer;
  const g = audioCtx.createGain();
  g.gain.setValueAtTime(vol, time);
  g.gain.exponentialRampToValueAtTime(0.0001, time + 0.05);
  const filter = audioCtx.createBiquadFilter();
  filter.type = 'highpass';
  filter.frequency.value = 6000;
  noise.connect(filter);
  filter.connect(g);
  g.connect(retroGain);
  noise.start(time);
}

function retroTick() {
  if (!audioCtx || audioCtx.state !== 'running') return;

  const now = audioCtx.currentTime + 0.02;
  const stepDur = 0.16;
  const bassRoot = 55;

  if (retroStep % 4 === 0) playBass(bassRoot, now, stepDur * 3.5);
  if (retroStep % 8 === 4) playBass(bassRoot * 1.5, now, stepDur * 3);

  if (retroStep % 2 === 0) {
    const note = retroScale[retroStep % retroScale.length] * 2;
    playTone(note, now, stepDur * 1.4, 'square', 0.05);
  }
  if (retroStep % 8 === 3 || retroStep % 8 === 7) {
    const note = retroScale[(retroStep + 3) % retroScale.length] * 4;
    playTone(note, now, stepDur * 1.2, 'sawtooth', 0.04);
  }

  if (retroStep % 2 === 1) playHat(now, 0.03);

  retroStep++;
}

function startRetroMusic() {
  ensureAudio();
  if (audioCtx.state === 'suspended') audioCtx.resume();

  retroGain.gain.cancelScheduledValues(audioCtx.currentTime);
  retroGain.gain.setValueAtTime(Math.max(retroGain.gain.value, 0.0001), audioCtx.currentTime);
  retroGain.gain.exponentialRampToValueAtTime(0.5, audioCtx.currentTime + 0.8);

  if (retroTimer) clearInterval(retroTimer);
  retroTimer = setInterval(retroTick, 160);

  if (retroEq) retroEq.classList.remove('paused');
  if (musicToggle) {
    musicToggle.classList.remove('off');
    if (musicToggle.firstChild) musicToggle.firstChild.textContent = '🔊 ';
  }
  if (musicLabel) musicLabel.textContent = 'Ретровейв';
}

function stopRetroMusic() {
  if (retroTimer) {
    clearInterval(retroTimer);
    retroTimer = null;
  }
  if (audioCtx && retroGain) {
    retroGain.gain.cancelScheduledValues(audioCtx.currentTime);
    retroGain.gain.setValueAtTime(Math.max(retroGain.gain.value, 0.0001), audioCtx.currentTime);
    retroGain.gain.exponentialRampToValueAtTime(0.0001, audioCtx.currentTime + 0.5);
  }
  if (retroEq) retroEq.classList.add('paused');
  if (musicToggle) {
    musicToggle.classList.add('off');
    if (musicToggle.firstChild) musicToggle.firstChild.textContent = '🔇 ';
  }
  if (musicLabel) musicLabel.textContent = 'Звук выкл';
}

function fadeOutRetroMusic() {
  if (retroTimer) {
    clearInterval(retroTimer);
    retroTimer = null;
  }
  if (audioCtx && retroGain) {
    retroGain.gain.cancelScheduledValues(audioCtx.currentTime);
    retroGain.gain.setValueAtTime(Math.max(retroGain.gain.value, 0.0001), audioCtx.currentTime);
    retroGain.gain.exponentialRampToValueAtTime(0.0001, audioCtx.currentTime + 1.2);
  }
  if (retroEq) retroEq.classList.add('paused');
}

function tryStartMusicOnInteraction() {
  const authScreen = document.getElementById('auth-screen');
  if (!authScreen) return;
  if (!authScreen.classList.contains('hidden') && retroWanted && !retroTimer) {
    startRetroMusic();
  }
}

['click', 'keydown', 'focusin'].forEach(ev => {
  document.addEventListener(ev, tryStartMusicOnInteraction, { once: true });
});

if (musicToggle) {
  musicToggle.addEventListener('click', () => {
    if (retroWanted) {
      retroWanted = false;
      stopRetroMusic();
    } else {
      retroWanted = true;
      startRetroMusic();
    }
  });
}