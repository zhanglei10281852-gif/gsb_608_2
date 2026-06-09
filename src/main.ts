// ================================================================
//  SURVIVORS-LIKE 2D 生存小游戏
//  纯 HTML5 Canvas + TypeScript 实现
// ================================================================

// ======================== CONSTANTS ========================
const MAP_W = 5000;
const MAP_H = 5000;
const GRID_SIZE = 100;
const PLAYER_BASE_SPEED = 200;
const PLAYER_BASE_HP = 100;
const PLAYER_BASE_PICKUP = 80;
const PLAYER_INVINCIBLE_TIME = 0.6;
const XP_BASE = 20;
const XP_PER_LEVEL = 15;
const MAX_ENEMIES = 300;
const MAX_PROJECTILES = 200;
const MAX_ORBS = 500;
const MAX_PARTICLES = 300;
const MAX_DMG_NUMBERS = 100;
const CAMERA_LERP = 5;

// ======================== VECTOR2 ========================
class Vec2 {
  constructor(
    public x = 0,
    public y = 0,
  ) {}
  add(v: Vec2) {
    return new Vec2(this.x + v.x, this.y + v.y);
  }
  sub(v: Vec2) {
    return new Vec2(this.x - v.x, this.y - v.y);
  }
  scale(s: number) {
    return new Vec2(this.x * s, this.y * s);
  }
  len() {
    return Math.sqrt(this.x * this.x + this.y * this.y);
  }
  lenSq() {
    return this.x * this.x + this.y * this.y;
  }
  norm() {
    const l = this.len();
    return l > 0 ? this.scale(1 / l) : new Vec2();
  }
  distTo(v: Vec2) {
    return this.sub(v).len();
  }
  distSqTo(v: Vec2) {
    return this.sub(v).lenSq();
  }
  clone() {
    return new Vec2(this.x, this.y);
  }
  static fromAngle(a: number) {
    return new Vec2(Math.cos(a), Math.sin(a));
  }
  static dot(a: Vec2, b: Vec2) {
    return a.x * b.x + a.y * b.y;
  }
}

// ======================== INPUT MANAGER ========================
class InputManager {
  keys = new Set<string>();
  mouseX = 0;
  mouseY = 0;
  mouseClicked = false;

  constructor() {
    window.addEventListener("keydown", (e) => {
      this.keys.add(e.code);
      if (
        ["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space"].includes(
          e.code,
        )
      ) {
        e.preventDefault();
      }
    });
    window.addEventListener("keyup", (e) => this.keys.delete(e.code));
    window.addEventListener("mousemove", (e) => {
      this.mouseX = e.clientX;
      this.mouseY = e.clientY;
    });
    window.addEventListener("mousedown", () => {
      this.mouseClicked = true;
    });
  }

  isDown(code: string) {
    return this.keys.has(code);
  }
  consumeClick() {
    const v = this.mouseClicked;
    this.mouseClicked = false;
    return v;
  }

  getMoveDir(): Vec2 {
    let dx = 0,
      dy = 0;
    if (this.isDown("KeyW") || this.isDown("ArrowUp")) dy -= 1;
    if (this.isDown("KeyS") || this.isDown("ArrowDown")) dy += 1;
    if (this.isDown("KeyA") || this.isDown("ArrowLeft")) dx -= 1;
    if (this.isDown("KeyD") || this.isDown("ArrowRight")) dx += 1;
    if (dx === 0 && dy === 0) return new Vec2();
    return new Vec2(dx, dy).norm();
  }
}

// ======================== CAMERA ========================
class Camera {
  x = 0;
  y = 0;
  w = 0;
  h = 0;
  shakeX = 0;
  shakeY = 0;
  shakeIntensity = 0;

  follow(target: Vec2, dt: number) {
    const t = 1 - Math.exp(-CAMERA_LERP * dt);
    this.x += (target.x - this.x) * t;
    this.y += (target.y - this.y) * t;
    if (this.shakeIntensity > 0) {
      this.shakeX = (Math.random() - 0.5) * this.shakeIntensity * 2;
      this.shakeY = (Math.random() - 0.5) * this.shakeIntensity * 2;
      this.shakeIntensity *= Math.pow(0.05, dt);
      if (this.shakeIntensity < 0.5) this.shakeIntensity = 0;
    } else {
      this.shakeX = 0;
      this.shakeY = 0;
    }
  }

  addShake(intensity: number) {
    this.shakeIntensity = Math.max(this.shakeIntensity, intensity);
  }

  worldToScreen(p: Vec2) {
    return new Vec2(
      p.x - this.x + this.w / 2 + this.shakeX,
      p.y - this.y + this.h / 2 + this.shakeY,
    );
  }

  isVisible(p: Vec2, margin = 50) {
    const s = this.worldToScreen(p);
    return (
      s.x > -margin &&
      s.x < this.w + margin &&
      s.y > -margin &&
      s.y < this.h + margin
    );
  }

  resize(w: number, h: number) {
    this.w = w;
    this.h = h;
  }
}

// ======================== DAMAGE NUMBER ========================
class DamageNumber {
  lifetime = 0.6;
  age = 0;
  constructor(
    public pos: Vec2,
    public value: number,
    public color = "#fff",
  ) {}

  update(dt: number) {
    this.age += dt;
    this.pos.y -= 40 * dt;
  }

  isDead() {
    return this.age >= this.lifetime;
  }

  draw(ctx: CanvasRenderingContext2D, cam: Camera) {
    const s = cam.worldToScreen(this.pos);
    const alpha = 1 - this.age / this.lifetime;
    ctx.globalAlpha = alpha;
    ctx.fillStyle = this.color;
    ctx.font = "bold 14px monospace";
    ctx.textAlign = "center";
    ctx.fillText(Math.round(this.value).toString(), s.x, s.y);
    ctx.globalAlpha = 1;
  }
}

// ======================== PARTICLE ========================
class Particle {
  lifetime: number;
  age = 0;
  constructor(
    public pos: Vec2,
    public vel: Vec2,
    public color: string,
    public size: number,
    lt = 0.4,
  ) {
    this.lifetime = lt;
  }

  update(dt: number) {
    this.age += dt;
    this.pos = this.pos.add(this.vel.scale(dt));
    this.vel = this.vel.scale(Math.pow(0.02, dt));
  }

  isDead() {
    return this.age >= this.lifetime;
  }

