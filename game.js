const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');

const ui = {
  score: document.getElementById('score'),
  kills: document.getElementById('kills'),
  time: document.getElementById('time'),
  hpBar: document.getElementById('hpBar'),
  hpText: document.getElementById('hpText'),
  slowBar: document.getElementById('slowBar'),
  slowText: document.getElementById('slowText'),
  startOverlay: document.getElementById('overlayStart'),
  gameOverOverlay: document.getElementById('overlayGameOver'),
  finalScore: document.getElementById('finalScore'),
  finalKills: document.getElementById('finalKills'),
  finalTime: document.getElementById('finalTime'),
  bestScore: document.getElementById('bestScore'),
  startButton: document.getElementById('startButton'),
  restartButton: document.getElementById('restartButton'),
  movePad: document.getElementById('movePad'),
  moveKnob: document.getElementById('moveKnob'),
  shootButton: document.getElementById('shootButton'),
  slowButton: document.getElementById('slowButton'),
};

const DPR_LIMIT = 2;
const WORLD = { width: 0, height: 0, dpr: 1 };
const TWO_PI = Math.PI * 2;
const STORAGE_KEY = 'night-game-best-score';

const input = {
  moveX: 0,
  moveY: 0,
  movePointerId: null,
  shootPressed: false,
  slowPressed: false,
  aimX: 0,
  aimY: 0,
  pointerAim: false,
};

const state = {
  phase: 'menu',
  time: 0,
  elapsed: 0,
  score: 0,
  kills: 0,
  bestScore: Number(localStorage.getItem(STORAGE_KEY) || 0),
  slowVignette: 0,
  flash: 0,
  hitStop: 0,
  spawnClock: 0,
  difficultyClock: 0,
  wave: 1,
  cameraShake: 0,
  lastTime: performance.now(),
  player: null,
  bullets: [],
  enemies: [],
  particles: [],
  trails: [],
};

function resize() {
  const dpr = Math.min(window.devicePixelRatio || 1, DPR_LIMIT);
  WORLD.width = window.innerWidth;
  WORLD.height = window.innerHeight;
  WORLD.dpr = dpr;
  canvas.width = Math.floor(WORLD.width * dpr);
  canvas.height = Math.floor(WORLD.height * dpr);
  canvas.style.width = `${WORLD.width}px`;
  canvas.style.height = `${WORLD.height}px`;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
window.addEventListener('resize', resize);
resize();

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}
function lerp(a, b, t) {
  return a + (b - a) * t;
}
function rand(min, max) {
  return Math.random() * (max - min) + min;
}
function dist(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}
function angleTo(ax, ay, bx, by) {
  return Math.atan2(by - ay, bx - ax);
}
function normalize(x, y) {
  const mag = Math.hypot(x, y) || 1;
  return { x: x / mag, y: y / mag, mag };
}
function formatTime(sec) {
  return sec.toFixed(1);
}

function makePlayer() {
  return {
    x: WORLD.width / 2,
    y: WORLD.height / 2,
    radius: 16,
    speed: 275,
    hp: 100,
    maxHp: 100,
    fireCooldown: 0,
    invuln: 0,
    facing: 0,
    chrono: 100,
    chronoMax: 100,
    chronoDrain: 34,
    chronoRegen: 18,
    isSlowActive: false,
    touchAimAngle: 0,
  };
}

function resetGame() {
  state.phase = 'playing';
  state.time = 0;
  state.elapsed = 0;
  state.score = 0;
  state.kills = 0;
  state.slowVignette = 0;
  state.flash = 0;
  state.hitStop = 0;
  state.spawnClock = 0;
  state.difficultyClock = 0;
  state.wave = 1;
  state.cameraShake = 0;
  state.bullets = [];
  state.enemies = [];
  state.particles = [];
  state.trails = [];
  state.player = makePlayer();
  ui.startOverlay.classList.remove('active');
  ui.gameOverOverlay.classList.remove('active');
  input.shootPressed = false;
  input.slowPressed = false;
  updateMoveKnob(0, 0);
  updateUI();
}

