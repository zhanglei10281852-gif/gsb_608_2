import { Camera } from "./camera";
import { Input } from "./input";
import { Player } from "./player";
import { createEnemy, Enemy, EnemyKind } from "./enemy";
import { Projectile, updateProjectile } from "./projectile";
import { createExpOrb, ExpOrb } from "./expOrb";
import { circleHit, dist2, normalize } from "./utils";
import { pickUpgrades, UpgradeCard } from "./upgrades";

const WORLD_W = 4000;
const WORLD_H = 4000;

export type GameState = "playing" | "levelup" | "gameover";

export class Game {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  camera: Camera;
  input: Input;

  player!: Player;
  enemies: Enemy[] = [];
  projectiles: Projectile[] = [];
  orbs: ExpOrb[] = [];

  // 用于环绕武器
  orbitAngle: number = 0;
  // 环绕武器对每个敌人的命中冷却（避免每帧反复结算）
  orbitHitCooldown: Map<number, number> = new Map();

  // 计时与统计
  elapsed: number = 0; // 生存时间（秒）
  spawnTimer: number = 0;
  killCount: number = 0;

  // 经验/等级
  level: number = 1;
  exp: number = 0;
  expToNext: number = 5;

  state: GameState = "playing";
  pendingUpgrades: UpgradeCard[] = [];