  draw(ctx: CanvasRenderingContext2D, cam: Camera) {
    const s = cam.worldToScreen(this.pos);
    const alpha = 1 - this.age / this.lifetime;
    const sz = this.size * (1 - (this.age / this.lifetime) * 0.5);
    ctx.globalAlpha = alpha;
    ctx.fillStyle = this.color;
    ctx.beginPath();
    ctx.arc(s.x, s.y, sz, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
  }
}

// ======================== ENEMY ========================
enum EnemyType {
  Normal,
  Fast,
  Tank,
}

const ENEMY_DEFS = {
  [EnemyType.Normal]: {
    hp: 30,
    speed: 80,
    damage: 10,
    radius: 14,
    xp: 10,
    color: "#66bb6a",
    name: "小怪",
  },
  [EnemyType.Fast]: {
    hp: 15,
    speed: 170,
    damage: 8,
    radius: 10,
    xp: 8,
    color: "#fdd835",
    name: "快速怪",
  },
  [EnemyType.Tank]: {
    hp: 100,
    speed: 45,
    damage: 25,
    radius: 22,
    xp: 25,
    color: "#ef5350",
    name: "重装怪",
  },
};

let _enemyIdCounter = 0;

class Enemy {
  id: number;
  type: EnemyType;
  pos: Vec2;
  hp: number;
  maxHp: number;
  speed: number;
  damage: number;
  radius: number;
  xpValue: number;
  color: string;
  flashTimer = 0;
  knockbackVel = new Vec2();
  knockbackTimer = 0;
  killed = false;

  constructor(type: EnemyType, pos: Vec2, diffMul: number) {
    this.id = ++_enemyIdCounter;
    const d = ENEMY_DEFS[type];
    this.type = type;
    this.pos = pos;
    this.maxHp = d.hp * diffMul;
    this.hp = this.maxHp;
    this.speed = d.speed * (1 + (diffMul - 1) * 0.3);
    this.damage = d.damage * diffMul;
    this.radius = d.radius;
    this.xpValue = Math.round(d.xp * diffMul);
    this.color = d.color;
  }

  update(dt: number, playerPos: Vec2) {
    if (this.knockbackTimer > 0) {
      this.knockbackTimer -= dt;
      this.pos = this.pos.add(this.knockbackVel.scale(dt));
      this.knockbackVel = this.knockbackVel.scale(Math.pow(0.001, dt));
    }
    const dir = playerPos.sub(this.pos).norm();
    this.pos = this.pos.add(dir.scale(this.speed * dt));
    this.pos.x = Math.max(
      this.radius,
      Math.min(MAP_W - this.radius, this.pos.x),
    );
    this.pos.y = Math.max(
      this.radius,
      Math.min(MAP_H - this.radius, this.pos.y),
    );
    if (this.flashTimer > 0) this.flashTimer -= dt;
  }

  takeDamage(amount: number, fromPos?: Vec2) {
    this.hp -= amount;
    this.flashTimer = 0.1;
    if (fromPos) {
      const kb = this.pos.sub(fromPos).norm().scale(200);
      this.knockbackVel = kb;
      this.knockbackTimer = 0.15;
    }
  }

  draw(ctx: CanvasRenderingContext2D, cam: Camera) {
    const s = cam.worldToScreen(this.pos);
    const c = this.flashTimer > 0 ? "#fff" : this.color;
    ctx.fillStyle = c;
    ctx.beginPath();
    ctx.arc(s.x, s.y, this.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "rgba(0,0,0,0.3)";
    ctx.lineWidth = 2;
    ctx.stroke();
    if (this.type === EnemyType.Tank) {
      ctx.strokeStyle = this.flashTimer > 0 ? "#fff" : "#b71c1c";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(s.x, s.y, this.radius * 0.6, 0, Math.PI * 2);
      ctx.stroke();
    }
    if (this.type === EnemyType.Fast) {
      ctx.fillStyle = this.flashTimer > 0 ? "#fff" : "#f9a825";
      ctx.beginPath();
      const r = this.radius * 0.4;
      ctx.moveTo(s.x, s.y - r);
      ctx.lineTo(s.x + r, s.y + r);
      ctx.lineTo(s.x - r, s.y + r);
      ctx.closePath();
      ctx.fill();
    }
    if (this.hp < this.maxHp) {
      const bw = this.radius * 2;
      const bh = 4;
      const bx = s.x - bw / 2;
      const by = s.y - this.radius - 8;
      ctx.fillStyle = "#333";
      ctx.fillRect(bx, by, bw, bh);
      ctx.fillStyle = "#ef5350";
      ctx.fillRect(bx, by, bw * (this.hp / this.maxHp), bh);
    }
  }
}

// ======================== PROJECTILE ========================
enum WeaponType {
  MagicMissile,
  Fireball,
  LightningRing,
  IceShard,
}

class Projectile {
  pos: Vec2;
  vel: Vec2;
  damage: number;
  radius: number;
  lifetime: number;
  age = 0;
  piercing: number;
  hitSet: Set<number> = new Set<number>();
  weaponType: WeaponType;
  aoeRadius = 0;
  trail: Vec2[] = [];

  constructor(
    pos: Vec2,
    vel: Vec2,
    damage: number,
    radius: number,
    lifetime: number,
    weaponType: WeaponType,
    piercing = 0,
    aoeRadius = 0,
  ) {
    this.pos = pos;
    this.vel = vel;
    this.damage = damage;
    this.radius = radius;
    this.lifetime = lifetime;
    this.weaponType = weaponType;
    this.piercing = piercing;
    this.aoeRadius = aoeRadius;
  }

  update(dt: number) {
    this.age += dt;
    this.trail.push(this.pos.clone());
    if (this.trail.length > 6) this.trail.shift();
    this.pos = this.pos.add(this.vel.scale(dt));
  }

  isDead() {
    return this.age >= this.lifetime;
  }

  canHit(enemy: Enemy) {
    return !this.hitSet.has(enemy.id);
  }

  markHit(enemy: Enemy) {
    this.hitSet.add(enemy.id);
    this.piercing--;
  }