function gameOver() {
  state.phase = 'gameover';
  ui.finalScore.textContent = Math.floor(state.score);
  ui.finalKills.textContent = state.kills;
  ui.finalTime.textContent = `${formatTime(state.time)}s`;
  if (state.score > state.bestScore) {
    state.bestScore = Math.floor(state.score);
    localStorage.setItem(STORAGE_KEY, String(state.bestScore));
  }
  ui.bestScore.textContent = state.bestScore;
  ui.finalScore.textContent = Math.floor(state.score);
  ui.gameOverOverlay.classList.add('active');
}

function updateUI() {
  const p = state.player;
  ui.score.textContent = Math.floor(state.score);
  ui.kills.textContent = state.kills;
  ui.time.textContent = formatTime(state.time);
  ui.hpBar.style.width = `${clamp((p.hp / p.maxHp) * 100, 0, 100)}%`;
  ui.hpText.textContent = `${Math.ceil(Math.max(0, p.hp))} / ${p.maxHp}`;
  ui.slowBar.style.width = `${clamp((p.chrono / p.chronoMax) * 100, 0, 100)}%`;
  ui.slowText.textContent = `${Math.round(clamp((p.chrono / p.chronoMax) * 100, 0, 100))}%`;
}

function spawnEnemy() {
  const margin = 60;
  const side = Math.floor(Math.random() * 4);
  let x = 0;
  let y = 0;
  if (side === 0) {
    x = rand(-margin, WORLD.width + margin);
    y = -margin;
  } else if (side === 1) {
    x = WORLD.width + margin;
    y = rand(-margin, WORLD.height + margin);
  } else if (side === 2) {
    x = rand(-margin, WORLD.width + margin);
    y = WORLD.height + margin;
  } else {
    x = -margin;
    y = rand(-margin, WORLD.height + margin);
  }

  const tierRoll = Math.random();
  let type = 'drone';
  if (state.time > 18 && tierRoll > 0.75) type = 'hunter';
  if (state.time > 35 && tierRoll > 0.9) type = 'tank';

  const definitions = {
    drone: { radius: 12, speed: rand(78, 118) + state.time * 1.5, hp: 18 + state.time * 0.5, color: '#ff4fd8', score: 12 },
    hunter: { radius: 14, speed: rand(120, 168) + state.time * 1.7, hp: 28 + state.time * 0.65, color: '#59f0ff', score: 22 },
    tank: { radius: 19, speed: rand(56, 82) + state.time * 1.1, hp: 70 + state.time * 1.1, color: '#8b5cf6', score: 45 },
  };
  const def = definitions[type];

  state.enemies.push({
    type,
    x,
    y,
    radius: def.radius,
    speed: def.speed,
    hp: def.hp,
    maxHp: def.hp,
    color: def.color,
    score: def.score,
    attackCooldown: rand(0.2, 0.9),
    hitFlash: 0,
    wobble: rand(0, TWO_PI),
  });
}

function shootBullet(angle) {
  const p = state.player;
  const speed = 580;
  const spread = rand(-0.07, 0.07);
  const a = angle + spread;
  state.bullets.push({
    x: p.x + Math.cos(a) * (p.radius + 8),
    y: p.y + Math.sin(a) * (p.radius + 8),
    vx: Math.cos(a) * speed,
    vy: Math.sin(a) * speed,
    life: 1.05,
    radius: 4,
  });
  p.fireCooldown = p.isSlowActive ? 0.12 : 0.085;
  p.facing = angle;
  state.cameraShake = Math.max(state.cameraShake, 5);
  for (let i = 0; i < 4; i += 1) {
    state.particles.push({
      x: p.x + Math.cos(angle) * (p.radius + 10),
      y: p.y + Math.sin(angle) * (p.radius + 10),
      vx: Math.cos(a) * rand(40, 120) + rand(-20, 20),
      vy: Math.sin(a) * rand(40, 120) + rand(-20, 20),
      life: rand(0.1, 0.22),
      size: rand(2, 5),
      color: '#ffdd66',
    });
  }
}

