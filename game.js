const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');

const ui = {
  score: document.getElementById('score'),
  kills: document.getElementById('kills'),
  wave: document.getElementById('wave'),
  time: document.getElementById('time'),
  hpBar: document.getElementById('hpBar'),
  hpText: document.getElementById('hpText'),
  slowBar: document.getElementById('slowBar'),
  slowText: document.getElementById('slowText'),
  startOverlay: document.getElementById('overlayStart'),
  gameOverOverlay: document.getElementById('overlayGameOver'),
  finalScore: document.getElementById('finalScore'),
  finalKills: document.getElementById('finalKills'),
  finalWave: document.getElementById('finalWave'),
  finalTime: document.getElementById('finalTime'),
  bestScore: document.getElementById('bestScore'),
  startButton: document.getElementById('startButton'),
  restartButton: document.getElementById('restartButton'),
  movePad: document.getElementById('movePad'),
  moveKnob: document.getElementById('moveKnob'),
  shootButton: document.getElementById('shootButton'),
  slowButton: document.getElementById('slowButton'),
  audioButton: document.getElementById('audioButton'),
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

const ENEMY_DEFS = {
  drone: {
    label: 'drone',
    radius: 11,
    speed: 178,
    hp: 24,
    color: '#ff5be8',
    score: 16,
    damage: 10,
    contactPush: 18,
  },
  heavy: {
    label: 'heavy',
    radius: 20,
    speed: 70,
    hp: 115,
    color: '#8b5cf6',
    score: 52,
    damage: 18,
    contactPush: 24,
  },
  sniper: {
    label: 'sniper',
    radius: 15,
    speed: 26,
    hp: 42,
    color: '#5cf0ff',
    score: 32,
    damage: 15,
    contactPush: 16,
    preferredRange: 320,
    projectileSpeed: 300,
    fireRate: 1.85,
  },
  boss: {
    label: 'boss',
    radius: 32,
    speed: 82,
    hp: 420,
    color: '#ff9b4f',
    score: 220,
    damage: 24,
    contactPush: 34,
    projectileSpeed: 340,
    fireRate: 1.15,
  },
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
  wave: 1,
  cameraShake: 0,
  lastTime: performance.now(),
  player: null,
  bullets: [],
  enemyBullets: [],
  enemies: [],
  particles: [],
  trails: [],
  rain: [],
  skyline: [],
  neonSigns: [],
  gridPulse: 0,
  bossWaveSpawned: false,
};

const audio = {
  ctx: null,
  master: null,
  musicGain: null,
  fxGain: null,
  isMuted: false,
  started: false,
  nextMusicTime: 0,
  scheduleTimer: null,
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
  buildBackgroundScene();
}
window.addEventListener('resize', resize);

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

function createRainDrop() {
  return {
    x: rand(-80, WORLD.width + 80),
    y: rand(-WORLD.height, WORLD.height),
    length: rand(12, 24),
    speed: rand(340, 780),
    drift: rand(-70, -24),
    alpha: rand(0.08, 0.28),
    depth: rand(0.35, 1),
  };
}

function buildBackgroundScene() {
  state.rain = Array.from({ length: Math.max(80, Math.floor(WORLD.width / 7)) }, createRainDrop);
  state.skyline = [0.22, 0.38, 0.56].map((depth, layerIndex) => {
    const buildings = [];
    let x = -40;
    while (x < WORLD.width + 120) {
      const width = rand(48, 120) * (1 + layerIndex * 0.12);
      const height = rand(80, 200) * (0.8 + layerIndex * 0.25);
      buildings.push({
        x,
        width,
        height,
        hue: layerIndex === 0 ? '#0b1638' : layerIndex === 1 ? '#11204f' : '#16285a',
        lightChance: 0.15 + layerIndex * 0.12,
      });
      x += width - rand(6, 20);
    }
    return { depth, buildings, speed: 10 + layerIndex * 15 };
  });

  state.neonSigns = Array.from({ length: 7 }, (_, index) => ({
    x: rand(-80, WORLD.width + 60),
    y: WORLD.height * rand(0.12, 0.42),
    w: rand(54, 120),
    h: rand(16, 32),
    color: index % 2 === 0 ? '#ff4fd8' : '#59f0ff',
    speed: rand(8, 22),
    textSeed: rand(0, 1000),
  }));
}

function makePlayer() {
  return {
    x: WORLD.width / 2,
    y: WORLD.height * 0.64,
    radius: 16,
    speed: 290,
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
    wasSlowActive: false,
    walkCycle: 0,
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
  state.wave = 1;
  state.cameraShake = 0;
  state.gridPulse = 0;
  state.bossWaveSpawned = false;
  state.bullets = [];
  state.enemyBullets = [];
  state.enemies = [];
  state.particles = [];
  state.trails = [];
  state.player = makePlayer();
  buildBackgroundScene();
  ui.startOverlay.classList.remove('active');
  ui.gameOverOverlay.classList.remove('active');
  input.shootPressed = false;
  input.slowPressed = false;
  updateMoveKnob(0, 0);
  ensureAudioStarted();
  updateUI();
}

function gameOver() {
  state.phase = 'gameover';
  ui.finalScore.textContent = Math.floor(state.score);
  ui.finalKills.textContent = state.kills;
  ui.finalWave.textContent = state.wave;
  ui.finalTime.textContent = `${formatTime(state.time)}s`;
  if (state.score > state.bestScore) {
    state.bestScore = Math.floor(state.score);
    localStorage.setItem(STORAGE_KEY, String(state.bestScore));
  }
  ui.bestScore.textContent = state.bestScore;
  ui.gameOverOverlay.classList.add('active');
}

function updateUI() {
  const p = state.player;
  if (!p) return;
  ui.score.textContent = Math.floor(state.score);
  ui.kills.textContent = state.kills;
  ui.wave.textContent = state.wave;
  ui.time.textContent = formatTime(state.time);
  ui.hpBar.style.width = `${clamp((p.hp / p.maxHp) * 100, 0, 100)}%`;
  ui.hpText.textContent = `${Math.ceil(Math.max(0, p.hp))} / ${p.maxHp}`;
  ui.slowBar.style.width = `${clamp((p.chrono / p.chronoMax) * 100, 0, 100)}%`;
  ui.slowText.textContent = `${Math.round(clamp((p.chrono / p.chronoMax) * 100, 0, 100))}%`;
  ui.audioButton.textContent = audio.isMuted ? 'AUDIO OFF' : 'AUDIO ON';
  ui.audioButton.classList.toggle('active', !audio.isMuted);
}

function makeEnemy(type, x, y, waveScale = 1) {
  const def = ENEMY_DEFS[type];
  return {
    type,
    x,
    y,
    radius: def.radius,
    speed: def.speed * (1 + waveScale * (type === 'boss' ? 0.04 : 0.02)),
    hp: def.hp * (1 + waveScale * (type === 'heavy' ? 0.16 : type === 'boss' ? 0.24 : 0.1)),
    maxHp: def.hp * (1 + waveScale * (type === 'heavy' ? 0.16 : type === 'boss' ? 0.24 : 0.1)),
    color: def.color,
    score: def.score + waveScale * 2,
    damage: def.damage,
    attackCooldown: rand(0.3, 1.2),
    hitFlash: 0,
    wobble: rand(0, TWO_PI),
    orbitSeed: rand(-1, 1),
    contactPush: def.contactPush,
  };
}

function spawnEnemyType(type) {
  const margin = 80;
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
  state.enemies.push(makeEnemy(type, x, y, state.wave - 1));
}

function spawnBossWave() {
  const sideX = Math.random() > 0.5 ? -100 : WORLD.width + 100;
  const sideY = rand(90, WORLD.height * 0.5);
  state.enemies.push(makeEnemy('boss', sideX, sideY, state.wave));
  createExplosion(clamp(sideX, 24, WORLD.width - 24), clamp(sideY, 24, WORLD.height - 24), '#ff9b4f', 24, 1.8);
  playExplosionSound(0.45, 68);
}

function playerWeaponDamage() {
  return state.player.isSlowActive ? 24 : 19;
}

function shootBullet(angle) {
  const p = state.player;
  const speed = 620;
  const spread = rand(-0.055, 0.055);
  const a = angle + spread;
  state.bullets.push({
    x: p.x + Math.cos(a) * (p.radius + 12),
    y: p.y + Math.sin(a) * (p.radius + 12),
    vx: Math.cos(a) * speed,
    vy: Math.sin(a) * speed,
    life: 1.1,
    radius: 4,
  });
  p.fireCooldown = p.isSlowActive ? 0.11 : 0.082;
  p.facing = angle;
  state.cameraShake = Math.max(state.cameraShake, 5);
  state.gridPulse = 1;
  playPlayerShotSound();
  for (let i = 0; i < 5; i += 1) {
    state.particles.push({
      x: p.x + Math.cos(angle) * (p.radius + 10),
      y: p.y + Math.sin(angle) * (p.radius + 10),
      vx: Math.cos(a) * rand(40, 140) + rand(-24, 24),
      vy: Math.sin(a) * rand(40, 140) + rand(-24, 24),
      life: rand(0.1, 0.24),
      size: rand(2, 5),
      color: '#ffdd66',
    });
  }
}

function shootEnemyBullet(enemy, angle, speed, color = '#ff7aa3', radius = 5) {
  state.enemyBullets.push({
    x: enemy.x + Math.cos(angle) * (enemy.radius + 8),
    y: enemy.y + Math.sin(angle) * (enemy.radius + 8),
    vx: Math.cos(angle) * speed,
    vy: Math.sin(angle) * speed,
    life: 2.8,
    radius,
    color,
    damage: enemy.type === 'boss' ? 20 : 13,
  });
  playEnemyShotSound(enemy.type === 'boss' ? 0.32 : 0.2);
}

function createExplosion(x, y, color, count = 12, boost = 1) {
  for (let i = 0; i < count; i += 1) {
    const a = rand(0, TWO_PI);
    const speed = rand(50, 220) * boost;
    state.particles.push({
      x,
      y,
      vx: Math.cos(a) * speed,
      vy: Math.sin(a) * speed,
      life: rand(0.24, 0.62),
      size: rand(2, 7),
      color,
    });
  }
}

function createHitBurst(x, y, color) {
  createExplosion(x, y, color, 5, 0.55);
  playHitSound();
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

function applyPlayerDamage(amount) {
  const p = state.player;
  if (p.invuln > 0) return;
  p.hp -= amount;
  p.invuln = 0.42;
  state.flash = 0.28;
  state.cameraShake = Math.max(state.cameraShake, 12);
  createExplosion(p.x, p.y, '#59f0ff', 10, 0.85);
  if (p.hp <= 0) {
    p.hp = 0;
    updateUI();
    gameOver();
  }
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
  p.walkCycle += dt * (move.mag > 0.08 ? 8 : 2.5);

  const wantsSlow = input.slowPressed && p.chrono > 4;
  p.isSlowActive = wantsSlow;
  if (p.isSlowActive) {
    p.chrono = Math.max(0, p.chrono - p.chronoDrain * dt);
    if (p.chrono <= 0.1) p.isSlowActive = false;
  } else {
    p.chrono = Math.min(p.chronoMax, p.chrono + p.chronoRegen * dt);
  }

  if (p.isSlowActive !== p.wasSlowActive) {
    playSlowToggleSound(p.isSlowActive);
    p.wasSlowActive = p.isSlowActive;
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

  state.trails.push({
    x: p.x,
    y: p.y,
    life: p.isSlowActive ? 0.3 : 0.13,
    radius: p.radius + 8,
    color: p.isSlowActive ? '#8b5cf6' : '#59f0ff',
  });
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
        enemy.hp -= playerWeaponDamage();
        enemy.hitFlash = 0.14;
        state.hitStop = 0.04;
        createHitBurst(bullet.x, bullet.y, enemy.color);
        state.bullets.splice(i, 1);
        removed = true;
        if (enemy.hp <= 0) {
          state.score += enemy.score;
          state.kills += 1;
          state.cameraShake = Math.max(state.cameraShake, enemy.type === 'boss' ? 14 : 8);
          state.flash = 0.16;
          createExplosion(enemy.x, enemy.y, enemy.color, enemy.type === 'boss' ? 32 : enemy.type === 'heavy' ? 22 : 15, enemy.type === 'boss' ? 2 : 1);
          playExplosionSound(enemy.type === 'boss' ? 0.55 : enemy.type === 'heavy' ? 0.4 : 0.26, enemy.type === 'boss' ? 52 : enemy.type === 'heavy' ? 72 : 96);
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

function updateEnemyBullets(dt, scaledDt) {
  const p = state.player;
  for (let i = state.enemyBullets.length - 1; i >= 0; i -= 1) {
    const bullet = state.enemyBullets[i];
    bullet.x += bullet.vx * scaledDt;
    bullet.y += bullet.vy * scaledDt;
    bullet.life -= dt;

    if (dist(bullet.x, bullet.y, p.x, p.y) < bullet.radius + p.radius) {
      applyPlayerDamage(bullet.damage);
      state.enemyBullets.splice(i, 1);
      continue;
    }

    if (bullet.life <= 0 || bullet.x < -40 || bullet.x > WORLD.width + 40 || bullet.y < -40 || bullet.y > WORLD.height + 40) {
      state.enemyBullets.splice(i, 1);
    }
  }
}

function updateEnemies(dt, scaledDt) {
  const p = state.player;
  for (let i = state.enemies.length - 1; i >= 0; i -= 1) {
    const enemy = state.enemies[i];
    enemy.hitFlash = Math.max(0, enemy.hitFlash - dt);
    enemy.attackCooldown -= dt;
    enemy.wobble += dt * (enemy.type === 'drone' ? 8 : enemy.type === 'boss' ? 4.8 : 3.6);

    const angle = angleTo(enemy.x, enemy.y, p.x, p.y);
    const distance = dist(enemy.x, enemy.y, p.x, p.y);

    if (enemy.type === 'drone') {
      const orbit = Math.sin(enemy.wobble) * 0.72;
      enemy.x += Math.cos(angle + orbit) * enemy.speed * scaledDt;
      enemy.y += Math.sin(angle + orbit) * enemy.speed * scaledDt;
    } else if (enemy.type === 'heavy') {
      enemy.x += Math.cos(angle) * enemy.speed * scaledDt;
      enemy.y += Math.sin(angle) * enemy.speed * scaledDt;
    } else if (enemy.type === 'sniper') {
      const range = ENEMY_DEFS.sniper.preferredRange;
      if (distance > range + 30) {
        enemy.x += Math.cos(angle) * enemy.speed * scaledDt;
        enemy.y += Math.sin(angle) * enemy.speed * scaledDt;
      } else if (distance < range - 60) {
        enemy.x -= Math.cos(angle) * enemy.speed * 0.8 * scaledDt;
        enemy.y -= Math.sin(angle) * enemy.speed * 0.8 * scaledDt;
      }
      if (enemy.attackCooldown <= 0) {
        enemy.attackCooldown = ENEMY_DEFS.sniper.fireRate * rand(0.9, 1.08);
        shootEnemyBullet(enemy, angle, ENEMY_DEFS.sniper.projectileSpeed, '#59f0ff', 5);
      }
    } else if (enemy.type === 'boss') {
      const orbit = Math.sin(enemy.wobble * 0.8) * 0.45;
      enemy.x += Math.cos(angle + orbit) * enemy.speed * scaledDt;
      enemy.y += Math.sin(angle + orbit) * enemy.speed * scaledDt;
      if (enemy.attackCooldown <= 0) {
        enemy.attackCooldown = ENEMY_DEFS.boss.fireRate * rand(0.85, 1.05);
        for (let spread = -1; spread <= 1; spread += 1) {
          shootEnemyBullet(enemy, angle + spread * 0.18, ENEMY_DEFS.boss.projectileSpeed, '#ff9b4f', 6);
        }
      }
    }

    const collision = dist(enemy.x, enemy.y, p.x, p.y);
    if (collision < enemy.radius + p.radius + 2) {
      applyPlayerDamage(enemy.damage);
      const push = normalize(enemy.x - p.x, enemy.y - p.y);
      enemy.x += push.x * enemy.contactPush;
      enemy.y += push.y * enemy.contactPush;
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

function updateWeather(dt, scaledDt) {
  for (const drop of state.rain) {
    drop.x += drop.drift * scaledDt * drop.depth;
    drop.y += drop.speed * scaledDt * drop.depth;
    if (drop.y > WORLD.height + 24 || drop.x < -120) {
      Object.assign(drop, createRainDrop(), { y: rand(-120, -10), x: rand(-20, WORLD.width + 80) });
    }
  }

  for (const sign of state.neonSigns) {
    sign.x -= sign.speed * scaledDt;
    if (sign.x < -sign.w - 80) {
      sign.x = WORLD.width + rand(30, 180);
      sign.y = WORLD.height * rand(0.12, 0.42);
    }
  }
}

function updateSpawning(dt) {
  state.spawnClock += dt;
  state.wave = 1 + Math.floor(state.time / 12);
  const interval = clamp(1.0 - state.wave * 0.055, 0.28, 0.95);

  if (state.wave % 5 === 0 && !state.bossWaveSpawned) {
    spawnBossWave();
    state.bossWaveSpawned = true;
  }
  if (state.wave % 5 !== 0) state.bossWaveSpawned = false;

  if (state.spawnClock >= interval) {
    state.spawnClock = 0;
    const roll = Math.random();
    let type = 'drone';
    if (state.wave >= 2 && roll > 0.64) type = 'heavy';
    if (state.wave >= 3 && roll > 0.8) type = 'sniper';
    spawnEnemyType(type);
    if (state.wave >= 4 && Math.random() > 0.72) spawnEnemyType('drone');
    if (state.wave >= 6 && Math.random() > 0.82) spawnEnemyType(Math.random() > 0.5 ? 'heavy' : 'sniper');
  }
}

function updateGame(dt) {
  if (state.phase !== 'playing') {
    updateWeather(dt, dt);
    return;
  }

  const p = state.player;
  const desiredTimeScale = p.isSlowActive ? 0.38 : 1;
  const timeScale = state.hitStop > 0 ? 0.12 : desiredTimeScale;
  const scaledDt = dt * timeScale;
  state.hitStop = Math.max(0, state.hitStop - dt);
  state.time += dt;
  state.elapsed += scaledDt;
  state.score += dt * 4.2 + state.wave * 0.22;
  state.slowVignette = lerp(state.slowVignette, p.isSlowActive ? 1 : 0, 0.14);
  state.flash = Math.max(0, state.flash - dt * 2.4);
  state.cameraShake = Math.max(0, state.cameraShake - dt * 26);
  state.gridPulse = Math.max(0, state.gridPulse - dt * 1.8);

  updatePlayer(dt, scaledDt);
  updateBullets(dt, scaledDt);
  updateEnemyBullets(dt, scaledDt);
  updateEnemies(dt, scaledDt);
  updateParticles(dt, scaledDt);
  updateWeather(dt, scaledDt);
  updateSpawning(dt);
  updateUI();
}

function drawBackground() {
  const gradient = ctx.createLinearGradient(0, 0, 0, WORLD.height);
  gradient.addColorStop(0, '#050916');
  gradient.addColorStop(0.46, '#0a1430');
  gradient.addColorStop(1, '#03040a');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, WORLD.width, WORLD.height);

  const halo = ctx.createRadialGradient(WORLD.width * 0.55, WORLD.height * 0.28, 30, WORLD.width * 0.55, WORLD.height * 0.28, WORLD.width * 0.6);
  halo.addColorStop(0, 'rgba(89,240,255,0.18)');
  halo.addColorStop(0.45, 'rgba(255,79,216,0.08)');
  halo.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = halo;
  ctx.fillRect(0, 0, WORLD.width, WORLD.height);
}

function drawSkyline() {
  for (const layer of state.skyline) {
    const baseY = lerp(WORLD.height * 0.3, WORLD.height * 0.56, layer.depth);
    const drift = (state.time * layer.speed) % WORLD.width;
    for (const building of layer.buildings) {
      const x = ((building.x - drift + WORLD.width * 2) % (WORLD.width + 180)) - 90;
      const y = baseY - building.height;
      ctx.fillStyle = building.hue;
      ctx.fillRect(x, y, building.width, building.height);
      ctx.fillStyle = 'rgba(255,255,255,0.03)';
      ctx.fillRect(x + building.width * 0.15, y + 10, building.width * 0.08, building.height - 20);
      for (let wx = x + 8; wx < x + building.width - 8; wx += 12) {
        for (let wy = y + 12; wy < baseY - 14; wy += 14) {
          if (Math.random() < building.lightChance * 0.06) {
            ctx.fillStyle = Math.random() > 0.5 ? 'rgba(89,240,255,0.18)' : 'rgba(255,79,216,0.16)';
            ctx.fillRect(wx, wy, 4, 7);
          }
        }
      }
    }
  }
}

function drawNeonSigns() {
  ctx.font = '700 10px Orbitron';
  ctx.textAlign = 'center';
  for (const sign of state.neonSigns) {
    const flicker = 0.7 + Math.sin(state.time * 7 + sign.textSeed) * 0.25;
    ctx.save();
    ctx.translate(sign.x, sign.y);
    ctx.fillStyle = `${sign.color}22`;
    ctx.shadowBlur = 22;
    ctx.shadowColor = sign.color;
    ctx.fillRect(0, 0, sign.w, sign.h);
    ctx.strokeStyle = sign.color;
    ctx.strokeRect(0, 0, sign.w, sign.h);
    ctx.fillStyle = `rgba(255,255,255,${clamp(flicker, 0.35, 1)})`;
    ctx.fillText(sign.color === '#ff4fd8' ? 'VOID' : 'SYN', sign.w / 2, sign.h / 2 + 3);
    ctx.restore();
  }
}

function drawGridFloor() {
  const horizon = WORLD.height * 0.58;
  const pulse = 0.12 + state.gridPulse * 0.25;
  ctx.strokeStyle = `rgba(89,240,255,${0.14 + pulse})`;
  ctx.lineWidth = 1;
  for (let i = 0; i < 15; i += 1) {
    const t = i / 14;
    const y = lerp(horizon, WORLD.height + 20, t * t);
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(WORLD.width, y);
    ctx.stroke();
  }
  for (let i = -10; i <= 10; i += 1) {
    ctx.beginPath();
    ctx.moveTo(WORLD.width / 2, horizon);
    ctx.lineTo(WORLD.width / 2 + i * 85, WORLD.height + 18);
    ctx.stroke();
  }
  const floorGlow = ctx.createLinearGradient(0, horizon, 0, WORLD.height);
  floorGlow.addColorStop(0, 'rgba(89,240,255,0.02)');
  floorGlow.addColorStop(1, 'rgba(255,79,216,0.08)');
  ctx.fillStyle = floorGlow;
  ctx.fillRect(0, horizon, WORLD.width, WORLD.height - horizon);
}

function drawRain() {
  for (const drop of state.rain) {
    ctx.strokeStyle = `rgba(143, 196, 255, ${drop.alpha})`;
    ctx.lineWidth = drop.depth > 0.75 ? 1.4 : 1;
    ctx.beginPath();
    ctx.moveTo(drop.x, drop.y);
    ctx.lineTo(drop.x + drop.drift * 0.04, drop.y + drop.length * drop.depth);
    ctx.stroke();
  }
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
  ctx.arc(p.x, p.y, p.radius + 14, 0, TWO_PI);
  ctx.fillStyle = p.isSlowActive ? 'rgba(139,92,246,0.18)' : 'rgba(89,240,255,0.14)';
  ctx.fill();

  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(p.facing);
  const stride = Math.sin(p.walkCycle) * 3;

  ctx.strokeStyle = p.isSlowActive ? '#c48fff' : '#59f0ff';
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  ctx.shadowBlur = 20;
  ctx.shadowColor = p.isSlowActive ? '#8b5cf6' : '#59f0ff';

  ctx.beginPath();
  ctx.moveTo(-6, -6);
  ctx.lineTo(-12, 8 + stride);
  ctx.moveTo(4, -4);
  ctx.lineTo(10, 9 - stride);
  ctx.moveTo(-2, 14);
  ctx.lineTo(-8, 24 + stride);
  ctx.moveTo(4, 14);
  ctx.lineTo(10, 24 - stride);
  ctx.stroke();

  ctx.fillStyle = p.invuln > 0 ? '#ffffff' : '#d6ffff';
  ctx.beginPath();
  ctx.roundRect(-8, -14, 16, 28, 8);
  ctx.fill();

  ctx.fillStyle = '#0b1227';
  ctx.beginPath();
  ctx.arc(0, -18, 9, 0, TWO_PI);
  ctx.fill();

  ctx.fillStyle = '#ff4fd8';
  ctx.fillRect(-3, -20, 6, 3);
  ctx.fillRect(-2, -6, 15, 6);

  ctx.fillStyle = '#59f0ff';
  ctx.fillRect(-4, -2, 8, 4);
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

  for (const bullet of state.enemyBullets) {
    ctx.beginPath();
    ctx.arc(bullet.x, bullet.y, bullet.radius, 0, TWO_PI);
    ctx.fillStyle = bullet.color;
    ctx.shadowBlur = 18;
    ctx.shadowColor = bullet.color;
    ctx.fill();
    ctx.shadowBlur = 0;
  }
}

function drawEnemyShape(enemy) {
  if (enemy.type === 'heavy') {
    ctx.beginPath();
    ctx.roundRect(-enemy.radius, -enemy.radius, enemy.radius * 2, enemy.radius * 2, 7);
    ctx.fill();
    ctx.fillStyle = '#1a0f35';
    ctx.fillRect(-enemy.radius * 0.55, -4, enemy.radius * 1.1, 8);
  } else if (enemy.type === 'sniper') {
    ctx.beginPath();
    ctx.moveTo(0, -enemy.radius);
    ctx.lineTo(enemy.radius, 0);
    ctx.lineTo(0, enemy.radius);
    ctx.lineTo(-enemy.radius, 0);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.7)';
    ctx.beginPath();
    ctx.moveTo(-enemy.radius * 0.8, 0);
    ctx.lineTo(enemy.radius * 0.8, 0);
    ctx.stroke();
  } else if (enemy.type === 'boss') {
    ctx.beginPath();
    ctx.roundRect(-enemy.radius, -enemy.radius * 0.8, enemy.radius * 2, enemy.radius * 1.6, 12);
    ctx.fill();
    ctx.fillStyle = '#2a1522';
    ctx.beginPath();
    ctx.arc(0, 0, enemy.radius * 0.38, 0, TWO_PI);
    ctx.fill();
    for (let i = -1; i <= 1; i += 1) {
      ctx.fillStyle = '#ffd36b';
      ctx.fillRect(i * 10 - 2, -6, 4, 12);
    }
  } else {
    ctx.beginPath();
    ctx.arc(0, 0, enemy.radius, 0, TWO_PI);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.6)';
    ctx.beginPath();
    ctx.moveTo(-enemy.radius * 1.2, 0);
    ctx.lineTo(enemy.radius * 1.2, 0);
    ctx.moveTo(0, -enemy.radius * 1.2);
    ctx.lineTo(0, enemy.radius * 1.2);
    ctx.stroke();
  }
}

function drawEnemies() {
  for (const enemy of state.enemies) {
    ctx.save();
    ctx.translate(enemy.x, enemy.y);
    ctx.rotate(enemy.wobble * (enemy.type === 'drone' ? 0.35 : 0.15));
    ctx.shadowBlur = enemy.type === 'boss' ? 28 : 18;
    ctx.shadowColor = enemy.color;
    ctx.fillStyle = enemy.hitFlash > 0 ? '#fff' : enemy.color;
    drawEnemyShape(enemy);
    ctx.restore();

    const hpWidth = enemy.radius * 2.2;
    ctx.fillStyle = 'rgba(255,255,255,0.12)';
    ctx.fillRect(enemy.x - hpWidth / 2, enemy.y - enemy.radius - 14, hpWidth, 4);
    ctx.fillStyle = enemy.color;
    ctx.fillRect(enemy.x - hpWidth / 2, enemy.y - enemy.radius - 14, hpWidth * clamp(enemy.hp / enemy.maxHp, 0, 1), 4);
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
  const alpha = state.slowVignette * 0.28;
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
  ctx.fillStyle = 'rgba(236,245,255,0.72)';
  ctx.font = '700 14px Orbitron';
  ctx.textAlign = 'center';
  ctx.fillText(`WAVE ${state.wave}`, WORLD.width / 2, 32 + Math.max(0, window.visualViewport?.offsetTop || 0));
  if (state.wave % 5 === 0) {
    ctx.fillStyle = 'rgba(255,155,79,0.85)';
    ctx.fillText('BOSS DISTRICT', WORLD.width / 2, 54 + Math.max(0, window.visualViewport?.offsetTop || 0));
  }
  ctx.restore();
}

function render() {
  ctx.clearRect(0, 0, WORLD.width, WORLD.height);
  drawBackground();
  drawSkyline();
  drawNeonSigns();
  drawGridFloor();
  drawRain();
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

function bindAudioUnlock(element, eventName = 'pointerdown') {
  element.addEventListener(eventName, () => {
    ensureAudioStarted();
  }, { passive: true });
}

ui.movePad.addEventListener('pointerdown', (event) => {
  input.movePointerId = event.pointerId;
  ui.movePad.setPointerCapture(event.pointerId);
  setMoveInput(event.clientX, event.clientY);
  ensureAudioStarted();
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
    ensureAudioStarted();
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
  ensureAudioStarted();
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
  ensureAudioStarted();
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
ui.audioButton.addEventListener('click', () => {
  ensureAudioStarted();
  toggleMute();
});

bindAudioUnlock(document.body);
bindAudioUnlock(ui.startButton, 'click');
bindAudioUnlock(ui.restartButton, 'click');

function makeAudioContext() {
  const AudioContextClass = window.AudioContext || window.webkitAudioContext;
  if (!AudioContextClass) return null;
  return new AudioContextClass();
}

function ensureAudioStarted() {
  if (!audio.ctx) {
    audio.ctx = makeAudioContext();
    if (!audio.ctx) return;
    audio.master = audio.ctx.createGain();
    audio.musicGain = audio.ctx.createGain();
    audio.fxGain = audio.ctx.createGain();
    audio.master.gain.value = 0.9;
    audio.musicGain.gain.value = 0.18;
    audio.fxGain.gain.value = 0.52;
    audio.musicGain.connect(audio.master);
    audio.fxGain.connect(audio.master);
    audio.master.connect(audio.ctx.destination);
  }
  if (audio.ctx.state === 'suspended') {
    audio.ctx.resume().catch(() => {});
  }
  if (!audio.started && audio.ctx.state !== 'closed') {
    audio.started = true;
    startMusicLoop();
  }
}

function toggleMute() {
  audio.isMuted = !audio.isMuted;
  if (audio.master) {
    audio.master.gain.setTargetAtTime(audio.isMuted ? 0 : 0.9, audio.ctx.currentTime, 0.03);
  }
  updateUI();
}

function makeGain(value) {
  const gain = audio.ctx.createGain();
  gain.gain.value = value;
  gain.connect(audio.fxGain);
  return gain;
}

function makeOsc(type, frequency, start, duration, gainNode, endFrequency = frequency) {
  const osc = audio.ctx.createOscillator();
  osc.type = type;
  osc.frequency.setValueAtTime(frequency, start);
  osc.frequency.exponentialRampToValueAtTime(Math.max(10, endFrequency), start + duration);
  osc.connect(gainNode);
  osc.start(start);
  osc.stop(start + duration);
  return osc;
}

function playPlayerShotSound() {
  if (!audio.ctx || audio.isMuted) return;
  const t = audio.ctx.currentTime;
  const gain = makeGain(0.0001);
  gain.gain.exponentialRampToValueAtTime(0.12, t + 0.01);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.14);
  makeOsc('sawtooth', 620, t, 0.12, gain, 180);
}

function playEnemyShotSound(volume = 0.2) {
  if (!audio.ctx || audio.isMuted) return;
  const t = audio.ctx.currentTime;
  const gain = makeGain(0.0001);
  gain.gain.exponentialRampToValueAtTime(volume, t + 0.01);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.18);
  makeOsc('square', 280, t, 0.16, gain, 90);
}

function playExplosionSound(volume = 0.3, startFreq = 96) {
  if (!audio.ctx || audio.isMuted) return;
  const t = audio.ctx.currentTime;
  const gain = makeGain(0.0001);
  gain.gain.exponentialRampToValueAtTime(volume, t + 0.01);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.4);
  const osc = makeOsc('triangle', startFreq, t, 0.34, gain, 32);
  const noise = audio.ctx.createBufferSource();
  const buffer = audio.ctx.createBuffer(1, audio.ctx.sampleRate * 0.25, audio.ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
  const noiseGain = audio.ctx.createGain();
  noiseGain.gain.setValueAtTime(volume * 0.7, t);
  noiseGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.3);
  noise.buffer = buffer;
  noise.connect(noiseGain);
  noiseGain.connect(audio.fxGain);
  noise.start(t);
  noise.stop(t + 0.26);
  return osc;
}

function playHitSound() {
  if (!audio.ctx || audio.isMuted) return;
  const t = audio.ctx.currentTime;
  const gain = makeGain(0.0001);
  gain.gain.exponentialRampToValueAtTime(0.08, t + 0.005);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.09);
  makeOsc('square', 460, t, 0.08, gain, 210);
}

function playSlowToggleSound(enabled) {
  if (!audio.ctx || audio.isMuted) return;
  const t = audio.ctx.currentTime;
  const gain = makeGain(0.0001);
  gain.gain.exponentialRampToValueAtTime(0.14, t + 0.01);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.24);
  makeOsc('triangle', enabled ? 220 : 540, t, 0.22, gain, enabled ? 660 : 180);
}

function scheduleMusicBar() {
  if (!audio.ctx || audio.isMuted) return;
  const beat = 0.42;
  const notes = [130.81, 164.81, 196, 246.94];
  while (audio.nextMusicTime < audio.ctx.currentTime + 1.2) {
    const barStart = audio.nextMusicTime;
    for (let step = 0; step < 4; step += 1) {
      const noteTime = barStart + step * beat;
      const bassGain = audio.ctx.createGain();
      bassGain.gain.setValueAtTime(0.0001, noteTime);
      bassGain.gain.exponentialRampToValueAtTime(0.06, noteTime + 0.03);
      bassGain.gain.exponentialRampToValueAtTime(0.0001, noteTime + beat);
      bassGain.connect(audio.musicGain);
      makeOsc('sine', notes[step % notes.length], noteTime, beat, bassGain, notes[(step + 1) % notes.length]);

      const padGain = audio.ctx.createGain();
      padGain.gain.setValueAtTime(0.0001, noteTime);
      padGain.gain.exponentialRampToValueAtTime(0.03, noteTime + 0.08);
      padGain.gain.exponentialRampToValueAtTime(0.0001, noteTime + beat * 1.2);
      padGain.connect(audio.musicGain);
      makeOsc('triangle', notes[(step + 2) % notes.length] * 2, noteTime, beat * 1.1, padGain, notes[(step + 2) % notes.length] * 1.5);
    }
    audio.nextMusicTime += beat * 4;
  }
}

function startMusicLoop() {
  if (!audio.ctx) return;
  audio.nextMusicTime = audio.ctx.currentTime + 0.08;
  scheduleMusicBar();
  if (audio.scheduleTimer) clearInterval(audio.scheduleTimer);
  audio.scheduleTimer = window.setInterval(() => {
    if (!audio.isMuted) scheduleMusicBar();
  }, 400);
}

resize();
ui.bestScore.textContent = state.bestScore;
updateUI();
render();
requestAnimationFrame(loop);