  // UI 回调
  onLevelUp?: (cards: UpgradeCard[]) => void;
  onGameOver?: (stats: { time: number; kills: number; level: number }) => void;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas 2D context unavailable");
    this.ctx = ctx;
    this.camera = new Camera(canvas.width, canvas.height);
    this.input = new Input();
    this.reset();
  }

  reset(): void {
    this.player = new Player(WORLD_W / 2, WORLD_H / 2);
    this.enemies = [];
    this.projectiles = [];
    this.orbs = [];
    this.elapsed = 0;
    this.spawnTimer = 0;
    this.killCount = 0;
    this.level = 1;
    this.exp = 0;
    this.expToNext = 5;
    this.state = "playing";
    this.pendingUpgrades = [];
    this.orbitAngle = 0;
    this.orbitHitCooldown.clear();
  }

  applyUpgrade(card: UpgradeCard): void {
    card.apply(this.player);
    this.pendingUpgrades = [];
    this.state = "playing";
  }

  update(dt: number): void {
    if (this.state !== "playing") return;

    this.elapsed += dt;

    this.updatePlayer(dt);
    this.updateWeapons(dt);
    this.updateProjectiles(dt);
    this.updateEnemies(dt);
    this.updateSpawning(dt);
    this.updateOrbs(dt);
    this.updateCollisions();

    this.camera.follow(this.player.x, this.player.y);

    if (this.player.stats.hp <= 0) {
      this.state = "gameover";
      this.onGameOver?.({
        time: this.elapsed,
        kills: this.killCount,
        level: this.level,
      });
    }
  }

  // ============== 玩家移动 ==============
  private updatePlayer(dt: number): void {
    if (this.player.invuln > 0) this.player.invuln -= dt;
    const ax = this.input.axis();
    const n = normalize(ax.x, ax.y);
    this.player.x += n.x * this.player.stats.speed * dt;
    this.player.y += n.y * this.player.stats.speed * dt;
    // 限制在世界范围内
    this.player.x = Math.max(
      this.player.radius,
      Math.min(WORLD_W - this.player.radius, this.player.x),
    );
    this.player.y = Math.max(
      this.player.radius,
      Math.min(WORLD_H - this.player.radius, this.player.y),
    );
  }

  // ============== 武器自动攻击 ==============
  private updateWeapons(dt: number): void {
    for (const w of this.player.weapons) {
      // 攻击速度倍率影响所有武器（环绕角速度也加速）
      const effectiveCd = w.cooldown / this.player.stats.attackSpeedMul;
      w.timer -= dt;

      if (w.id === "missile") {
        if (w.timer <= 0) {
          this.fireMissiles(w);
          w.timer = effectiveCd;
        }
      } else if (w.id === "orbit") {
        // 持续旋转：用 timer 作为伤害节流（限制每个敌人短期内只受一次伤害）
        if (w.timer <= 0) {
          this.tickOrbitDamage(w);
          w.timer = effectiveCd;
        }
      } else if (w.id === "aura") {
        if (w.timer <= 0) {
          this.tickAuraDamage(w);
          w.timer = effectiveCd;
        }
      }
    }
    // 环绕角度推进
    this.orbitAngle += 2.4 * this.player.stats.attackSpeedMul * dt;
    // 衰减环绕命中冷却
    for (const [k, v] of this.orbitHitCooldown) {
      const nv = v - dt;
      if (nv <= 0) this.orbitHitCooldown.delete(k);
      else this.orbitHitCooldown.set(k, nv);
    }
  }

  private fireMissiles(w: {
    baseDamage: number;
    projectileCount: number;
    projectileSpeed: number;
  }): void {
    // 找到最近的敌人
    if (this.enemies.length === 0) return;
    const sorted = this.enemies
      .map((e) => ({ e, d: dist2(e.x, e.y, this.player.x, this.player.y) }))
      .sort((a, b) => a.d - b.d);
    const targets = sorted.slice(0, Math.min(w.projectileCount, sorted.length));
    const dmg = w.baseDamage * this.player.stats.damageMul;

    for (let i = 0; i < w.projectileCount; i++) {
      const target = targets[i % targets.length].e;
      const dx = target.x - this.player.x;
      const dy = target.y - this.player.y;
      const n = normalize(dx, dy);
      // 多发时增加微小角度偏移以散开
      const spread = (i - (w.projectileCount - 1) / 2) * 0.18;
      const cs = Math.cos(spread);
      const sn = Math.sin(spread);
      const vx = (n.x * cs - n.y * sn) * w.projectileSpeed;
      const vy = (n.x * sn + n.y * cs) * w.projectileSpeed;
      this.projectiles.push({
        x: this.player.x,
        y: this.player.y,
        vx,
        vy,
        radius: 7,
        damage: dmg,
        life: 1.6,
        pierce: 1,
        hitIds: new Set(),
        weaponId: "missile",
      });
    }
  }

  private getOrbitPositions(w: {
    projectileCount: number;
  }): { x: number; y: number; r: number }[] {
    const radius = 70;
    const result: { x: number; y: number; r: number }[] = [];
    for (let i = 0; i < w.projectileCount; i++) {
      const a = this.orbitAngle + (i * Math.PI * 2) / w.projectileCount;
      result.push({
        x: this.player.x + Math.cos(a) * radius,
        y: this.player.y + Math.sin(a) * radius,
        r: 12,
      });
    }
    return result;
  }

  private tickOrbitDamage(w: {
    baseDamage: number;
    projectileCount: number;
  }): void {
    const blades = this.getOrbitPositions(w);
    const dmg = w.baseDamage * this.player.stats.damageMul;
    for (const e of this.enemies) {
      if (this.orbitHitCooldown.has(e.id)) continue;
      for (const b of blades) {
        if (circleHit(b.x, b.y, b.r, e.x, e.y, e.type.radius)) {
          e.hp -= dmg;
          e.flash = 0.08;
          // 击退
          const n = normalize(e.x - b.x, e.y - b.y);
          e.knockbackX += n.x * 80;
          e.knockbackY += n.y * 80;
          this.orbitHitCooldown.set(e.id, 0.35);
          break;
        }
      }
    }
  }

  private tickAuraDamage(w: {
    baseDamage: number;
    projectileCount: number;
  }): void {
    const radius = 80 + w.projectileCount * 12;
    const dmg = w.baseDamage * this.player.stats.damageMul;
    for (const e of this.enemies) {
      if (
        circleHit(this.player.x, this.player.y, radius, e.x, e.y, e.type.radius)
      ) {
        e.hp -= dmg;
        e.flash = 0.06;
      }
    }
  }

  // ============== 投射物 ==============
  private updateProjectiles(dt: number): void {
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      updateProjectile(p, dt);
      if (p.life <= 0 || p.pierce <= 0) {
        this.projectiles.splice(i, 1);
        continue;
      }
      // 离玩家太远也回收
      if (dist2(p.x, p.y, this.player.x, this.player.y) > 1600 * 1600) {
        this.projectiles.splice(i, 1);
      }
    }
  }

  // ============== 敌人 AI（追踪玩家） ==============
  private updateEnemies(dt: number): void {
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];
      // 简单 AI：朝玩家方向移动
      const n = normalize(this.player.x - e.x, this.player.y - e.y);
      e.x += n.x * e.type.speed * dt;
      e.y += n.y * e.type.speed * dt;

      // 击退衰减
      if (e.knockbackX !== 0 || e.knockbackY !== 0) {
        e.x += e.knockbackX * dt;
        e.y += e.knockbackY * dt;
        e.knockbackX *= Math.max(0, 1 - 6 * dt);
        e.knockbackY *= Math.max(0, 1 - 6 * dt);
        if (Math.abs(e.knockbackX) < 1) e.knockbackX = 0;
        if (Math.abs(e.knockbackY) < 1) e.knockbackY = 0;
      }
      if (e.flash > 0) e.flash -= dt;

      // 简单的敌人间排斥，避免完全堆叠
      // 仅与近邻判定，O(n^2) 在中等数量下尚可
      // (略性能优化，敌人数量上限控制刷怪频率)

      if (e.hp <= 0) {
        this.killCount++;
        // 掉落经验球
        this.orbs.push(createExpOrb(e.x, e.y, e.type.expValue));
        this.enemies.splice(i, 1);
      }
    }
    // 简单的相互推开（避免完全重叠）
    for (let i = 0; i < this.enemies.length; i++) {
      const a = this.enemies[i];
      for (let j = i + 1; j < this.enemies.length; j++) {
        const b = this.enemies[j];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const r = a.type.radius + b.type.radius;
        const d2 = dx * dx + dy * dy;
        if (d2 > 0 && d2 < r * r) {
          const d = Math.sqrt(d2);
          const overlap = (r - d) * 0.5;
          const nx = dx / d;
          const ny = dy / d;
          a.x -= nx * overlap;
          a.y -= ny * overlap;
          b.x += nx * overlap;
          b.y += ny * overlap;
        }
      }
    }
  }

  // ============== 刷怪 ==============
  private updateSpawning(dt: number): void {
    this.spawnTimer -= dt;
    // 难度参数随时间提升
    const minutes = this.elapsed / 60;
    // 刷怪间隔：从 0.9s 起步，最小 0.18s
    const spawnInterval = Math.max(0.18, 0.9 - minutes * 0.18);
    // 每次刷怪数量：随时间增多
    const batch = 1 + Math.floor(minutes * 1.5);
    // 敌人属性倍率
    const hpMul = 1 + minutes * 0.35;
    const dmgMul = 1 + minutes * 0.18;

    if (this.spawnTimer <= 0) {
      this.spawnTimer = spawnInterval;
      const cap = 60 + Math.floor(minutes * 30); // 屏幕上限
      const can = Math.max(0, cap - this.enemies.length);
      const toSpawn = Math.min(batch, can);
      for (let i = 0; i < toSpawn; i++) {
        this.spawnOne(minutes, hpMul, dmgMul);
      }
    }
  }

  private spawnOne(minutes: number, hpMul: number, dmgMul: number): void {
    // 在玩家可视范围外的圆周上随机生成
    const margin = 60;
    const halfW = this.canvas.width / 2 + margin;
    const halfH = this.canvas.height / 2 + margin;
    const angle = Math.random() * Math.PI * 2;
    const dx = Math.cos(angle);
    const dy = Math.sin(angle);
    // 沿方向射线找出与外接矩形相交距离
    const t = Math.min(
      Math.abs(halfW / (dx || 0.0001)),
      Math.abs(halfH / (dy || 0.0001)),
    );
    const sx = this.player.x + dx * t;
    const sy = this.player.y + dy * t;

    // 概率分布随时间倾斜
    let kind: EnemyKind = "grunt";
    const r = Math.random();
    if (minutes < 1) {
      kind = r < 0.85 ? "grunt" : "fast";
    } else if (minutes < 3) {
      if (r < 0.6) kind = "grunt";
      else if (r < 0.9) kind = "fast";
      else kind = "tank";
    } else {
      if (r < 0.45) kind = "grunt";
      else if (r < 0.8) kind = "fast";
      else kind = "tank";
    }

    const e = createEnemy(
      kind,
      Math.max(20, Math.min(WORLD_W - 20, sx)),
      Math.max(20, Math.min(WORLD_H - 20, sy)),
      hpMul,
      dmgMul,
    );
    this.enemies.push(e);
  }

  // ============== 经验球 ==============
  private updateOrbs(dt: number): void {
    const pickR = this.player.stats.pickupRadius;
    for (let i = this.orbs.length - 1; i >= 0; i--) {
      const o = this.orbs[i];
      const dx = this.player.x - o.x;
      const dy = this.player.y - o.y;
      const d2 = dx * dx + dy * dy;

      if (!o.attracted && d2 < pickR * pickR) {
        o.attracted = true;
      }
      if (o.attracted) {
        const n = normalize(dx, dy);
        const speed = 320 + (1 - Math.min(1, Math.sqrt(d2) / 200)) * 280;
        o.vx = n.x * speed;
        o.vy = n.y * speed;
        o.x += o.vx * dt;
        o.y += o.vy * dt;
      }
      // 接触玩家则吸收
      const r = this.player.radius + 6;
      if (d2 < r * r) {
        this.gainExp(o.value);
        this.orbs.splice(i, 1);
      }
    }
  }

  private gainExp(v: number): void {
    this.exp += v;
    while (this.exp >= this.expToNext) {
      this.exp -= this.expToNext;
      this.level += 1;
      // 每级所需经验逐步增加
      this.expToNext = Math.round(this.expToNext * 1.35 + 2);
      this.triggerLevelUp();
    }
  }

  private triggerLevelUp(): void {
    const cards = pickUpgrades(this.player, 3);
    if (cards.length === 0) return;
    this.pendingUpgrades = cards;
    this.state = "levelup";
    this.onLevelUp?.(cards);
  }

  // ============== 碰撞 ==============
  private updateCollisions(): void {
    // 投射物 vs 敌人
    for (const p of this.projectiles) {
      if (p.pierce <= 0) continue;
      for (const e of this.enemies) {
        if (p.hitIds.has(e.id)) continue;
        if (circleHit(p.x, p.y, p.radius, e.x, e.y, e.type.radius)) {
          e.hp -= p.damage;
          e.flash = 0.08;
          const n = normalize(p.vx, p.vy);
          e.knockbackX += n.x * 60;
          e.knockbackY += n.y * 60;
          p.hitIds.add(e.id);
          p.pierce -= 1;
          if (p.pierce <= 0) break;
        }
      }
    }
    // 玩家 vs 敌人（接触伤害）
    for (const e of this.enemies) {
      if (
        circleHit(
          this.player.x,
          this.player.y,
          this.player.radius,
          e.x,
          e.y,
          e.type.radius,
        )
      ) {
        this.player.takeDamage(e.type.damage);
        if (this.player.invuln <= 0) break;
      }
    }
  }

  // ============== 渲染 ==============
  render(): void {
    const ctx = this.ctx;
    const cam = this.camera;
    ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);

    // 背景：网格
    this.drawGrid();

    // 经验球
    for (const o of this.orbs) {
      if (!cam.isVisible(o.x, o.y, 8, 32)) continue;
      const s = cam.worldToScreen(o.x, o.y);
      ctx.fillStyle = "#5cd1ff";
      ctx.beginPath();
      ctx.arc(s.x, s.y, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "rgba(180,235,255,0.4)";
      ctx.beginPath();
      ctx.arc(s.x, s.y, 9, 0, Math.PI * 2);
      ctx.fill();
    }

    // 灼热光环可视化（绘制半透明圆）
    const aura = this.player.weapons.find((w) => w.id === "aura");
    if (aura) {
      const radius = 80 + aura.projectileCount * 12;
      const ps = cam.worldToScreen(this.player.x, this.player.y);
      const grd = ctx.createRadialGradient(
        ps.x,
        ps.y,
        radius * 0.2,
        ps.x,
        ps.y,
        radius,
      );
      grd.addColorStop(0, "rgba(255,180,80,0.18)");
      grd.addColorStop(1, "rgba(255,120,40,0)");
      ctx.fillStyle = grd;
      ctx.beginPath();
      ctx.arc(ps.x, ps.y, radius, 0, Math.PI * 2);
      ctx.fill();
    }

    // 敌人
    for (const e of this.enemies) {
      if (!cam.isVisible(e.x, e.y, e.type.radius, 64)) continue;
      this.drawEnemy(e);
    }

    // 玩家
    this.drawPlayer();

    // 投射物
    for (const p of this.projectiles) {
      if (!cam.isVisible(p.x, p.y, p.radius, 32)) continue;
      const s = cam.worldToScreen(p.x, p.y);
      ctx.fillStyle = "#fff7a8";
      ctx.beginPath();
      ctx.arc(s.x, s.y, p.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "rgba(255,220,120,0.4)";
      ctx.beginPath();
      ctx.arc(s.x, s.y, p.radius + 4, 0, Math.PI * 2);
      ctx.fill();
    }

    // 环绕之刃
    const orbit = this.player.weapons.find((w) => w.id === "orbit");
    if (orbit) {
      const blades = this.getOrbitPositions(orbit);
      for (const b of blades) {
        const s = cam.worldToScreen(b.x, b.y);
        ctx.save();
        ctx.translate(s.x, s.y);
        ctx.rotate(this.orbitAngle * 3);
        ctx.fillStyle = "#bcd9ff";
        ctx.beginPath();
        ctx.moveTo(0, -b.r);
        ctx.lineTo(b.r * 0.6, 0);
        ctx.lineTo(0, b.r);
        ctx.lineTo(-b.r * 0.6, 0);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = "#5fa8ff";
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.restore();
      }
    }

    // HUD
    this.drawHUD();
  }

  private drawGrid(): void {
    const ctx = this.ctx;
    const cam = this.camera;
    const cell = 80;
    const startX = Math.floor(cam.x / cell) * cell;
    const startY = Math.floor(cam.y / cell) * cell;
    ctx.strokeStyle = "#252836";
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = startX; x < cam.x + cam.viewW + cell; x += cell) {
      const sx = x - cam.x;
      ctx.moveTo(sx, 0);
      ctx.lineTo(sx, cam.viewH);
    }
    for (let y = startY; y < cam.y + cam.viewH + cell; y += cell) {
      const sy = y - cam.y;
      ctx.moveTo(0, sy);
      ctx.lineTo(cam.viewW, sy);
    }
    ctx.stroke();

    // 世界边界
    ctx.strokeStyle = "#553a3a";
    ctx.lineWidth = 4;
    const tl = cam.worldToScreen(0, 0);
    ctx.strokeRect(tl.x, tl.y, WORLD_W, WORLD_H);
  }

  private drawEnemy(e: Enemy): void {
    const ctx = this.ctx;
    const s = this.camera.worldToScreen(e.x, e.y);
    ctx.save();
    ctx.translate(s.x, s.y);
    const flashing = e.flash > 0;
    ctx.fillStyle = flashing ? "#ffffff" : e.type.color;
    ctx.strokeStyle = "#1a1d27";
    ctx.lineWidth = 2;
    const r = e.type.radius;
    if (e.type.shape === "square") {
      ctx.beginPath();
      ctx.rect(-r, -r, r * 2, r * 2);
      ctx.fill();
      ctx.stroke();
    } else if (e.type.shape === "triangle") {
      ctx.beginPath();
      ctx.moveTo(0, -r);
      ctx.lineTo(r, r);
      ctx.lineTo(-r, r);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else {
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        const px = Math.cos(a) * r;
        const py = Math.sin(a) * r;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
    // 血条（少量血量丢失时才显示）
    if (e.hp < e.maxHp) {
      const w = r * 2;
      const ratio = Math.max(0, e.hp / e.maxHp);
      ctx.fillStyle = "#000";
      ctx.fillRect(s.x - r, s.y - r - 8, w, 4);
      ctx.fillStyle = "#ff5a5a";
      ctx.fillRect(s.x - r, s.y - r - 8, w * ratio, 4);
    }
  }

  private drawPlayer(): void {
    const ctx = this.ctx;
    const s = this.camera.worldToScreen(this.player.x, this.player.y);
    // 拾取范围（弱可视化）
    ctx.strokeStyle = "rgba(120,200,255,0.18)";
    ctx.beginPath();
    ctx.arc(s.x, s.y, this.player.stats.pickupRadius, 0, Math.PI * 2);
    ctx.stroke();

    const flashing =
      this.player.invuln > 0 && Math.floor(performance.now() / 80) % 2 === 0;
    ctx.fillStyle = flashing ? "#ffffff" : "#ffd55a";
    ctx.strokeStyle = "#1a1d27";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(s.x, s.y, this.player.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // 眼睛朝向移动方向
    const ax = this.input.axis();
    const dir = normalize(ax.x, ax.y);
    ctx.fillStyle = "#1a1d27";
    ctx.beginPath();
    ctx.arc(s.x + dir.x * 5, s.y + dir.y * 5 - 2, 3, 0, Math.PI * 2);
    ctx.fill();
  }

  private drawHUD(): void {
    const ctx = this.ctx;
    const W = this.canvas.width;

    // 顶部：经验条
    const expBarH = 10;
    ctx.fillStyle = "#1a1d27";
    ctx.fillRect(0, 0, W, expBarH);
    const ratio = this.exp / this.expToNext;
    ctx.fillStyle = "#5cd1ff";
    ctx.fillRect(0, 0, W * ratio, expBarH);

    // 文本：等级、时间、击杀
    ctx.fillStyle = "#fff";
    ctx.font = "bold 18px Segoe UI, sans-serif";
    ctx.textBaseline = "top";
    ctx.fillText(`LV ${this.level}`, 16, 18);
    const t = Math.floor(this.elapsed);
    const mm = String(Math.floor(t / 60)).padStart(2, "0");
    const ss = String(t % 60).padStart(2, "0");
    ctx.textAlign = "center";
    ctx.fillText(`${mm}:${ss}`, W / 2, 18);
    ctx.textAlign = "right";
    ctx.fillText(`击杀 ${this.killCount}`, W - 16, 18);
    ctx.textAlign = "left";

    // 玩家血条（左下）
    const hpW = 240;
    const hpH = 18;
    const hpX = 16;
    const hpY = this.canvas.height - 32;
    ctx.fillStyle = "#1a1d27";
    ctx.fillRect(hpX - 2, hpY - 2, hpW + 4, hpH + 4);
    ctx.fillStyle = "#3b1e1e";
    ctx.fillRect(hpX, hpY, hpW, hpH);
    const hpRatio = Math.max(0, this.player.stats.hp / this.player.stats.maxHp);
    ctx.fillStyle = "#e44a4a";
    ctx.fillRect(hpX, hpY, hpW * hpRatio, hpH);
    ctx.fillStyle = "#fff";
    ctx.font = "bold 13px Segoe UI, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(
      `${Math.ceil(this.player.stats.hp)} / ${this.player.stats.maxHp}`,
      hpX + hpW / 2,
      hpY + hpH / 2 + 1,
    );
    ctx.textAlign = "left";
    ctx.textBaseline = "alphabetic";
  }
}