function createExplosion(x, y, color, count = 12) {
  for (let i = 0; i < count; i += 1) {
    const a = rand(0, TWO_PI);
    const speed = rand(40, 180);
    state.particles.push({
      x,
      y,
      vx: Math.cos(a) * speed,
      vy: Math.sin(a) * speed,
      life: rand(0.2, 0.55),
      size: rand(2, 6),
      color,
    });
  }
}

function findNearestEnemy() {
  const p = state.player;
  let nearest = null;
  let nearestD = Infinity;
  for (const enemy of state.enemies) {
    const d = dist(p.x, p.y, enemy.x, enemy.y);
    if (d < nearestD) {
      nearest = enemy;
      nearestD = d;
    }
  }
  return nearest;
}

function updatePlayer(dt, scaledDt) {
  const p = state.player;
  const move = normalize(input.moveX, input.moveY);
  const boost = p.isSlowActive ? 1.08 : 1;
  p.x += move.x * p.speed * scaledDt * boost;
  p.y += move.y * p.speed * scaledDt * boost;
  p.x = clamp(p.x, 20, WORLD.width - 20);
  p.y = clamp(p.y, 20, WORLD.height - 20);
  p.fireCooldown -= dt;
  p.invuln = Math.max(0, p.invuln - dt);

  const wantsSlow = input.slowPressed && p.chrono > 4;
  p.isSlowActive = wantsSlow;
  if (p.isSlowActive) {
    p.chrono = Math.max(0, p.chrono - p.chronoDrain * dt);
    if (p.chrono <= 0.1) p.isSlowActive = false;
  } else {
    p.chrono = Math.min(p.chronoMax, p.chrono + p.chronoRegen * dt);
  }

  let aimAngle = p.facing;
  if (input.pointerAim) {
    aimAngle = angleTo(p.x, p.y, input.aimX, input.aimY);
  } else {
    const nearest = findNearestEnemy();
    if (nearest) aimAngle = angleTo(p.x, p.y, nearest.x, nearest.y);
  }
  p.facing = lerp(p.facing, aimAngle, 0.28);

  if (input.shootPressed && p.fireCooldown <= 0) {
    shootBullet(p.facing);
  }

  state.trails.push({ x: p.x, y: p.y, life: p.isSlowActive ? 0.28 : 0.12, radius: p.radius + 6, color: p.isSlowActive ? '#8b5cf6' : '#59f0ff' });
}

function updateBullets(dt, scaledDt) {
  for (let i = state.bullets.length - 1; i >= 0; i -= 1) {
    const bullet = state.bullets[i];
    bullet.x += bullet.vx * scaledDt;
    bullet.y += bullet.vy * scaledDt;
    bullet.life -= dt;

    let removed = false;
    for (let j = state.enemies.length - 1; j >= 0; j -= 1) {
      const enemy = state.enemies[j];
      const d = dist(bullet.x, bullet.y, enemy.x, enemy.y);
      if (d < bullet.radius + enemy.radius) {
        enemy.hp -= enemy.type === 'tank' ? 20 : 26;
        enemy.hitFlash = 0.14;
        createExplosion(bullet.x, bullet.y, '#ff9df0', 4);
        state.bullets.splice(i, 1);
        removed = true;
        if (enemy.hp <= 0) {
          state.score += enemy.score;
          state.kills += 1;
          state.cameraShake = Math.max(state.cameraShake, 8);
          state.flash = 0.16;
          createExplosion(enemy.x, enemy.y, enemy.color, enemy.type === 'tank' ? 20 : 14);
          state.enemies.splice(j, 1);
        }
        break;
      }
    }

    if (!removed && (bullet.life <= 0 || bullet.x < -30 || bullet.x > WORLD.width + 30 || bullet.y < -30 || bullet.y > WORLD.height + 30)) {
      state.bullets.splice(i, 1);
    }
  }
}

