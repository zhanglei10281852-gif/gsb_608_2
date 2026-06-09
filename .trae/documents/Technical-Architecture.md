## 1. 架构设计

```mermaid
flowchart TD
    subgraph 浏览器前端
        "index.html" --> "Canvas 2D 渲染层"
        "index.html" --> "DOM UI 层 (HUD/菜单/卡片)"
        "game.ts" --> "游戏主循环"
        "game.ts" --> "游戏状态管理"
        "game.ts" --> "实体系统"
        "game.ts" --> "碰撞检测系统"
        "game.ts" --> "升级系统"
        "game.ts" --> "Canvas 2D 渲染层"
        "game.ts" --> "DOM UI 层 (HUD/菜单/卡片)"
    end
```

**架构说明**：纯单页应用，无后端。TypeScript 代码组织为模块化结构，最终打包编译为单个 ES2020 JS 文件，在浏览器原生运行，无任何运行时框架依赖。渲染采用 Canvas 2D（世界场景）+ DOM overlay（HUD/菜单/升级卡片）混合方案，平衡性能与 UI 交互易用性。

## 2. 技术说明

- **前端核心**：原生 HTML5 Canvas 2D API + TypeScript 5.x
- **打包工具**：esbuild（仅用于将 TS 打包为单文件浏览器可运行 JS，无任何 runtime 依赖注入）
- **后端**：无
- **数据库**：无（游戏状态完全在内存中，单局结束即销毁）
- **外部依赖**：无第三方游戏引擎/框架/库
- **运行环境**：任意现代浏览器（Chrome/Firefox/Edge/Safari 最新版）

## 3. 页面路由

本游戏为单页面应用，无 URL 路由。游戏内部通过状态机管理"场景"切换：

| 状态名 | 说明 |
|--------|------|
| MENU | 开始菜单界面 |
| PLAYING | 游戏进行中 |
| LEVEL_UP | 升级选择界面（游戏暂停） |
| GAME_OVER | 结算界面 |

## 4. 核心模块与类型定义

### 4.1 游戏状态（GameState）

```typescript
interface GameState {
  scene: 'MENU' | 'PLAYING' | 'LEVEL_UP' | 'GAME_OVER';
  time: number;            // 本局已生存秒数
  kills: number;           // 击杀数
  level: number;           // 当前等级
  exp: number;             // 当前经验
  expToNext: number;       // 升级所需经验
  player: Player;
  enemies: Enemy[];
  bullets: Bullet[];
  expOrbs: ExpOrb[];
  weapons: Weapon[];
  camera: { x: number; y: number };
  difficulty: number;      // 难度系数（随时间增长）
  spawnTimer: number;      // 刷怪计时
  upgradeChoices: Upgrade[]; // 当前升级选项
}
```

### 4.2 实体类型

```typescript
interface Vec2 { x: number; y: number; }

interface Player {
  pos: Vec2;
  radius: number;
  speed: number;
  hp: number;
  maxHp: number;
  invulnTimer: number;    // 受伤无敌帧
}

type EnemyType = 'normal' | 'fast' | 'tank';
interface Enemy {
  pos: Vec2;
  radius: number;
  speed: number;
  hp: number;
  maxHp: number;
  damage: number;
  type: EnemyType;
  color: string;
  expValue: number;
}

interface Bullet {
  pos: Vec2;
  vel: Vec2;
  radius: number;
  damage: number;
  life: number;           // 剩余存活时间
}

interface ExpOrb {
  pos: Vec2;
  value: number;
  radius: number;
}

interface Weapon {
  id: string;
  name: string;
  cooldown: number;       // 攻击间隔（秒）
  timer: number;          // 当前冷却计时
  damage: number;
  fire(state: GameState): void;
}
```

### 4.3 升级选项（Upgrade）

```typescript
interface Upgrade {
  id: string;
  name: string;
  desc: string;
  icon: string;           // 简单 emoji 或字符
  apply(state: GameState): void;
}
```

## 5. 文件结构

```
/
├── index.html           # 入口 HTML，包含 Canvas 与 DOM UI 骨架
├── package.json         # 仅包含 devDependency esbuild 与 build/serve 脚本
├── tsconfig.json        # TS 配置（strict, target ES2020, module ESNext）
└── src/
    └── game.ts          # 全部游戏逻辑（按模块分区：类型/状态/实体/武器/升级/循环/渲染/输入/UI）
```

## 6. 关键实现要点

### 6.1 主循环
- 使用 `requestAnimationFrame` 驱动
- 基于 `deltaTime`（秒）更新所有实体，保证不同帧率下逻辑一致
- 目标 60 FPS，使用 accumulator 锁步可选但本项目直接用 deltaTime 即可

### 6.2 相机
- 相机中心 = 玩家位置
- 绘制时所有世界坐标减去相机偏移
- 背景绘制无限网格（mod 循环）

### 6.3 敌人刷新
- 在玩家为圆心、略大于屏幕对角线一半的圆环上随机角度生成
- 按 `difficulty` 曲线调整 spawn 间隔和每次刷怪数量
- 敌人类型按权重随机，时间越久高级敌人权重越高

### 6.4 碰撞检测
- 全部使用圆形碰撞（距离平方比较，避免开方）
- 子弹 vs 敌人：每帧遍历子弹附近敌人
- 敌人 vs 玩家：接触扣血 + 0.5s 无敌帧
- 经验球 vs 玩家：进入吸附半径后向玩家飞行

### 6.5 武器
- 初始武器：MagicMissile（飞弹），自动锁定最近敌人发射弹射子弹
- 可解锁额外武器（升级选项中"新增武器"）
- 每个武器独立冷却计时

### 6.6 升级系统
- 升级所需经验 = `10 + level * 5 + floor(level * level * 0.5)`（简单曲线）
- 升级时暂停游戏（deltaTime 强制为 0，或直接切 LEVEL_UP 场景不更新）
- 从升级池中随机不重复抽取 3 项；不足 3 项时剩余为"恢复 25% HP"等通用项
- 点击卡片后应用效果并切回 PLAYING

### 6.7 难度曲线
- `difficulty = 1 + time / 60`（每分钟 +1）
- 敌人 HP = 基础值 * (1 + difficulty * 0.3)
- 敌人速度 = 基础值 * (1 + difficulty * 0.05)
- 刷怪间隔 = 初始值 / (1 + difficulty * 0.5)
- 每次刷怪数量随 difficulty 增加

### 6.8 渲染分层（从底到顶）
1. 背景网格
2. 经验球
3. 敌人
4. 玩家
5. 子弹
6. 受伤红色 vignette 遮罩
