"use strict";
(() => {
  // src/game.ts
  var PLAYER_BASE_HP = 100;
  var PLAYER_BASE_SPEED = 220;
  var PLAYER_RADIUS = 14;
  var PICKUP_BASE_RANGE = 60;
  var PICKUP_MAGNET_RANGE = 24;
  var BULLET_SPEED = 520;
  var INVULN_TIME = 0.6;
  var GRID_SIZE = 64;
  var COLORS = {
    bg: "#07071a",
    grid: "rgba(0, 245, 212, 0.07)",
    gridBright: "rgba(255, 61, 248, 0.12)",
    player: "#00f5d4",
    cyan: "#00f5d4",
    pink: "#ff3df8",
    red: "#ff3860",
    yellow: "#ffd93d",
    blue: "#5b7bff",
    purple: "#a855f7",
    playerGlow: "rgba(0, 245, 212, 0.5)",
    bullet: "#ffd93d",
    exp: "#00f5d4",
    enemyNormal: "#5b7bff",
    enemyFast: "#ff3df8",
    enemyTank: "#ff3860"
  };
  var canvas;
  var ctx;
  var viewW = 0;
  var viewH = 0;
  var keys = {};
  var scene = "MENU";
  var state = {
    time: 0,
    kills: 0,
    level: 1,
    exp: 0,
    expToNext: 10,
    player: null,
    enemies: [],
    bullets: [],
    orbs: [],
    particles: [],
    floatingTexts: [],
    blades: [],
    shockwaves: [],
    weapons: [],
    camera: { x: 0, y: 0 },
    difficulty: 1,
    spawnTimer: 0,
    spawnInterval: 1.5,
    spawnBatch: 3,
    hurtTimer: 0,
    shakeTime: 0,
    shakeMag: 0
  };
  var rand = (a, b) => a + Math.random() * (b - a);
  var randInt = (a, b) => Math.floor(rand(a, b + 1));
  var clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  var dist2 = (x1, y1, x2, y2) => {
    const dx = x1 - x2, dy = y1 - y2;
    return dx * dx + dy * dy;
  };
  function expForLevel(lv) {
    return Math.floor(8 + lv * 5 + lv * lv * 0.8);
  }
  function formatTime(t) {
    const m = Math.floor(t / 60);
    const s = Math.floor(t % 60);
    return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  }
  function fireMagicMissile() {
    const wpn = state.weapons.find((w) => w.id === "magic_missile");
    if (!wpn) return;
    const lv = wpn.level;
    const projCount = 1 + Math.floor((lv - 1) / 2);
    const dmg = (10 + (lv - 1) * 4) * state.player.damageMult;
    const enemies = state.enemies;
    if (enemies.length === 0) return;
    const px = state.player.pos.x, py = state.player.pos.y;
    const sorted = [...enemies].sort(
      (a, b) => dist2(px, py, a.pos.x, a.pos.y) - dist2(px, py, b.pos.x, b.pos.y)
    );
    const targets = sorted.slice(0, projCount);
    for (const tgt of targets) {
      const dx = tgt.pos.x - px, dy = tgt.pos.y - py;
      const d = Math.sqrt(dx * dx + dy * dy) || 1;
      state.bullets.push({
        pos: { x: px, y: py },
        vel: { x: dx / d * BULLET_SPEED, y: dy / d * BULLET_SPEED },
        radius: 6,
        damage: dmg,
        life: 2.2,
        color: COLORS.bullet,
        homing: true
      });
    }
    for (let i = 0; i < 6; i++) {
      const ang = Math.random() * Math.PI * 2;
      state.particles.push({
        pos: { x: px, y: py },
        vel: { x: Math.cos(ang) * 80, y: Math.sin(ang) * 80 },
        life: 0.25,
        maxLife: 0.25,
        color: COLORS.bullet,
        size: 3
      });
    }
  }
  function fireOrbitingBlades() {
    const wpn = state.weapons.find((w) => w.id === "orbiting_blades");
    if (!wpn) return;
    const lv = wpn.level;
    const desiredCount = Math.min(2 + (lv - 1), 8);
    while (state.blades.length < desiredCount) {
      state.blades.push({
        angle: state.blades.length / desiredCount * Math.PI * 2,
        dist: 70,
        radius: 14,
        damage: (12 + (lv - 1) * 3) * state.player.damageMult * 0.4,
        orbitSpeed: 3.2
      });
    }
    for (const b of state.blades) {
      b.damage = (12 + (lv - 1) * 3) * state.player.damageMult * 0.4;
      b.dist = 60 + lv * 4;
      b.radius = 12 + lv;
    }
  }
  function fireShockwave() {
    const wpn = state.weapons.find((w) => w.id === "shockwave");
    if (!wpn) return;
    const lv = wpn.level;
    const dmg = (20 + (lv - 1) * 6) * state.player.damageMult;
    state.shockwaves.push({
      radius: state.player.radius,
      maxRadius: 120 + lv * 15,
      damage: dmg,
      life: 0.5,
      hitSet: /* @__PURE__ */ new Set()
    });
  }
  function getWeaponCooldown(id, level) {
    const mult = state.player.attackSpeedMult;
    if (id === "magic_missile")
      return Math.max(0.12, (0.75 - (level - 1) * 0.08) / mult);
    if (id === "orbiting_blades") return 10;
    if (id === "shockwave")
      return Math.max(1, (3.5 - (level - 1) * 0.3) / mult);
    return 1;
  }
  function weaponName(id) {
    if (id === "magic_missile") return "\u9B54\u6CD5\u98DE\u5F39";
    if (id === "orbiting_blades") return "\u73AF\u7ED5\u98DE\u5200";
    if (id === "shockwave") return "\u9707\u8361\u6CE2";
    return id;
  }
  function buildUpgradePool() {
    const pool = [];
    const weaponsToOffer = () => {
      const owned = state.weapons.map((w) => w.id);
      return [...owned];
    };
    pool.push({
      id: "up_missile",
      name: "\u9B54\u6CD5\u98DE\u5F39 +",
      desc: "\u98DE\u5F39\u4F24\u5BB3+4\uFF0C\u6BCF2\u7EA7\u591A\u4E00\u53D1",
      icon: "\u26A1",
      rarity: 1,
      isAvailable: () => state.weapons.some((w) => w.id === "magic_missile"),
      apply: () => {
        const w = state.weapons.find((x) => x.id === "magic_missile");
        w.level++;
        w.cooldown = getWeaponCooldown(w.id, w.level);
        pushFloat(
          state.player.pos.x,
          state.player.pos.y - 30,
          "\u98DE\u5F39\u5347\u7EA7!",
          COLORS.bullet
        );
      }
    });
    pool.push({
      id: "up_blades",
      name: "\u73AF\u7ED5\u98DE\u5200 +",
      desc: "\u98DE\u5200\u6570\u91CF+1\uFF0C\u8303\u56F4+4",
      icon: "\u2726",
      rarity: 1,
      isAvailable: () => state.weapons.some((w) => w.id === "orbiting_blades"),
      apply: () => {
        const w = state.weapons.find((x) => x.id === "orbiting_blades");
        w.level++;
        pushFloat(
          state.player.pos.x,
          state.player.pos.y - 30,
          "\u98DE\u5200\u5347\u7EA7!",
          "#a855f7"
        );
      }
    });
    pool.push({
      id: "up_shock",
      name: "\u9707\u8361\u6CE2 +",
      desc: "\u9707\u8361\u6CE2\u4F24\u5BB3+6\uFF0C\u8303\u56F4+15",
      icon: "\u25CE",
      rarity: 1,
      isAvailable: () => state.weapons.some((w) => w.id === "shockwave"),
      apply: () => {
        const w = state.weapons.find((x) => x.id === "shockwave");
        w.level++;
        w.cooldown = getWeaponCooldown(w.id, w.level);
        pushFloat(
          state.player.pos.x,
          state.player.pos.y - 30,
          "\u9707\u8361\u6CE2\u5347\u7EA7!",
          "#5b7bff"
        );
      }
    });
    pool.push({
      id: "unlock_blades",
      name: "\u89E3\u9501\u6B66\u5668\uFF1A\u73AF\u7ED5\u98DE\u5200",
      desc: "\u5728\u89D2\u8272\u5468\u56F4\u53EC\u5524\u65CB\u8F6C\u98DE\u5200\u6301\u7EED\u4F24\u5BB3\u654C\u4EBA",
      icon: "\u2726",
      rarity: 2,
      isAvailable: () => !state.weapons.some((w) => w.id === "orbiting_blades") && state.level >= 2,
      apply: () => {
        state.weapons.push({
          id: "orbiting_blades",
          name: weaponName("orbiting_blades"),
          level: 1,
          cooldown: getWeaponCooldown("orbiting_blades", 1),
          timer: 0
        });
        fireOrbitingBlades();
        pushFloat(
          state.player.pos.x,
          state.player.pos.y - 30,
          "\u83B7\u5F97\u98DE\u5200!",
          "#a855f7"
        );
      }
    });
    pool.push({
      id: "unlock_shock",
      name: "\u89E3\u9501\u6B66\u5668\uFF1A\u9707\u8361\u6CE2",
      desc: "\u5468\u671F\u6027\u91CA\u653E\u73AF\u5F62\u51B2\u51FB\u6CE2\u51FB\u9000\u654C\u4EBA",
      icon: "\u25CE",
      rarity: 2,
      isAvailable: () => !state.weapons.some((w) => w.id === "shockwave") && state.level >= 3,
      apply: () => {
        state.weapons.push({
          id: "shockwave",
          name: weaponName("shockwave"),
          level: 1,
          cooldown: getWeaponCooldown("shockwave", 1),
          timer: 0
        });
        pushFloat(
          state.player.pos.x,
          state.player.pos.y - 30,
          "\u83B7\u5F97\u9707\u8361\u6CE2!",
          "#5b7bff"
        );
      }
    });
    pool.push({
      id: "atk_dmg",
      name: "\u5F3A\u5316\u653B\u51FB",
      desc: "\u6240\u6709\u6B66\u5668\u4F24\u5BB3 +20%",
      icon: "\u2694",
      rarity: 1,
      apply: () => {
        state.player.damageMult *= 1.2;
        pushFloat(
          state.player.pos.x,
          state.player.pos.y - 30,
          "\u4F24\u5BB3 +20%!",
          "#ff6b8a"
        );
      }
    });
    pool.push({
      id: "atk_spd",
      name: "\u6025\u901F\u5C04\u51FB",
      desc: "\u653B\u51FB\u901F\u5EA6 +20%",
      icon: "\u27EB",
      rarity: 1,
      apply: () => {
        state.player.attackSpeedMult *= 1.2;
        for (const w of state.weapons)
          w.cooldown = getWeaponCooldown(w.id, w.level);
        pushFloat(
          state.player.pos.x,
          state.player.pos.y - 30,
          "\u653B\u901F +20%!",
          COLORS.bullet
        );
      }
    });
    pool.push({
      id: "move_spd",
      name: "\u75BE\u884C\u4E4B\u9774",
      desc: "\u79FB\u52A8\u901F\u5EA6 +15%",
      icon: "\u27A4",
      rarity: 1,
      apply: () => {
        state.player.baseSpeed *= 1.15;
        state.player.speed = state.player.baseSpeed;
        pushFloat(
          state.player.pos.x,
          state.player.pos.y - 30,
          "\u79FB\u901F +15%!",
          COLORS.cyan
        );
      }
    });
    pool.push({
      id: "max_hp",
      name: "\u575A\u97E7\u4F53\u9B44",
      desc: "\u6700\u5927\u751F\u547D +25 \u5E76\u56DE\u6EE1",
      icon: "\u2665",
      rarity: 1,
      apply: () => {
        state.player.maxHp += 25;
        state.player.hp = state.player.maxHp;
        pushFloat(
          state.player.pos.x,
          state.player.pos.y - 30,
          "\u6700\u5927 HP +25!",
          COLORS.red
        );
      }
    });
    pool.push({
      id: "heal",
      name: "\u6CBB\u7597\u836F\u5242",
      desc: "\u7ACB\u5373\u6062\u590D 40% \u6700\u5927\u751F\u547D\u503C",
      icon: "\u271A",
      rarity: 1,
      apply: () => {
        state.player.hp = Math.min(
          state.player.maxHp,
          state.player.hp + state.player.maxHp * 0.4
        );
        pushFloat(
          state.player.pos.x,
          state.player.pos.y - 30,
          "\u56DE\u8840!",
          "#4ade80"
        );
      }
    });
    pool.push({
      id: "magnet",
      name: "\u78C1\u529B\u6838\u5FC3",
      desc: "\u62FE\u53D6\u8303\u56F4\u663E\u8457\u6269\u5927",
      icon: "\u25C9",
      rarity: 1,
      apply: () => {
        state.player.pickupRange *= 1.6;
        pushFloat(
          state.player.pos.x,
          state.player.pos.y - 30,
          "\u62FE\u53D6\u8303\u56F4\u2191!",
          COLORS.pink
        );
      }
    });
    return pool;
  }
  function pickUpgrades(n) {
    const pool = buildUpgradePool().filter(
      (u) => !u.isAvailable || u.isAvailable()
    );
    const chosen = [];
    const used = /* @__PURE__ */ new Set();
    const weighted = [];
    for (const u of pool) {
      const w = u.rarity === 1 ? 5 : 2;
      for (let i = 0; i < w; i++) weighted.push(u);
    }
    let attempts = 0;
    while (chosen.length < n && attempts < 50 && weighted.length > 0) {
      attempts++;
      const idx = randInt(0, weighted.length - 1);
      const cand = weighted[idx];
      if (used.has(cand.id)) continue;
      used.add(cand.id);
      chosen.push(cand);
    }
    return chosen;
  }
  function pushFloat(x, y, text, color) {
    state.floatingTexts.push({
      pos: { x, y },
      text,
      life: 0.9,
      color,
      vy: -40
    });
  }
  function spawnBurst(x, y, color, count, spd = 140) {
    for (let i = 0; i < count; i++) {
      const ang = Math.random() * Math.PI * 2;
      const s = rand(spd * 0.4, spd);
      state.particles.push({
        pos: { x, y },
        vel: { x: Math.cos(ang) * s, y: Math.sin(ang) * s },
        life: rand(0.3, 0.7),
        maxLife: 0.7,
        color,
        size: rand(2, 4)
      });
    }
  }
  function spawnEnemy() {
    const diff = state.difficulty;
    const px = state.player.pos.x, py = state.player.pos.y;
    const spawnRadius = Math.max(viewW, viewH) * 0.7 + 80;
    const ang = Math.random() * Math.PI * 2;
    const sx = px + Math.cos(ang) * spawnRadius;
    const sy = py + Math.sin(ang) * spawnRadius;
    let type = "normal";
    const r = Math.random();
    const fastW = Math.min(0.3, 0.05 + diff * 0.03);
    const tankW = Math.min(0.2, 0.02 + diff * 0.02);
    if (r < tankW) type = "tank";
    else if (r < tankW + fastW) type = "fast";
    let enemy;
    if (type === "fast") {
      enemy = {
        pos: { x: sx, y: sy },
        radius: 10,
        speed: 140 + diff * 6,
        hp: 12 * (1 + diff * 0.25),
        maxHp: 12 * (1 + diff * 0.25),
        damage: 8,
        type,
        color: COLORS.enemyFast,
        expValue: 2,
        hitFlash: 0
      };
    } else if (type === "tank") {
      enemy = {
        pos: { x: sx, y: sy },
        radius: 22,
        speed: 55 + diff * 2,
        hp: 55 * (1 + diff * 0.4),
        maxHp: 55 * (1 + diff * 0.4),
        damage: 18,
        type,
        color: COLORS.enemyTank,
        expValue: 6,
        hitFlash: 0
      };
    } else {
      enemy = {
        pos: { x: sx, y: sy },
        radius: 14,
        speed: 80 + diff * 4,
        hp: 20 * (1 + diff * 0.3),
        maxHp: 20 * (1 + diff * 0.3),
        damage: 10,
        type,
        color: COLORS.enemyNormal,
        expValue: 1,
        hitFlash: 0
      };
    }
    state.enemies.push(enemy);
  }
  function resetGame() {
    state.time = 0;
    state.kills = 0;
    state.level = 1;
    state.exp = 0;
    state.expToNext = expForLevel(1);
    state.enemies = [];
    state.bullets = [];
    state.orbs = [];
    state.particles = [];
    state.floatingTexts = [];
    state.blades = [];
    state.shockwaves = [];
    state.camera = { x: 0, y: 0 };
    state.difficulty = 1;
    state.spawnTimer = 0.5;
    state.spawnInterval = 1.6;
    state.spawnBatch = 3;
    state.hurtTimer = 0;
    state.shakeTime = 0;
    state.player = {
      pos: { x: 0, y: 0 },
      radius: PLAYER_RADIUS,
      speed: PLAYER_BASE_SPEED,
      baseSpeed: PLAYER_BASE_SPEED,
      hp: PLAYER_BASE_HP,
      maxHp: PLAYER_BASE_HP,
      invuln: 0,
      damageMult: 1,
      attackSpeedMult: 1,
      pickupRange: PICKUP_BASE_RANGE
    };
    state.weapons = [
      {
        id: "magic_missile",
        name: weaponName("magic_missile"),
        level: 1,
        cooldown: getWeaponCooldown("magic_missile", 1),
        timer: 0
      }
    ];
  }
  function update(dt) {
    if (scene !== "PLAYING") return;
    state.time += dt;
    state.difficulty = 1 + state.time / 55;
    state.spawnInterval = Math.max(0.25, 1.6 / (1 + state.difficulty * 0.4));
    state.spawnBatch = 2 + Math.floor(state.difficulty * 1.2);
    const p = state.player;
    let mx = 0, my = 0;
    if (keys["w"] || keys["arrowup"]) my -= 1;
    if (keys["s"] || keys["arrowdown"]) my += 1;
    if (keys["a"] || keys["arrowleft"]) mx -= 1;
    if (keys["d"] || keys["arrowright"]) mx += 1;
    if (mx !== 0 || my !== 0) {
      const mlen = Math.sqrt(mx * mx + my * my);
      mx /= mlen;
      my /= mlen;
      p.pos.x += mx * p.speed * dt;
      p.pos.y += my * p.speed * dt;
    }
    if (p.invuln > 0) p.invuln -= dt;
    state.camera.x += (p.pos.x - state.camera.x) * Math.min(1, dt * 8);
    state.camera.y += (p.pos.y - state.camera.y) * Math.min(1, dt * 8);
    for (const w of state.weapons) {
      w.timer -= dt;
      if (w.timer <= 0) {
        if (w.id === "magic_missile") fireMagicMissile();
        else if (w.id === "shockwave") fireShockwave();
        else if (w.id === "orbiting_blades") fireOrbitingBlades();
        w.timer = w.cooldown;
      }
    }
    for (const b of state.blades) {
      b.angle += b.orbitSpeed * dt;
    }
    for (const sw of state.shockwaves) {
      sw.life -= dt;
      sw.radius += (sw.maxRadius - sw.radius) * dt * 4;
    }
    state.shockwaves = state.shockwaves.filter((s) => s.life > 0);
    state.spawnTimer -= dt;
    if (state.spawnTimer <= 0) {
      for (let i = 0; i < state.spawnBatch; i++) spawnEnemy();
      state.spawnTimer = state.spawnInterval;
    }
    const pr = p.radius;
    for (const e of state.enemies) {
      if (e.hitFlash > 0) e.hitFlash -= dt;
      const dx = p.pos.x - e.pos.x, dy = p.pos.y - e.pos.y;
      const d2 = dx * dx + dy * dy;
      if (d2 > 1e-4) {
        const d = Math.sqrt(d2);
        let sx = 0, sy = 0;
        e.pos.x += dx / d * e.speed * dt;
        e.pos.y += dy / d * e.speed * dt;
      }
      const rr = e.radius + pr;
      if (d2 < rr * rr && p.invuln <= 0) {
        p.hp -= e.damage;
        p.invuln = INVULN_TIME;
        state.hurtTimer = 0.35;
        state.shakeTime = 0.25;
        state.shakeMag = 10;
        spawnBurst(p.pos.x, p.pos.y, COLORS.red, 14, 180);
        if (p.hp <= 0) {
          p.hp = 0;
          scene = "GAME_OVER";
          showGameOver();
        }
      }
    }
    for (const b of state.blades) {
      const bx = p.pos.x + Math.cos(b.angle) * b.dist;
      const by = p.pos.y + Math.sin(b.angle) * b.dist;
      const br = b.radius;
      for (const e of state.enemies) {
        const dx = bx - e.pos.x, dy = by - e.pos.y;
        const rr = br + e.radius;
        if (dx * dx + dy * dy < rr * rr) {
          if (e.hitFlash <= 0) {
            damageEnemy(e, b.damage, bx, by);
          }
        }
      }
    }
    for (const sw of state.shockwaves) {
      for (let i = 0; i < state.enemies.length; i++) {
        const e = state.enemies[i];
        if (sw.hitSet.has(i)) continue;
        const dx = e.pos.x - p.pos.x, dy = e.pos.y - p.pos.y;
        const d = Math.sqrt(dx * dx + dy * dy);
        if (d <= sw.radius) {
          sw.hitSet.add(i);
          damageEnemy(e, sw.damage, e.pos.x, e.pos.y);
          const kb = 200;
          const inv = d < 0.1 ? 1 : 1 / d;
          e.pos.x += dx * inv * kb * 0.02;
          e.pos.y += dy * inv * kb * 0.02;
        }
      }
    }
    for (const bu of state.bullets) {
      bu.life -= dt;
      if (bu.homing) {
        let best = null;
        let bd = Infinity;
        for (const e of state.enemies) {
          const d = dist2(bu.pos.x, bu.pos.y, e.pos.x, e.pos.y);
          if (d < bd) {
            bd = d;
            best = e;
          }
        }
        if (best) {
          const dx = best.pos.x - bu.pos.x, dy = best.pos.y - bu.pos.y;
          const d = Math.sqrt(dx * dx + dy * dy) || 1;
          const tx = dx / d, ty = dy / d;
          const speed = Math.sqrt(bu.vel.x * bu.vel.x + bu.vel.y * bu.vel.y);
          bu.vel.x += (tx * speed - bu.vel.x) * Math.min(1, dt * 6);
          bu.vel.y += (ty * speed - bu.vel.y) * Math.min(1, dt * 6);
        }
      }
      bu.pos.x += bu.vel.x * dt;
      bu.pos.y += bu.vel.y * dt;
    }
    state.bullets = state.bullets.filter((b) => b.life > 0);
    for (const bu of state.bullets) {
      for (const e of state.enemies) {
        const rr = bu.radius + e.radius;
        if (dist2(bu.pos.x, bu.pos.y, e.pos.x, e.pos.y) < rr * rr) {
          damageEnemy(e, bu.damage, bu.pos.x, bu.pos.y);
          bu.life = 0;
          spawnBurst(bu.pos.x, bu.pos.y, bu.color, 5, 120);
          break;
        }
      }
    }
    state.bullets = state.bullets.filter((b) => b.life > 0);
    const alive = [];
    for (const e of state.enemies) {
      if (e.hp > 0) {
        alive.push(e);
      } else {
        state.kills++;
        spawnBurst(e.pos.x, e.pos.y, e.color, 16, 200);
        const drops = e.type === "tank" ? 3 : 1;
        for (let i = 0; i < drops; i++) {
          state.orbs.push({
            pos: { x: e.pos.x + rand(-8, 8), y: e.pos.y + rand(-8, 8) },
            value: Math.ceil(e.expValue / drops),
            radius: 5
          });
        }
      }
    }
    state.enemies = alive;
    for (const o of state.orbs) {
      const dx = p.pos.x - o.pos.x, dy = p.pos.y - o.pos.y;
      const d2 = dx * dx + dy * dy;
      const range = p.pickupRange;
      if (d2 < range * range) {
        const d = Math.sqrt(d2) || 1;
        const pullSpeed = d < PICKUP_MAGNET_RANGE * PICKUP_MAGNET_RANGE ? 520 : 260;
        o.pos.x += dx / d * pullSpeed * dt;
        o.pos.y += dy / d * pullSpeed * dt;
        if (d < p.radius + o.radius + 4) {
          state.exp += o.value;
          o.value = -1;
          spawnBurst(o.pos.x, o.pos.y, COLORS.exp, 4, 80);
        }
      }
    }
    state.orbs = state.orbs.filter((o) => o.value > 0);
    while (state.exp >= state.expToNext) {
      state.exp -= state.expToNext;
      state.level++;
      state.expToNext = expForLevel(state.level);
      scene = "LEVEL_UP";
      showLevelUp();
      break;
    }
    for (const pa of state.particles) {
      pa.life -= dt;
      pa.pos.x += pa.vel.x * dt;
      pa.pos.y += pa.vel.y * dt;
      pa.vel.x *= 0.9;
      pa.vel.y *= 0.9;
    }
    state.particles = state.particles.filter((pa) => pa.life > 0);
    for (const ft of state.floatingTexts) {
      ft.life -= dt;
      ft.pos.y += ft.vy * dt;
      ft.vy *= 0.96;
    }
    state.floatingTexts = state.floatingTexts.filter((f) => f.life > 0);
    if (state.hurtTimer > 0) state.hurtTimer -= dt;
    if (state.shakeTime > 0) state.shakeTime -= dt;
    updateHUD();
  }
  function damageEnemy(e, dmg, fx, fy) {
    e.hp -= dmg;
    e.hitFlash = 0.1;
    pushFloat(fx, fy - 4, String(Math.ceil(dmg)), "#ffffff");
  }
  function render() {
    ctx.fillStyle = COLORS.bg;
    ctx.fillRect(0, 0, viewW, viewH);
    if (scene === "MENU") {
      drawMenuBackdrop();
      return;
    }
    const cam = state.camera;
    let shakeX = 0, shakeY = 0;
    if (state.shakeTime > 0) {
      shakeX = (Math.random() - 0.5) * state.shakeMag;
      shakeY = (Math.random() - 0.5) * state.shakeMag;
    }
    const offX = viewW / 2 - cam.x + shakeX;
    const offY = viewH / 2 - cam.y + shakeY;
    drawGrid(offX, offY);
    ctx.save();
    ctx.translate(offX, offY);
    for (const o of state.orbs) {
      drawGlowCircle(o.pos.x, o.pos.y, o.radius, COLORS.exp, 12);
    }
    for (const sw of state.shockwaves) {
      const alpha = clamp(sw.life / 0.5, 0, 1);
      ctx.strokeStyle = `rgba(91,123,255,${alpha * 0.8})`;
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(state.player.pos.x, state.player.pos.y, sw.radius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = `rgba(91,123,255,${alpha * 0.3})`;
      ctx.lineWidth = 12;
      ctx.stroke();
    }
    for (const e of state.enemies) {
      const col = e.hitFlash > 0 ? "#ffffff" : e.color;
      drawGlowCircle(e.pos.x, e.pos.y, e.radius, col, e.radius * 0.9);
      if (e.hp < e.maxHp) {
        const bw = e.radius * 2;
        const bh = 3;
        const bx = e.pos.x - bw / 2;
        const by = e.pos.y - e.radius - 8;
        ctx.fillStyle = "rgba(0,0,0,0.6)";
        ctx.fillRect(bx, by, bw, bh);
        ctx.fillStyle = col;
        ctx.fillRect(bx, by, bw * (e.hp / e.maxHp), bh);
      }
    }
    for (const b of state.bullets) {
      drawGlowCircle(b.pos.x, b.pos.y, b.radius, b.color, 14);
      ctx.strokeStyle = `${b.color}`;
      ctx.globalAlpha = 0.45;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(b.pos.x, b.pos.y);
      ctx.lineTo(b.pos.x - b.vel.x * 0.03, b.pos.y - b.vel.y * 0.03);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
    for (const bl of state.blades) {
      const bx = state.player.pos.x + Math.cos(bl.angle) * bl.dist;
      const by = state.player.pos.y + Math.sin(bl.angle) * bl.dist;
      ctx.save();
      ctx.translate(bx, by);
      ctx.rotate(bl.angle * 2);
      ctx.shadowColor = "#a855f7";
      ctx.shadowBlur = 15;
      ctx.fillStyle = "#e9d5ff";
      ctx.beginPath();
      ctx.moveTo(0, -bl.radius);
      ctx.lineTo(bl.radius * 0.45, 0);
      ctx.lineTo(0, bl.radius);
      ctx.lineTo(-bl.radius * 0.45, 0);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = "#a855f7";
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.shadowBlur = 0;
      ctx.restore();
    }
    const p = state.player;
    const blink = p.invuln > 0 && Math.floor(p.invuln * 20) % 2 === 0;
    if (!blink) {
      ctx.save();
      const grd = ctx.createRadialGradient(
        p.pos.x,
        p.pos.y,
        0,
        p.pos.x,
        p.pos.y,
        p.radius * 2.5
      );
      grd.addColorStop(0, "rgba(0,245,212,0.3)");
      grd.addColorStop(1, "rgba(0,245,212,0)");
      ctx.fillStyle = grd;
      ctx.beginPath();
      ctx.arc(p.pos.x, p.pos.y, p.radius * 2.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      drawGlowCircle(p.pos.x, p.pos.y, p.radius, COLORS.player, 18);
      ctx.strokeStyle = "rgba(0,245,212,0.07)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(p.pos.x, p.pos.y, p.pickupRange, 0, Math.PI * 2);
      ctx.stroke();
    }
    for (const pa of state.particles) {
      const a = clamp(pa.life / pa.maxLife, 0, 1);
      ctx.globalAlpha = a;
      ctx.fillStyle = pa.color;
      ctx.beginPath();
      ctx.arc(pa.pos.x, pa.pos.y, pa.size, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
    }
    ctx.font = 'bold 14px "Courier New", monospace';
    ctx.textAlign = "center";
    for (const ft of state.floatingTexts) {
      const a = clamp(ft.life / 0.9, 0, 1);
      ctx.globalAlpha = a;
      ctx.fillStyle = "#000";
      ctx.fillText(ft.text, ft.pos.x + 1, ft.pos.y + 1);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, ft.pos.x, ft.pos.y);
      ctx.globalAlpha = 1;
    }
    ctx.restore();
    const vg = document.getElementById("hurtVignette");
    if (state.hurtTimer > 0) vg.classList.add("hit");
    else vg.classList.remove("hit");
  }
  function drawMenuBackdrop() {
    drawGrid(viewW / 2, viewH / 2);
  }
  function drawGrid(offX, offY) {
    ctx.strokeStyle = COLORS.grid;
    ctx.lineWidth = 1;
    ctx.beginPath();
    const startX = Math.floor(-offX / GRID_SIZE) * GRID_SIZE;
    const startY = Math.floor(-offY / GRID_SIZE) * GRID_SIZE;
    for (let x = startX; x < viewW - offX + GRID_SIZE; x += GRID_SIZE) {
      ctx.moveTo(x + offX, 0);
      ctx.lineTo(x + offX, viewH);
    }
    for (let y = startY; y < viewH - offY + GRID_SIZE; y += GRID_SIZE) {
      ctx.moveTo(0, y + offY);
      ctx.lineTo(viewW, y + offY);
    }
    ctx.stroke();
    ctx.strokeStyle = COLORS.gridBright;
    ctx.beginPath();
    for (let x = startX; x < viewW - offX + GRID_SIZE; x += GRID_SIZE * 4) {
      ctx.moveTo(x + offX, 0);
      ctx.lineTo(x + offX, viewH);
    }
    for (let y = startY; y < viewH - offY + GRID_SIZE; y += GRID_SIZE * 4) {
      ctx.moveTo(0, y + offY);
      ctx.lineTo(viewW, y + offY);
    }
    ctx.stroke();
  }
  function drawGlowCircle(x, y, r, color, glow) {
    ctx.save();
    ctx.shadowColor = color;
    ctx.shadowBlur = glow;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.fillStyle = "rgba(255,255,255,0.5)";
    ctx.beginPath();
    ctx.arc(x - r * 0.2, y - r * 0.2, r * 0.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  var timeVal = document.getElementById("timeVal");
  var killsVal = document.getElementById("killsVal");
  var hpFill = document.getElementById("hpFill");
  var hpText = document.getElementById("hpText");
  var lvlVal = document.getElementById("lvlVal");
  var expFill = document.getElementById("expFill");
  var expText = document.getElementById("expText");
  var weaponList = document.getElementById("weaponList");
  function updateHUD() {
    timeVal.textContent = formatTime(state.time);
    killsVal.textContent = String(state.kills);
    const p = state.player;
    hpFill.style.width = `${Math.max(0, p.hp / p.maxHp * 100)}%`;
    hpText.textContent = `${Math.max(0, Math.ceil(p.hp))} / ${Math.ceil(p.maxHp)}`;
    lvlVal.textContent = String(state.level);
    expFill.style.width = `${Math.min(100, state.exp / state.expToNext * 100)}%`;
    expText.textContent = `${state.exp} / ${state.expToNext}`;
    if (weaponList.childElementCount !== state.weapons.length) {
      weaponList.innerHTML = "";
      for (const w of state.weapons) {
        const div = document.createElement("div");
        div.className = "wpn-chip";
        div.id = `wpn-${w.id}`;
        weaponList.appendChild(div);
      }
    }
    for (const w of state.weapons) {
      const el = document.getElementById(`wpn-${w.id}`);
      if (el) el.textContent = `${w.name} Lv.${w.level}`;
    }
  }
  var cardsContainer = document.getElementById("cardsContainer");
  var levelUpScreen = document.getElementById("levelUpScreen");
  function showLevelUp() {
    const choices = pickUpgrades(3);
    cardsContainer.innerHTML = "";
    choices.forEach((u, i) => {
      const card = document.createElement("div");
      card.className = "card";
      card.innerHTML = `
      <div class="card-icon">${u.icon}</div>
      <div class="card-name">${u.name}</div>
      <div class="card-desc">${u.desc}</div>
    `;
      card.addEventListener("click", () => {
        u.apply();
        levelUpScreen.classList.remove("active");
        scene = "PLAYING";
        updateHUD();
      });
      cardsContainer.appendChild(card);
    });
    levelUpScreen.classList.add("active");
  }
  var gameOverScreen = document.getElementById("gameOverScreen");
  var finalTime = document.getElementById("finalTime");
  var finalKills = document.getElementById("finalKills");
  var finalLevel = document.getElementById("finalLevel");
  function showGameOver() {
    finalTime.textContent = formatTime(state.time);
    finalKills.textContent = String(state.kills);
    finalLevel.textContent = String(state.level);
    gameOverScreen.classList.add("active");
  }
  var lastTime = 0;
  function loop(ts) {
    if (!lastTime) lastTime = ts;
    const dt = Math.min(0.05, (ts - lastTime) / 1e3);
    lastTime = ts;
    update(dt);
    render();
    requestAnimationFrame(loop);
  }
  function resize() {
    viewW = window.innerWidth;
    viewH = window.innerHeight;
    canvas.width = viewW;
    canvas.height = viewH;
  }
  function startGame() {
    resetGame();
    document.getElementById("menuScreen").classList.remove("active");
    gameOverScreen.classList.remove("active");
    levelUpScreen.classList.remove("active");
    scene = "PLAYING";
    updateHUD();
  }
  window.addEventListener("keydown", (e) => {
    keys[e.key.toLowerCase()] = true;
  });
  window.addEventListener("keyup", (e) => {
    keys[e.key.toLowerCase()] = false;
  });
  window.addEventListener("resize", resize);
  document.getElementById("startBtn").addEventListener("click", startGame);
  document.getElementById("restartBtn").addEventListener("click", startGame);
  canvas = document.getElementById("game");
  ctx = canvas.getContext("2d");
  resize();
  resetGame();
  scene = "MENU";
  render();
  requestAnimationFrame(loop);
})();