function updateEnemies(dt, scaledDt) {
  const p = state.player;
  for (let i = state.enemies.length - 1; i >= 0; i -= 1) {
    const enemy = state.enemies[i];
    enemy.hitFlash = Math.max(0, enemy.hitFlash - dt);
    enemy.wobble += dt * (enemy.type === 'hunter' ? 7 : 4);

    const angle = angleTo(enemy.x, enemy.y, p.x, p.y);
    const orbit = enemy.type === 'hunter' ? Math.sin(enemy.wobble) * 0.8 : 0;
    enemy.x += Math.cos(angle + orbit) * enemy.speed * scaledDt;
    enemy.y += Math.sin(angle + orbit) * enemy.speed * scaledDt;

    const collision = dist(enemy.x, enemy.y, p.x, p.y);
    if (collision < enemy.radius + p.radius + 2) {
      if (p.invuln <= 0) {
        const damage = enemy.type === 'tank' ? 22 : enemy.type === 'hunter' ? 14 : 10;
        p.hp -= damage;
        p.invuln = 0.45;
        state.flash = 0.28;
        state.cameraShake = Math.max(state.cameraShake, 12);
        createExplosion(p.x, p.y, '#59f0ff', 10);
        if (p.hp <= 0) {
          p.hp = 0;
          updateUI();
          gameOver();
          return;
        }
      }
      const push = normalize(enemy.x - p.x, enemy.y - p.y);
      enemy.x += push.x * 18;
      enemy.y += push.y * 18;
    }
  }
}

function updateParticles(dt, scaledDt) {
  for (let i = state.particles.length - 1; i >= 0; i -= 1) {
    const particle = state.particles[i];
    particle.x += particle.vx * scaledDt;
    particle.y += particle.vy * scaledDt;
    particle.vx *= 0.94;
    particle.vy *= 0.94;
    particle.life -= dt;
    if (particle.life <= 0) state.particles.splice(i, 1);
  }

  for (let i = state.trails.length - 1; i >= 0; i -= 1) {
    const trail = state.trails[i];
    trail.life -= dt;
    if (trail.life <= 0) state.trails.splice(i, 1);
  }
}

function updateSpawning(dt) {
  state.spawnClock += dt;
  state.difficultyClock += dt;
  const interval = clamp(0.9 - state.time * 0.012, 0.22, 0.9);
  if (state.spawnClock >= interval) {
    state.spawnClock = 0;
    const count = state.time > 40 ? 3 : state.time > 18 ? 2 : 1;
    for (let i = 0; i < count; i += 1) spawnEnemy();
  }
  state.wave = 1 + Math.floor(state.time / 12);
}

function updateGame(dt) {
  if (state.phase !== 'playing') return;

  const p = state.player;
  const desiredTimeScale = p.isSlowActive ? 0.38 : 1;
  const timeScale = state.hitStop > 0 ? 0.12 : desiredTimeScale;
  const scaledDt = dt * timeScale;
  state.hitStop = Math.max(0, state.hitStop - dt);
  state.time += dt;
  state.elapsed += scaledDt;
  state.score += dt * 3.5 + state.wave * 0.18;
  state.slowVignette = lerp(state.slowVignette, p.isSlowActive ? 1 : 0, 0.14);
  state.flash = Math.max(0, state.flash - dt * 2.4);
  state.cameraShake = Math.max(0, state.cameraShake - dt * 26);

  updatePlayer(dt, scaledDt);
  updateBullets(dt, scaledDt);
  updateEnemies(dt, scaledDt);
  updateParticles(dt, scaledDt);
  updateSpawning(dt);
  updateUI();
}

