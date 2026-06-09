import type { Player, Weapon } from "./player";

/** 升级卡片定义 */
export interface UpgradeCard {
  id: string;
  name: string;
  desc: string;
  icon: string;
  /** 是否仍可作为可选项（例如某些武器只能添加一次） */
  available: (p: Player) => boolean;
  apply: (p: Player) => void;
}

export const ALL_UPGRADES: UpgradeCard[] = [
  {
    id: "atk",
    name: "锋利之刃",
    desc: "攻击力 +20%",
    icon: "⚔",
    available: () => true,
    apply: (p) => {
      p.stats.damageMul *= 1.2;
    },
  },
  {
    id: "atkspd",
    name: "迅捷之心",
    desc: "攻击速度 +15%",
    icon: "⚡",
    available: () => true,
    apply: (p) => {
      p.stats.attackSpeedMul *= 1.15;
    },
  },
  {
    id: "movespd",
    name: "疾风之靴",
    desc: "移动速度 +12%",
    icon: "👟",
    available: () => true,
    apply: (p) => {
      p.stats.speed *= 1.12;
    },
  },
  {
    id: "maxhp",
    name: "生命护符",
    desc: "最大生命 +20，并立即回血",
    icon: "❤",
    available: () => true,
    apply: (p) => {
      p.stats.maxHp += 20;
      p.heal(20);
    },
  },
  {
    id: "regen",
    name: "再生药剂",
    desc: "立即回复 30 点生命",
    icon: "✚",
    available: (p) => p.stats.hp < p.stats.maxHp,
    apply: (p) => {
      p.heal(30);
    },
  },
  {
    id: "pickup",
    name: "磁力宝石",
    desc: "经验球拾取范围 +40%",
    icon: "✦",
    available: () => true,
    apply: (p) => {
      p.stats.pickupRadius *= 1.4;
    },
  },
  {
    id: "missile_lvl",
    name: "强化飞弹",
    desc: "飞弹伤害 +25%、冷却 -10%",
    icon: "✱",
    available: (p) => !!p.weapons.find((w) => w.id === "missile"),
    apply: (p) => {
      const w = p.weapons.find((wp) => wp.id === "missile")!;
      w.baseDamage = Math.round(w.baseDamage * 1.25);
      w.cooldown *= 0.9;
      w.level += 1;
    },
  },
  {
    id: "missile_multi",
    name: "多重飞弹",
    desc: "飞弹每次发射数量 +1",
    icon: "✦✦",
    available: (p) => {
      const w = p.weapons.find((wp) => wp.id === "missile");
      return !!w && w.projectileCount < 5;
    },
    apply: (p) => {
      const w = p.weapons.find((wp) => wp.id === "missile")!;
      w.projectileCount += 1;
    },
  },
  {
    id: "weapon_orbit",
    name: "新武器：环绕之刃",
    desc: "添加环绕在身边持续伤害的飞刃",
    icon: "✺",
    available: (p) => !p.weapons.find((w) => w.id === "orbit"),
    apply: (p) => {
      const w: Weapon = {
        id: "orbit",
        name: "环绕之刃",
        cooldown: 0.12, // 用作每个 tick 的伤害节流间隔
        timer: 0,
        baseDamage: 8,
        projectileSpeed: 2.4, // 角速度 rad/s
        level: 1,
        projectileCount: 2, // 飞刃数量
      };
      p.weapons.push(w);
    },
  },
  {
    id: "weapon_aura",
    name: "新武器：灼热光环",
    desc: "周身光环每秒灼烧附近敌人",
    icon: "☼",
    available: (p) => !p.weapons.find((w) => w.id === "aura"),
    apply: (p) => {
      const w: Weapon = {
        id: "aura",
        name: "灼热光环",
        cooldown: 0.5, // 每 0.5 秒结算一次
        timer: 0,
        baseDamage: 6,
        projectileSpeed: 0,
        level: 1,
        projectileCount: 1, // 表示半径等级
      };
      p.weapons.push(w);
    },
  },
  {
    id: "orbit_lvl",
    name: "锋锐飞刃",
    desc: "环绕之刃伤害 +35%，飞刃 +1",
    icon: "✺✺",
    available: (p) => {
      const w = p.weapons.find((wp) => wp.id === "orbit");
      return !!w && w.projectileCount < 6;
    },
    apply: (p) => {
      const w = p.weapons.find((wp) => wp.id === "orbit")!;
      w.baseDamage = Math.round(w.baseDamage * 1.35);
      w.projectileCount += 1;
      w.level += 1;
    },
  },
  {
    id: "aura_lvl",
    name: "炽烈光环",
    desc: "光环伤害 +40%、范围扩大",
    icon: "☼+",
    available: (p) => !!p.weapons.find((w) => w.id === "aura"),
    apply: (p) => {
      const w = p.weapons.find((wp) => wp.id === "aura")!;
      w.baseDamage = Math.round(w.baseDamage * 1.4);
      w.projectileCount += 1;
      w.level += 1;
    },
  },
];

/** 从可用升级中随机抽取 n 个不重复 */
export function pickUpgrades(player: Player, n: number): UpgradeCard[] {
  const pool = ALL_UPGRADES.filter((u) => u.available(player));
  const result: UpgradeCard[] = [];
  const copy = pool.slice();
  while (result.length < n && copy.length > 0) {
    const idx = Math.floor(Math.random() * copy.length);
    result.push(copy.splice(idx, 1)[0]);
  }
  return result;
}