  draw(ctx: CanvasRenderingContext2D, cam: Camera) {
    const s = cam.worldToScreen(this.pos);
    const colors: Record<number, { fill: string; glow: string }> = {
      [WeaponType.MagicMissile]: { fill: "#00e5ff", glow: "#00e5ff" },
      [WeaponType.Fireball]: { fill: "#ff6d00", glow: "#ff6d00" },
      [WeaponType.IceShard]: { fill: "#80deea", glow: "#80deea" },
    };
    const c = colors[this.weaponType] || colors[WeaponType.MagicMissile];

    for (let i = 0; i < this.trail.length; i++) {
      const ts = cam.worldToScreen(this.trail[i]);
      const alpha = (i / this.trail.length) * 0.3;
      ctx.globalAlpha = alpha;
      ctx.fillStyle = c.fill;
      ctx.beginPath();
      ctx.arc(ts.x, ts.y, this.radius * 0.6, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    ctx.shadowColor = c.glow;
    ctx.shadowBlur = 12;
    ctx.fillStyle = c.fill;
    ctx.beginPath();
    ctx.arc(s.x, s.y, this.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;

    if (this.weaponType === WeaponType.Fireball) {
      ctx.fillStyle = "#ffab40";
      ctx.beginPath();
      ctx.arc(s.x, s.y, this.radius * 0.5, 0, Math.PI * 2);
      ctx.fill();
    }
    if (this.weaponType === WeaponType.IceShard) {
      ctx.strokeStyle = "#e0f7fa";
      ctx.lineWidth = 2;
      const a = Math.atan2(this.vel.y, this.vel.x);
      ctx.beginPath();
      ctx.moveTo(
        s.x - Math.cos(a) * this.radius * 1.5,
        s.y - Math.sin(a) * this.radius * 1.5,
      );
      ctx.lineTo(
        s.x + Math.cos(a) * this.radius * 1.5,
        s.y + Math.sin(a) * this.radius * 1.5,
      );
      ctx.stroke();
    }
  }
}

// ======================== EXP ORB ========================
class ExpOrb {
  pos: Vec2;
  value: number;
  radius: number;
  attracted = false;
  age = 0;

  constructor(pos: Vec2, value: number) {
    this.pos = pos;
    this.value = value;
    this.radius = Math.min(4 + value / 10, 8);
  }

  update(dt: number, playerPos: Vec2, pickupRange: number) {
    this.age += dt;
    const dist = this.pos.distTo(playerPos);
    if (dist < pickupRange) {
      this.attracted = true;
    }
    if (this.attracted) {
      const dir = playerPos.sub(this.pos).norm();
      const speed = Math.max(400, 800 - dist);
      this.pos = this.pos.add(dir.scale(speed * dt));
    }
  }

  draw(ctx: CanvasRenderingContext2D, cam: Camera) {
    const s = cam.worldToScreen(this.pos);
    const pulse = 1 + Math.sin(this.age * 6) * 0.15;
    const r = this.radius * pulse;
    ctx.shadowColor = "#76ff03";
    ctx.shadowBlur = 8;
    ctx.fillStyle = "#76ff03";
    ctx.beginPath();
    ctx.arc(s.x, s.y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.fillStyle = "#b2ff59";
    ctx.beginPath();
    ctx.arc(s.x, s.y, r * 0.5, 0, Math.PI * 2);
    ctx.fill();
  }
}

// ======================== WEAPON ========================
const WEAPON_DEFS = {
  [WeaponType.MagicMissile]: {
    damage: 15,
    cooldown: 1.0,
    speed: 400,
    radius: 5,
    lifetime: 3,
    piercing: 0,
    aoe: 0,
    name: "魔法飞弹",
    color: "#00e5ff",
  },
  [WeaponType.Fireball]: {
    damage: 25,
    cooldown: 2.0,
    speed: 300,
    radius: 8,
    lifetime: 3,
    piercing: 0,
    aoe: 80,
    name: "火球术",
    color: "#ff6d00",
  },
  [WeaponType.LightningRing]: {
    damage: 12,
    cooldown: 1.5,
    speed: 0,
    radius: 0,
    lifetime: 0,
    piercing: 99,
    aoe: 150,
    name: "闪电环",
    color: "#fff176",
  },
  [WeaponType.IceShard]: {
    damage: 12,
    cooldown: 0.8,
    speed: 350,
    radius: 4,
    lifetime: 3,
    piercing: 3,
    aoe: 0,
    name: "冰锥",
    color: "#80deea",
  },
};

class Weapon {
  type: WeaponType;
  level = 1;
  cooldown: number;
  timer = 0;
  damage: number;
  projectileSpeed: number;
  projectileCount = 1;
  radius: number;
  lifetime: number;
  piercing: number;
  aoeRadius: number;
  name: string;
  color: string;
  lightningTargets: Vec2[] = [];
  lightningTimer = 0;

  constructor(type: WeaponType) {
    const d = WEAPON_DEFS[type];
    this.type = type;
    this.cooldown = d.cooldown;
    this.damage = d.damage;
    this.projectileSpeed = d.speed;
    this.radius = d.radius;
    this.lifetime = d.lifetime;
    this.piercing = d.piercing;
    this.aoeRadius = d.aoe;
    this.name = d.name;
    this.color = d.color;
  }

  update(
    dt: number,
    playerPos: Vec2,
    enemies: Enemy[],
    dmgMul: number,
  ): Projectile[] {
    const newProjectiles: Projectile[] = [];
    this.timer -= dt;
    if (this.lightningTimer > 0) this.lightningTimer -= dt;
    this.lightningTargets = [];

    if (this.timer <= 0) {
      this.timer = this.cooldown;
      const sorted = [...enemies].sort(
        (a, b) => a.pos.distSqTo(playerPos) - b.pos.distSqTo(playerPos),
      );

      if (this.type === WeaponType.LightningRing) {
        const targets = sorted
          .filter((e) => e.pos.distTo(playerPos) <= this.aoeRadius)
          .slice(0, 3 + this.level);
        this.lightningTargets = targets.map((e) => e.pos.clone());
        this.lightningTimer = 0.15;
        for (const e of targets) {
          e.takeDamage(this.damage * dmgMul, playerPos);
        }
      } else {
        const count = this.projectileCount;
        for (let i = 0; i < count; i++) {
          const target = sorted[i % Math.max(1, sorted.length)];
          if (!target) continue;
          let angle = Math.atan2(
            target.pos.y - playerPos.y,
            target.pos.x - playerPos.x,
          );
          if (count > 1) {
            const spread = 0.3;
            angle += (i - (count - 1) / 2) * spread;
          }
          const vel = Vec2.fromAngle(angle).scale(this.projectileSpeed);
          const p = new Projectile(
            playerPos.clone(),
            vel,
            this.damage * dmgMul,
            this.radius,
            this.lifetime,
            this.type,
            this.piercing,
            this.aoeRadius,
          );
          newProjectiles.push(p);
        }
      }
    }
    return newProjectiles;
  }

  drawLightning(ctx: CanvasRenderingContext2D, cam: Camera, playerPos: Vec2) {
    if (this.lightningTimer <= 0) return;
    const alpha = this.lightningTimer / 0.15;
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = "#fff176";
    ctx.lineWidth = 3;
    ctx.shadowColor = "#fff176";
    ctx.shadowBlur = 15;
    const sp = cam.worldToScreen(playerPos);
    for (const tp of this.lightningTargets) {
      const ts = cam.worldToScreen(tp);
      ctx.beginPath();
      ctx.moveTo(sp.x, sp.y);
      const midX = (sp.x + ts.x) / 2 + (Math.random() - 0.5) * 30;
      const midY = (sp.y + ts.y) / 2 + (Math.random() - 0.5) * 30;
      ctx.quadraticCurveTo(midX, midY, ts.x, ts.y);
      ctx.stroke();
    }
    ctx.shadowBlur = 0;
    ctx.globalAlpha = 1;
  }
}

// ======================== SPAWNER ========================
class Spawner {
  spawnTimer = 0;
  baseInterval = 1.5;
  difficultyTimer = 0;
  difficultyLevel = 0;
  diffMul = 1;
  spawnCount = 3;

  update(dt: number, playerPos: Vec2, cam: Camera): Enemy[] {
    const newEnemies: Enemy[] = [];
    this.spawnTimer -= dt;
    this.difficultyTimer += dt;

    if (this.difficultyTimer >= 30) {
      this.difficultyTimer -= 30;
      this.difficultyLevel++;
      this.diffMul = 1 + this.difficultyLevel * 0.15;
      this.baseInterval = Math.max(0.3, 1.5 - this.difficultyLevel * 0.12);
      this.spawnCount = Math.min(12, 3 + this.difficultyLevel);
    }

    if (this.spawnTimer <= 0) {
      this.spawnTimer = this.baseInterval;
      const count = this.spawnCount + Math.floor(Math.random() * 2);
      for (let i = 0; i < count; i++) {
        const pos = this.getSpawnPos(playerPos, cam);
        const type = this.pickType();
        newEnemies.push(new Enemy(type, pos, this.diffMul));
      }
    }
    return newEnemies;
  }

  pickType(): EnemyType {
    const r = Math.random();
    if (this.difficultyLevel < 2) return EnemyType.Normal;
    if (this.difficultyLevel < 4) {
      if (r < 0.6) return EnemyType.Normal;
      if (r < 0.85) return EnemyType.Fast;
      return EnemyType.Tank;
    }
    if (r < 0.4) return EnemyType.Normal;
    if (r < 0.7) return EnemyType.Fast;
    return EnemyType.Tank;
  }

  getSpawnPos(playerPos: Vec2, cam: Camera): Vec2 {
    const margin = 100;
    const side = Math.floor(Math.random() * 4);
    let x: number, y: number;
    switch (side) {
      case 0:
        x = playerPos.x - cam.w / 2 - margin - Math.random() * 200;
        y = playerPos.y + (Math.random() - 0.5) * cam.h * 1.2;
        break;
      case 1:
        x = playerPos.x + cam.w / 2 + margin + Math.random() * 200;
        y = playerPos.y + (Math.random() - 0.5) * cam.h * 1.2;
        break;
      case 2:
        x = playerPos.x + (Math.random() - 0.5) * cam.w * 1.2;
        y = playerPos.y - cam.h / 2 - margin - Math.random() * 200;
        break;
      default:
        x = playerPos.x + (Math.random() - 0.5) * cam.w * 1.2;
        y = playerPos.y + cam.h / 2 + margin + Math.random() * 200;
        break;
    }
    x = Math.max(20, Math.min(MAP_W - 20, x));
    y = Math.max(20, Math.min(MAP_H - 20, y));
    return new Vec2(x, y);
  }
}

// ======================== UPGRADE SYSTEM ========================
interface UpgradeCard {
  name: string;
  desc: string;
  color: string;
  icon: string;
  apply: () => void;
}

class UpgradeSystem {
  generateCards(game: Game): UpgradeCard[] {
    const pool = this.getPool(game);
    const shuffled = pool.sort(() => Math.random() - 0.5);
    return shuffled.slice(0, 3);
  }

  getPool(game: Game): UpgradeCard[] {
    const p = game.player;
    const cards: UpgradeCard[] = [];

    cards.push({
      name: "力量强化",
      desc: "攻击伤害 +20%",
      color: "#ef5350",
      icon: "⚔",
      apply: () => {
        p.damageMultiplier += 0.2;
      },
    });

    cards.push({
      name: "急速射击",
      desc: "攻击速度 +15%",
      color: "#ffa726",
      icon: "⚡",
      apply: () => {
        for (const w of p.weapons) w.cooldown *= 0.85;
      },
    });

    cards.push({
      name: "迅捷步伐",
      desc: "移动速度 +12%",
      color: "#66bb6a",
      icon: "👟",
      apply: () => {
        p.speed *= 1.12;
      },
    });

    cards.push({
      name: "生命强化",
      desc: "最大生命 +25 并回复",
      color: "#42a5f5",
      icon: "❤",
      apply: () => {
        p.maxHp += 25;
        p.hp = Math.min(p.hp + 25, p.maxHp);
      },
    });

    cards.push({
      name: "磁力吸附",
      desc: "拾取范围 +40",
      color: "#ab47bc",
      icon: "🧲",
      apply: () => {
        p.pickupRange += 40;
      },
    });

    cards.push({
      name: "多重投射",
      desc: "所有武器投射物 +1",
      color: "#26c6da",
      icon: "✦",
      apply: () => {
        for (const w of p.weapons) {
          if (w.type !== WeaponType.LightningRing) w.projectileCount++;
        }
      },
    });

    cards.push({
      name: "生命回复",
      desc: "每秒恢复 1 点生命",
      color: "#ec407a",
      icon: "💚",
      apply: () => {
        p.regen += 1;
      },
    });

    const ownedTypes = new Set(p.weapons.map((w) => w.type));
    const newWeapons: [WeaponType, string][] = [
      [WeaponType.Fireball, "火球术"],
      [WeaponType.LightningRing, "闪电环"],
      [WeaponType.IceShard, "冰锥"],
    ];
    for (const [wt, wn] of newWeapons) {
      if (!ownedTypes.has(wt)) {
        const def = WEAPON_DEFS[wt];
        cards.push({
          name: `新武器: ${wn}`,
          desc: `获得${wn} — 伤害${def.damage} 冷却${def.cooldown}s`,
          color: def.color,
          icon: "🌟",
          apply: () => {
            p.weapons.push(new Weapon(wt));
          },
        });
      }
    }

    for (const w of p.weapons) {
      if (w.level < 5) {
        cards.push({
          name: `${w.name}强化`,
          desc: `${w.name}等级提升 (Lv${w.level}→${w.level + 1})`,
          color: w.color,
          icon: "↑",
          apply: () => {
            w.level++;
            w.damage *= 1.2;
            if (w.type === WeaponType.LightningRing) w.aoeRadius += 15;
          },
        });
      }
    }

    return cards;
  }
}

// ======================== PLAYER ========================
class Player {
  pos: Vec2;
  speed = PLAYER_BASE_SPEED;
  hp = PLAYER_BASE_HP;
  maxHp = PLAYER_BASE_HP;
  level = 1;
  xp = 0;
  xpToNext = XP_BASE + XP_PER_LEVEL;
  weapons: Weapon[] = [];
  invincibleTimer = 0;
  pickupRange = PLAYER_BASE_PICKUP;
  damageMultiplier = 1;
  regen = 0;
  regenTimer = 0;
  radius = 14;
  flashTimer = 0;
  facingAngle = 0;

  constructor(pos: Vec2) {
    this.pos = pos;
    this.weapons.push(new Weapon(WeaponType.MagicMissile));
  }

  update(dt: number, input: InputManager) {
    const dir = input.getMoveDir();
    if (dir.lenSq() > 0) {
      this.pos = this.pos.add(dir.scale(this.speed * dt));
      this.facingAngle = Math.atan2(dir.y, dir.x);
    }
    this.pos.x = Math.max(
      this.radius,
      Math.min(MAP_W - this.radius, this.pos.x),
    );
    this.pos.y = Math.max(
      this.radius,
      Math.min(MAP_H - this.radius, this.pos.y),
    );
    if (this.invincibleTimer > 0) this.invincibleTimer -= dt;
    if (this.flashTimer > 0) this.flashTimer -= dt;
    if (this.regen > 0) {
      this.regenTimer += dt;
      if (this.regenTimer >= 1) {
        this.regenTimer -= 1;
        this.hp = Math.min(this.hp + this.regen, this.maxHp);
      }
    }
  }

  takeDamage(amount: number): boolean {
    if (this.invincibleTimer > 0) return false;
    this.hp -= amount;
    this.invincibleTimer = PLAYER_INVINCIBLE_TIME;
    this.flashTimer = 0.15;
    return true;
  }

  addXp(amount: number): boolean {
    this.xp += amount;
    if (this.xp >= this.xpToNext) {
      this.xp -= this.xpToNext;
      this.level++;
      this.xpToNext = XP_BASE + this.level * XP_PER_LEVEL;
      return true;
    }
    return false;
  }

  draw(ctx: CanvasRenderingContext2D, cam: Camera) {
    const s = cam.worldToScreen(this.pos);
    if (
      this.invincibleTimer > 0 &&
      Math.floor(this.invincibleTimer * 10) % 2 === 0
    ) {
      ctx.globalAlpha = 0.4;
    }
    ctx.fillStyle = this.flashTimer > 0 ? "#fff" : "#4fc3f7";
    ctx.beginPath();
    ctx.arc(s.x, s.y, this.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#0288d1";
    ctx.lineWidth = 2;
    ctx.stroke();
    const ex = s.x + Math.cos(this.facingAngle) * this.radius * 0.7;
    const ey = s.y + Math.sin(this.facingAngle) * this.radius * 0.7;
    ctx.fillStyle = "#01579b";
    ctx.beginPath();
    ctx.arc(ex, ey, 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
  }
}

// ======================== HUD ========================
class HUD {
  draw(
    ctx: CanvasRenderingContext2D,
    player: Player,
    time: number,
    kills: number,
    w: number,
    h: number,
  ) {
    ctx.save();
    const pad = 16;
    const barW = 200;
    const barH = 16;

    // HP bar
    const hpX = pad;
    const hpY = pad;
    ctx.fillStyle = "rgba(0,0,0,0.6)";
    ctx.fillRect(hpX - 2, hpY - 2, barW + 4, barH + 4);
    ctx.fillStyle = "#333";
    ctx.fillRect(hpX, hpY, barW, barH);
    const hpRatio = Math.max(0, player.hp / player.maxHp);
    const hpColor =
      hpRatio > 0.5 ? "#4caf50" : hpRatio > 0.25 ? "#ff9800" : "#f44336";
    ctx.fillStyle = hpColor;
    ctx.fillRect(hpX, hpY, barW * hpRatio, barH);
    ctx.fillStyle = "#fff";
    ctx.font = "bold 11px monospace";
    ctx.textAlign = "center";
    ctx.fillText(
      `${Math.ceil(player.hp)} / ${player.maxHp}`,
      hpX + barW / 2,
      hpY + 12,
    );

    // XP bar
    const xpY = hpY + barH + 6;
    ctx.fillStyle = "rgba(0,0,0,0.6)";
    ctx.fillRect(hpX - 2, xpY - 2, barW + 4, barH + 4);
    ctx.fillStyle = "#333";
    ctx.fillRect(hpX, xpY, barW, barH);
    ctx.fillStyle = "#42a5f5";
    ctx.fillRect(hpX, xpY, barW * (player.xp / player.xpToNext), barH);
    ctx.fillStyle = "#fff";
    ctx.fillText(`${player.xp} / ${player.xpToNext}`, hpX + barW / 2, xpY + 12);

    // Level
    ctx.textAlign = "left";
    ctx.font = "bold 16px monospace";
    ctx.fillStyle = "#fff176";
    ctx.fillText(`Lv.${player.level}`, hpX, xpY + barH + 22);

    // Time
    const mins = Math.floor(time / 60);
    const secs = Math.floor(time % 60);
    ctx.textAlign = "right";
    ctx.font = "bold 18px monospace";
    ctx.fillStyle = "#fff";
    ctx.fillText(
      `${mins.toString().padStart(2, "0")}:${secs.toString().padStart(2, "0")}`,
      w - pad,
      pad + 16,
    );

    // Kills
    ctx.font = "bold 14px monospace";
    ctx.fillStyle = "#ef9a9a";
    ctx.fillText(`击杀: ${kills}`, w - pad, pad + 38);

    // Weapons
    ctx.textAlign = "left";
    const weaponY = h - pad - 20;
    for (let i = 0; i < player.weapons.length; i++) {
      const w2 = player.weapons[i];
      ctx.fillStyle = "rgba(0,0,0,0.5)";
      ctx.fillRect(pad + i * 90, weaponY - 4, 82, 24);
      ctx.fillStyle = w2.color;
      ctx.font = "bold 11px monospace";
      ctx.fillText(`${w2.name} Lv${w2.level}`, pad + i * 90 + 4, weaponY + 12);
    }

    ctx.restore();
  }
}

// ======================== GAME ========================
type GameState = "title" | "playing" | "levelup" | "gameover";

class Game {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  input: InputManager;
  camera: Camera;
  player!: Player;
  enemies: Enemy[] = [];
  projectiles: Projectile[] = [];
  expOrbs: ExpOrb[] = [];
  particles: Particle[] = [];
  dmgNumbers: DamageNumber[] = [];
  spawner!: Spawner;
  upgradeSystem!: UpgradeSystem;
  hud!: HUD;
  state: GameState = "title";
  survivalTime = 0;
  killCount = 0;
  upgradeCards: UpgradeCard[] = [];
  lastTime = 0;
  animFrameId = 0;
  hoveredCard = -1;

  constructor() {
    this.canvas = document.getElementById("gameCanvas") as HTMLCanvasElement;
    this.ctx = this.canvas.getContext("2d")!;
    this.input = new InputManager();
    this.camera = new Camera();
    this.hud = new HUD();
    this.resize();
    window.addEventListener("resize", () => this.resize());
    this.canvas.addEventListener("mousemove", (e) => {
      this.input.mouseX = e.clientX;
      this.input.mouseY = e.clientY;
    });
    this.canvas.addEventListener("click", () => {
      this.input.mouseClicked = true;
    });
  }

  resize() {
    this.canvas.width = window.innerWidth;
    this.canvas.height = window.innerHeight;
    this.camera.resize(this.canvas.width, this.canvas.height);
  }

  start() {
    this.lastTime = performance.now();
    this.loop(this.lastTime);
  }

  loop = (timestamp: number) => {
    const rawDt = (timestamp - this.lastTime) / 1000;
    const dt = Math.min(rawDt, 0.05);
    this.lastTime = timestamp;

    this.update(dt);
    this.draw();

    this.animFrameId = requestAnimationFrame(this.loop);
  };

  initGame() {
    this.player = new Player(new Vec2(MAP_W / 2, MAP_H / 2));
    this.enemies = [];
    this.projectiles = [];
    this.expOrbs = [];
    this.particles = [];
    this.dmgNumbers = [];
    this.spawner = new Spawner();
    this.upgradeSystem = new UpgradeSystem();
    this.survivalTime = 0;
    this.killCount = 0;
    this.camera.x = this.player.pos.x;
    this.camera.y = this.player.pos.y;
    this.camera.shakeIntensity = 0;
  }

  update(dt: number) {
    if (this.state === "title") {
      if (
        this.input.isDown("Space") ||
        this.input.isDown("Enter") ||
        this.input.consumeClick()
      ) {
        this.initGame();
        this.state = "playing";
      }
      return;
    }

    if (this.state === "gameover") {
      if (this.input.consumeClick()) {
        const bx = this.canvas.width / 2 - 80;
        const by = this.canvas.height / 2 + 80;
        const bw = 160;
        const bh = 48;
        if (
          this.input.mouseX >= bx &&
          this.input.mouseX <= bx + bw &&
          this.input.mouseY >= by &&
          this.input.mouseY <= by + bh
        ) {
          this.initGame();
          this.state = "playing";
        }
      }
      return;
    }

    if (this.state === "levelup") {
      this.updateLevelUp();
      return;
    }

    // Playing state
    this.survivalTime += dt;
    this.player.update(dt, this.input);
    this.camera.follow(this.player.pos, dt);
    this.camera.resize(this.canvas.width, this.canvas.height);

    // Spawner
    const newEnemies = this.spawner.update(dt, this.player.pos, this.camera);
    for (const e of newEnemies) {
      if (this.enemies.length < MAX_ENEMIES) this.enemies.push(e);
    }

    // Weapons
    for (const w of this.player.weapons) {
      const newProj = w.update(
        dt,
        this.player.pos,
        this.enemies,
        this.player.damageMultiplier,
      );
      for (const p of newProj) {
        if (this.projectiles.length < MAX_PROJECTILES) this.projectiles.push(p);
      }
    }

    // Direct weapon kills (e.g. Lightning Ring)
    for (const e of this.enemies) {
      if (e.hp <= 0 && !e.killed) {
        this.onEnemyKilled(e);
      }
    }

    // Projectiles
    for (const p of this.projectiles) {
      p.update(dt);
    }

    // Enemies
    for (const e of this.enemies) {
      e.update(dt, this.player.pos);
    }

    // Exp orbs
    for (const orb of this.expOrbs) {
      orb.update(dt, this.player.pos, this.player.pickupRange);
    }

    // Particles
    for (const p of this.particles) {
      p.update(dt);
    }

    // Damage numbers
    for (const d of this.dmgNumbers) {
      d.update(dt);
    }

    // Collisions: projectile vs enemy
    this.checkProjectileEnemyCollisions();

    // Collisions: player vs enemy
    this.checkPlayerEnemyCollisions();

    // Collisions: player vs exp orb
    this.checkPlayerOrbCollisions();

    if (this.state !== "playing") return;

    // Cleanup
    this.enemies = this.enemies.filter((e) => e.hp > 0);
    this.projectiles = this.projectiles.filter(
      (p) => !p.isDead() && p.piercing >= 0,
    );
    this.expOrbs = this.expOrbs.filter(
      (o) => o.pos.distTo(this.player.pos) > 10,
    );
    this.particles = this.particles.filter((p) => !p.isDead());
    this.dmgNumbers = this.dmgNumbers.filter((d) => !d.isDead());

    // Cap arrays
    if (this.particles.length > MAX_PARTICLES)
      this.particles.splice(0, this.particles.length - MAX_PARTICLES);
    if (this.dmgNumbers.length > MAX_DMG_NUMBERS)
      this.dmgNumbers.splice(0, this.dmgNumbers.length - MAX_DMG_NUMBERS);

    // Check game over
    if (this.player.hp <= 0) {
      this.player.hp = 0;
      this.state = "gameover";
    }
  }

  checkProjectileEnemyCollisions() {
    for (const p of this.projectiles) {
      if (p.isDead()) continue;
      for (const e of this.enemies) {
        if (e.hp <= 0) continue;
        if (!p.canHit(e)) continue;
        const dist = p.pos.distTo(e.pos);
        if (dist < p.radius + e.radius) {
          e.takeDamage(p.damage, p.pos);
          p.markHit(e);

          if (this.dmgNumbers.length < MAX_DMG_NUMBERS) {
            this.dmgNumbers.push(
              new DamageNumber(
                e.pos.add(new Vec2(0, -e.radius)),
                p.damage,
                "#fff",
              ),
            );
          }

          // AoE
          if (p.aoeRadius > 0) {
            for (const e2 of this.enemies) {
              if (e2 === e || e2.hp <= 0) continue;
              if (e2.pos.distTo(p.pos) < p.aoeRadius) {
                e2.takeDamage(p.damage * 0.6, p.pos);
                if (this.dmgNumbers.length < MAX_DMG_NUMBERS) {
                  this.dmgNumbers.push(
                    new DamageNumber(
                      e2.pos.add(new Vec2(0, -e2.radius)),
                      p.damage * 0.6,
                      "#ff8a65",
                    ),
                  );
                }
              }
            }
            this.spawnExplosion(p.pos, p.aoeRadius);
          }

          if (p.piercing < 0) {
            p.age = p.lifetime;
          }

          if (e.hp <= 0) {
            this.onEnemyKilled(e);
          }
        }
      }
    }
  }

  checkPlayerEnemyCollisions() {
    for (const e of this.enemies) {
      if (e.hp <= 0) continue;
      const dist = this.player.pos.distTo(e.pos);
      if (dist < this.player.radius + e.radius) {
        if (this.player.takeDamage(e.damage)) {
          this.camera.addShake(6);
          if (this.dmgNumbers.length < MAX_DMG_NUMBERS) {
            this.dmgNumbers.push(
              new DamageNumber(
                this.player.pos.add(new Vec2(0, -20)),
                e.damage,
                "#ef5350",
              ),
            );
          }
        }
      }
    }
  }

  checkPlayerOrbCollisions() {
    for (let i = this.expOrbs.length - 1; i >= 0; i--) {
      const orb = this.expOrbs[i];
      if (
        this.player.pos.distTo(orb.pos) <
        this.player.radius + orb.radius + 5
      ) {
        const leveled = this.player.addXp(orb.value);
        this.expOrbs.splice(i, 1);
        if (leveled) {
          this.state = "levelup";
          this.upgradeCards = this.upgradeSystem.generateCards(this);
          break;
        }
      }
    }
  }

  onEnemyKilled(e: Enemy) {
    if (e.killed) return;
    e.killed = true;
    this.killCount++;
    if (this.expOrbs.length < MAX_ORBS) {
      this.expOrbs.push(new ExpOrb(e.pos.clone(), e.xpValue));
    }
    const count = 6 + Math.floor(Math.random() * 4);
    for (let i = 0; i < count && this.particles.length < MAX_PARTICLES; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 50 + Math.random() * 150;
      const vel = Vec2.fromAngle(angle).scale(speed);
      this.particles.push(
        new Particle(
          e.pos.clone(),
          vel,
          e.color,
          2 + Math.random() * 3,
          0.3 + Math.random() * 0.3,
        ),
      );
    }
  }

  spawnExplosion(pos: Vec2, radius: number) {
    for (let i = 0; i < 12 && this.particles.length < MAX_PARTICLES; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 80 + Math.random() * 120;
      const vel = Vec2.fromAngle(angle).scale(speed);
      this.particles.push(
        new Particle(pos.clone(), vel, "#ff6d00", 3 + Math.random() * 3, 0.4),
      );
    }
    this.camera.addShake(4);
  }

  updateLevelUp() {
    if (!this.input.consumeClick()) return;
    const cardW = 220;
    const cardH = 280;
    const gap = 24;
    const totalW =
      this.upgradeCards.length * cardW + (this.upgradeCards.length - 1) * gap;
    const startX = (this.canvas.width - totalW) / 2;
    const startY = (this.canvas.height - cardH) / 2;

    this.hoveredCard = -1;
    for (let i = 0; i < this.upgradeCards.length; i++) {
      const cx = startX + i * (cardW + gap);
      const cy = startY;
      if (
        this.input.mouseX >= cx &&
        this.input.mouseX <= cx + cardW &&
        this.input.mouseY >= cy &&
        this.input.mouseY <= cy + cardH
      ) {
        this.hoveredCard = i;
        break;
      }
    }

    if (this.hoveredCard >= 0) {
      this.upgradeCards[this.hoveredCard].apply();
      this.upgradeCards = [];
      this.hoveredCard = -1;
      if (this.player.xp >= this.player.xpToNext) {
        this.player.xp -= this.player.xpToNext;
        this.player.level++;
        this.player.xpToNext = XP_BASE + this.player.level * XP_PER_LEVEL;
        this.state = "levelup";
        this.upgradeCards = this.upgradeSystem.generateCards(this);
      } else {
        this.state = "playing";
      }
    }
  }

  // ======================== DRAWING ========================
  draw() {
    const ctx = this.ctx;
    const w = this.canvas.width;
    const h = this.canvas.height;
    ctx.clearRect(0, 0, w, h);

    if (this.state === "title") {
      this.drawTitle();
      return;
    }

    this.drawBackground();

    // Exp orbs
    for (const orb of this.expOrbs) {
      if (this.camera.isVisible(orb.pos)) orb.draw(ctx, this.camera);
    }

    // Enemies
    for (const e of this.enemies) {
      if (this.camera.isVisible(e.pos, e.radius + 20)) e.draw(ctx, this.camera);
    }

    // Player
    this.player.draw(ctx, this.camera);

    // Projectiles
    for (const p of this.projectiles) {
      if (this.camera.isVisible(p.pos)) p.draw(ctx, this.camera);
    }

    // Lightning
    for (const w2 of this.player.weapons) {
      if (w2.type === WeaponType.LightningRing) {
        w2.drawLightning(ctx, this.camera, this.player.pos);
      }
    }

    // Particles
    for (const p of this.particles) {
      p.draw(ctx, this.camera);
    }

    // Damage numbers
    for (const d of this.dmgNumbers) {
      d.draw(ctx, this.camera);
    }

    // HUD
    this.hud.draw(ctx, this.player, this.survivalTime, this.killCount, w, h);

    // Level up overlay
    if (this.state === "levelup") {
      this.drawLevelUp();
    }

    // Game over overlay
    if (this.state === "gameover") {
      this.drawGameOver();
    }
  }

  drawBackground() {
    const ctx = this.ctx;
    const cam = this.camera;

    ctx.fillStyle = "#1a1a2e";
    ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);

    const startX = Math.floor((cam.x - cam.w / 2) / GRID_SIZE) * GRID_SIZE;
    const startY = Math.floor((cam.y - cam.h / 2) / GRID_SIZE) * GRID_SIZE;
    const endX = cam.x + cam.w / 2 + GRID_SIZE;
    const endY = cam.y + cam.h / 2 + GRID_SIZE;

    ctx.strokeStyle = "rgba(255,255,255,0.04)";
    ctx.lineWidth = 1;
    for (let x = startX; x <= endX; x += GRID_SIZE) {
      if (x < 0 || x > MAP_W) continue;
      const s1 = cam.worldToScreen(new Vec2(x, Math.max(0, startY)));
      const s2 = cam.worldToScreen(new Vec2(x, Math.min(MAP_H, endY)));
      ctx.beginPath();
      ctx.moveTo(s1.x, s1.y);
      ctx.lineTo(s2.x, s2.y);
      ctx.stroke();
    }
    for (let y = startY; y <= endY; y += GRID_SIZE) {
      if (y < 0 || y > MAP_H) continue;
      const s1 = cam.worldToScreen(new Vec2(Math.max(0, startX), y));
      const s2 = cam.worldToScreen(new Vec2(Math.min(MAP_W, endX), y));
      ctx.beginPath();
      ctx.moveTo(s1.x, s1.y);
      ctx.lineTo(s2.x, s2.y);
      ctx.stroke();
    }

    // Map border
    ctx.strokeStyle = "rgba(255,100,100,0.4)";
    ctx.lineWidth = 3;
    const tl = cam.worldToScreen(new Vec2(0, 0));
    const br = cam.worldToScreen(new Vec2(MAP_W, MAP_H));
    ctx.strokeRect(tl.x, tl.y, br.x - tl.x, br.y - tl.y);
  }

  drawTitle() {
    const ctx = this.ctx;
    const w = this.canvas.width;
    const h = this.canvas.height;

    ctx.fillStyle = "#0d0d1a";
    ctx.fillRect(0, 0, w, h);

    ctx.textAlign = "center";
    ctx.fillStyle = "#ef5350";
    ctx.font = "bold 56px monospace";
    ctx.fillText("SURVIVORS", w / 2, h / 2 - 80);

    ctx.fillStyle = "#ff8a65";
    ctx.font = "bold 24px monospace";
    ctx.fillText("生 存 之 战", w / 2, h / 2 - 40);

    ctx.fillStyle = "#888";
    ctx.font = "16px monospace";
    ctx.fillText("WASD / 方向键移动  |  武器自动攻击", w / 2, h / 2 + 20);
    ctx.fillText("击杀敌人获取经验  |  升级选择强化卡片", w / 2, h / 2 + 45);

    const pulse = 0.6 + Math.sin(performance.now() / 500) * 0.4;
    ctx.globalAlpha = pulse;
    ctx.fillStyle = "#fff";
    ctx.font = "bold 20px monospace";
    ctx.fillText("按 空格键 / 点击 开始游戏", w / 2, h / 2 + 100);
    ctx.globalAlpha = 1;
  }

  drawLevelUp() {
    const ctx = this.ctx;
    const w = this.canvas.width;
    const h = this.canvas.height;

    ctx.fillStyle = "rgba(0,0,0,0.7)";
    ctx.fillRect(0, 0, w, h);

    ctx.textAlign = "center";
    ctx.fillStyle = "#fff176";
    ctx.font = "bold 32px monospace";
    ctx.fillText(`升级! Lv.${this.player.level}`, w / 2, h / 2 - 180);

    ctx.fillStyle = "#aaa";
    ctx.font = "16px monospace";
    ctx.fillText("选择一项强化", w / 2, h / 2 - 145);

    const cardW = 220;
    const cardH = 280;
    const gap = 24;
    const totalW =
      this.upgradeCards.length * cardW + (this.upgradeCards.length - 1) * gap;
    const startX = (w - totalW) / 2;
    const startY = (h - cardH) / 2;

    // Update hovered card
    this.hoveredCard = -1;
    for (let i = 0; i < this.upgradeCards.length; i++) {
      const cx = startX + i * (cardW + gap);
      const cy = startY;
      if (
        this.input.mouseX >= cx &&
        this.input.mouseX <= cx + cardW &&
        this.input.mouseY >= cy &&
        this.input.mouseY <= cy + cardH
      ) {
        this.hoveredCard = i;
      }
    }

    for (let i = 0; i < this.upgradeCards.length; i++) {
      const card = this.upgradeCards[i];
      const cx = startX + i * (cardW + gap);
      const cy = startY;
      const hovered = this.hoveredCard === i;

      ctx.save();
      if (hovered) {
        ctx.shadowColor = card.color;
        ctx.shadowBlur = 20;
      }

      ctx.fillStyle = hovered ? "rgba(60,60,80,0.95)" : "rgba(30,30,50,0.9)";
      ctx.strokeStyle = hovered ? card.color : "rgba(255,255,255,0.2)";
      ctx.lineWidth = hovered ? 3 : 1;
      this.roundRect(ctx, cx, cy, cardW, cardH, 12);
      ctx.fill();
      ctx.stroke();
      ctx.restore();

      ctx.fillStyle = card.color;
      ctx.font = "36px serif";
      ctx.textAlign = "center";
      ctx.fillText(card.icon, cx + cardW / 2, cy + 60);

      ctx.fillStyle = "#fff";
      ctx.font = "bold 16px monospace";
      ctx.fillText(card.name, cx + cardW / 2, cy + 110);

      ctx.fillStyle = "#bbb";
      ctx.font = "13px monospace";
      this.wrapText(ctx, card.desc, cx + cardW / 2, cy + 140, cardW - 30, 18);

      if (hovered) {
        ctx.fillStyle = card.color;
        ctx.font = "bold 14px monospace";
        ctx.fillText("[ 点击选择 ]", cx + cardW / 2, cy + cardH - 25);
      }
    }
  }

  drawGameOver() {
    const ctx = this.ctx;
    const w = this.canvas.width;
    const h = this.canvas.height;

    ctx.fillStyle = "rgba(0,0,0,0.8)";
    ctx.fillRect(0, 0, w, h);

    ctx.textAlign = "center";
    ctx.fillStyle = "#ef5350";
    ctx.font = "bold 48px monospace";
    ctx.fillText("GAME OVER", w / 2, h / 2 - 100);

    ctx.fillStyle = "#fff";
    ctx.font = "20px monospace";
    const mins = Math.floor(this.survivalTime / 60);
    const secs = Math.floor(this.survivalTime % 60);
    ctx.fillText(`生存时间: ${mins}分${secs}秒`, w / 2, h / 2 - 40);
    ctx.fillText(`击杀数量: ${this.killCount}`, w / 2, h / 2);
    ctx.fillText(`达到等级: Lv.${this.player.level}`, w / 2, h / 2 + 40);

    const bx = w / 2 - 80;
    const by = h / 2 + 80;
    const bw = 160;
    const bh = 48;
    const hovered =
      this.input.mouseX >= bx &&
      this.input.mouseX <= bx + bw &&
      this.input.mouseY >= by &&
      this.input.mouseY <= by + bh;

    ctx.fillStyle = hovered ? "#ef5350" : "#c62828";
    this.roundRect(ctx, bx, by, bw, bh, 8);
    ctx.fill();
    ctx.fillStyle = "#fff";
    ctx.font = "bold 18px monospace";
    ctx.fillText("重新开始", w / 2, by + 31);
  }

  roundRect(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
    r: number,
  ) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
  }

  wrapText(
    ctx: CanvasRenderingContext2D,
    text: string,
    x: number,
    y: number,
    maxW: number,
    lineH: number,
  ) {
    const chars = text.split("");
    let line = "";
    let cy = y;
    for (const ch of chars) {
      const test = line + ch;
      if (ctx.measureText(test).width > maxW) {
        ctx.fillText(line, x, cy);
        line = ch;
        cy += lineH;
      } else {
        line = test;
      }
    }
    ctx.fillText(line, x, cy);
  }
}

// ======================== ENTRY POINT ========================
const game = new Game();
game.start();