function drawBackground() {
  const gradient = ctx.createRadialGradient(WORLD.width * 0.5, WORLD.height * 0.45, 10, WORLD.width * 0.5, WORLD.height * 0.45, WORLD.width * 0.75);
  gradient.addColorStop(0, 'rgba(17, 30, 74, 0.12)');
  gradient.addColorStop(0.4, 'rgba(8, 15, 34, 0.25)');
  gradient.addColorStop(1, 'rgba(2, 5, 13, 0.75)');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, WORLD.width, WORLD.height);

  for (let y = 0; y < WORLD.height; y += 44) {
    ctx.strokeStyle = 'rgba(89, 240, 255, 0.035)';
    ctx.beginPath();
    ctx.moveTo(0, y + 0.5);
    ctx.lineTo(WORLD.width, y + 0.5);
    ctx.stroke();
  }
}

function drawArena() {
  const centerX = WORLD.width / 2;
  const centerY = WORLD.height / 2;
  ctx.save();
  ctx.translate(centerX, centerY);
  for (let i = 0; i < 4; i += 1) {
    ctx.rotate(Math.PI / 2);
    ctx.strokeStyle = 'rgba(89,240,255,0.08)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(WORLD.width * 0.42, 0);
    ctx.stroke();
  }
  ctx.restore();

  ctx.strokeStyle = 'rgba(255,79,216,0.08)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(centerX, centerY, Math.min(WORLD.width, WORLD.height) * 0.18, 0, TWO_PI);
  ctx.stroke();
}

function drawTrails() {
  for (const trail of state.trails) {
    ctx.beginPath();
    ctx.fillStyle = trail.color;
    ctx.globalAlpha = Math.min(1, trail.life * 1.8);
    ctx.arc(trail.x, trail.y, trail.radius, 0, TWO_PI);
    ctx.fill();
    ctx.globalAlpha = 1;
  }
}

function drawPlayer() {
  const p = state.player;
  if (!p) return;
  ctx.save();
  if (state.cameraShake > 0) {
    ctx.translate(rand(-state.cameraShake, state.cameraShake), rand(-state.cameraShake, state.cameraShake));
  }

  ctx.beginPath();
  ctx.arc(p.x, p.y, p.radius + 10, 0, TWO_PI);
  ctx.fillStyle = p.isSlowActive ? 'rgba(139,92,246,0.16)' : 'rgba(89,240,255,0.12)';
  ctx.fill();

  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(p.facing);
  ctx.beginPath();
  ctx.moveTo(20, 0);
  ctx.lineTo(-10, -13);
  ctx.lineTo(-4, 0);
  ctx.lineTo(-10, 13);
  ctx.closePath();
  ctx.fillStyle = p.invuln > 0 ? '#ffffff' : '#59f0ff';
  ctx.shadowBlur = 22;
  ctx.shadowColor = '#59f0ff';
  ctx.fill();

  ctx.fillStyle = '#ff4fd8';
  ctx.fillRect(2, -4, 18, 8);
  ctx.restore();
  ctx.restore();
}

function drawBullets() {
  for (const bullet of state.bullets) {
    ctx.beginPath();
    ctx.arc(bullet.x, bullet.y, bullet.radius, 0, TWO_PI);
    ctx.fillStyle = '#ffef77';
    ctx.shadowBlur = 16;
    ctx.shadowColor = '#ffef77';
    ctx.fill();
    ctx.shadowBlur = 0;
  }
}

function drawEnemies() {
  for (const enemy of state.enemies) {
    ctx.save();
    ctx.translate(enemy.x, enemy.y);
    ctx.rotate(enemy.wobble * 0.35);
    ctx.shadowBlur = 18;
    ctx.shadowColor = enemy.color;

    if (enemy.type === 'tank') {
      ctx.fillStyle = enemy.hitFlash > 0 ? '#fff' : enemy.color;
      ctx.beginPath();
      ctx.roundRect(-enemy.radius, -enemy.radius, enemy.radius * 2, enemy.radius * 2, 7);
      ctx.fill();
    } else {
      ctx.beginPath();
      ctx.arc(0, 0, enemy.radius, 0, TWO_PI);
      ctx.fillStyle = enemy.hitFlash > 0 ? '#fff' : enemy.color;
      ctx.fill();
    }

    ctx.strokeStyle = 'rgba(255,255,255,0.6)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-enemy.radius * 0.6, 0);
    ctx.lineTo(enemy.radius * 0.6, 0);
    ctx.stroke();

    ctx.restore();

    const hpWidth = enemy.radius * 2.1;
    ctx.fillStyle = 'rgba(255,255,255,0.12)';
    ctx.fillRect(enemy.x - hpWidth / 2, enemy.y - enemy.radius - 12, hpWidth, 4);
    ctx.fillStyle = enemy.color;
    ctx.fillRect(enemy.x - hpWidth / 2, enemy.y - enemy.radius - 12, hpWidth * (enemy.hp / enemy.maxHp), 4);
  }
}

function drawParticles() {
  for (const particle of state.particles) {
    ctx.globalAlpha = Math.max(0, particle.life * 2);
    ctx.beginPath();
    ctx.arc(particle.x, particle.y, particle.size, 0, TWO_PI);
    ctx.fillStyle = particle.color;
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawSlowOverlay() {
  if (state.slowVignette <= 0.01) return;
  const alpha = state.slowVignette * 0.26;
  const gradient = ctx.createRadialGradient(WORLD.width / 2, WORLD.height / 2, 40, WORLD.width / 2, WORLD.height / 2, WORLD.width * 0.55);
  gradient.addColorStop(0, `rgba(139, 92, 246, ${alpha * 0.3})`);
  gradient.addColorStop(1, `rgba(255, 79, 216, ${alpha})`);
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, WORLD.width, WORLD.height);

  ctx.strokeStyle = `rgba(255,255,255,${0.12 + alpha})`;
  ctx.lineWidth = 2;
  for (let i = 0; i < 7; i += 1) {
    const offset = ((state.time * 40) + i * 90) % (WORLD.width + 200) - 100;
    ctx.beginPath();
    ctx.moveTo(offset, 0);
    ctx.lineTo(offset - 140, WORLD.height);
    ctx.stroke();
  }
}

function drawDamageFlash() {
  if (state.flash <= 0.01) return;
  ctx.fillStyle = `rgba(255, 90, 122, ${state.flash * 0.18})`;
  ctx.fillRect(0, 0, WORLD.width, WORLD.height);
}

function drawWaveLabel() {
  if (state.phase !== 'playing') return;
  ctx.save();
  ctx.fillStyle = 'rgba(236,245,255,0.7)';
  ctx.font = '700 14px Orbitron';
  ctx.textAlign = 'center';
  ctx.fillText(`WAVE ${state.wave}`, WORLD.width / 2, 32 + Math.max(0, window.visualViewport?.offsetTop || 0));
  ctx.restore();
}

function render() {
  ctx.clearRect(0, 0, WORLD.width, WORLD.height);
  drawBackground();
  drawArena();
  drawTrails();
  drawBullets();
  drawEnemies();
  drawParticles();
  if (state.player) drawPlayer();
  drawSlowOverlay();
  drawDamageFlash();
  drawWaveLabel();
}

function loop(now) {
  const rawDt = Math.min(0.033, (now - state.lastTime) / 1000 || 0.016);
  state.lastTime = now;
  updateGame(rawDt);
  render();
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);

function setMoveInput(clientX, clientY) {
  const rect = ui.movePad.getBoundingClientRect();
  const centerX = rect.left + rect.width / 2;
  const centerY = rect.top + rect.height / 2;
  const dx = clientX - centerX;
  const dy = clientY - centerY;
  const max = rect.width * 0.28;
  const vector = normalize(dx, dy);
  const distance = Math.min(vector.mag, max);
  input.moveX = vector.x * (distance / max);
  input.moveY = vector.y * (distance / max);
  updateMoveKnob(input.moveX, input.moveY);
}

function updateMoveKnob(nx, ny) {
  ui.moveKnob.style.transform = `translate(calc(-50% + ${nx * 34}px), calc(-50% + ${ny * 34}px))`;
}

ui.movePad.addEventListener('pointerdown', (event) => {
  input.movePointerId = event.pointerId;
  ui.movePad.setPointerCapture(event.pointerId);
  setMoveInput(event.clientX, event.clientY);
});
ui.movePad.addEventListener('pointermove', (event) => {
  if (event.pointerId !== input.movePointerId) return;
  setMoveInput(event.clientX, event.clientY);
});
function releaseMove(event) {
  if (event.pointerId !== undefined && event.pointerId !== input.movePointerId) return;
  input.movePointerId = null;
  input.moveX = 0;
  input.moveY = 0;
  updateMoveKnob(0, 0);
}
ui.movePad.addEventListener('pointerup', releaseMove);
ui.movePad.addEventListener('pointercancel', releaseMove);

function bindHoldButton(element, field) {
  const activate = (event) => {
    event.preventDefault();
    input[field] = true;
    element.classList.add('active');
  };
  const deactivate = (event) => {
    if (event) event.preventDefault();
    input[field] = false;
    element.classList.remove('active');
  };
  element.addEventListener('pointerdown', activate);
  element.addEventListener('pointerup', deactivate);
  element.addEventListener('pointercancel', deactivate);
  element.addEventListener('pointerleave', deactivate);
  return deactivate;
}
bindHoldButton(ui.shootButton, 'shootPressed');
bindHoldButton(ui.slowButton, 'slowPressed');

canvas.addEventListener('pointerdown', (event) => {
  if (event.clientX < WORLD.width * 0.45 || state.phase !== 'playing') return;
  input.pointerAim = true;
  input.aimX = event.clientX;
  input.aimY = event.clientY;
});
canvas.addEventListener('pointermove', (event) => {
  if (!input.pointerAim) return;
  input.aimX = event.clientX;
  input.aimY = event.clientY;
});
function releaseAim() {
  input.pointerAim = false;
}
canvas.addEventListener('pointerup', releaseAim);
canvas.addEventListener('pointercancel', releaseAim);

window.addEventListener('keydown', (event) => {
  if (state.phase !== 'playing') return;
  if (event.key === ' ' || event.key.toLowerCase() === 'j') input.shootPressed = true;
  if (event.key.toLowerCase() === 'k' || event.key.toLowerCase() === 'shift') input.slowPressed = true;
});
window.addEventListener('keyup', (event) => {
  if (event.key === ' ' || event.key.toLowerCase() === 'j') input.shootPressed = false;
  if (event.key.toLowerCase() === 'k' || event.key.toLowerCase() === 'shift') input.slowPressed = false;
});
window.addEventListener('keydown', (event) => {
  if (state.phase !== 'playing') return;
  const key = event.key.toLowerCase();
  if (key === 'w' || key === 'arrowup') input.moveY = -1;
  if (key === 's' || key === 'arrowdown') input.moveY = 1;
  if (key === 'a' || key === 'arrowleft') input.moveX = -1;
  if (key === 'd' || key === 'arrowright') input.moveX = 1;
  updateMoveKnob(input.moveX, input.moveY);
});
window.addEventListener('keyup', (event) => {
  const key = event.key.toLowerCase();
  if (key === 'w' || key === 'arrowup' || key === 's' || key === 'arrowdown') input.moveY = 0;
  if (key === 'a' || key === 'arrowleft' || key === 'd' || key === 'arrowright') input.moveX = 0;
  updateMoveKnob(input.moveX, input.moveY);
});

ui.startButton.addEventListener('click', resetGame);
ui.restartButton.addEventListener('click', resetGame);
ui.bestScore.textContent = state.bestScore;
render();
