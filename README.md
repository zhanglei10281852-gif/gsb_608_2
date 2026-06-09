# Summer Survivors

一个使用 **原生 HTML5 Canvas + TypeScript** 实现的 Survivors-like（类《吸血鬼幸存者》）2D 生存小游戏。**未引入任何游戏引擎或第三方游戏框架**，仅使用 Vite 作为开发与构建工具。

## 玩法

- **移动**：`WASD` 或 方向键 控制角色，相机自动跟随玩家。
- **自动攻击**：武器按固定间隔自动攻击最近的敌人，无需手动开火。
- **敌人**：从屏幕外围波次刷新，向玩家移动并造成接触伤害。
  - 普通小怪（红色方块）
  - 快速怪（绿色三角形）
  - 高血量大怪（紫色六边形）
- **难度递增**：随生存时间推进，敌人刷新频率、数量、生命与伤害逐步提升。
- **经验与升级**：击杀敌人掉落蓝色经验球，被吸取后累积经验；满经验后暂停游戏，弹出 **3 选 1 强化卡片**（攻击、攻速、移速、生命、新武器等）。
- **游戏结束**：玩家血量归零时显示生存时间、击杀数与等级，可点击「重新开始」。

## HUD

- 顶部：经验条
- 左上：当前等级
- 顶部居中：生存时间
- 右上：击杀数
- 左下：玩家血量

## 技术细节

- 主循环：`requestAnimationFrame` + `deltaTime`，目标 60FPS。
- 渲染：纯 HTML5 Canvas 2D。
- 碰撞：圆-圆碰撞检测。
- 敌人 AI：直线追踪玩家 + 简单互相排斥。
- 输入：键盘 WASD / 方向键。
- 工程：TypeScript + Vite，无任何游戏引擎/物理库。

## 运行

```bash
# 安装依赖
npm install

# 启动开发服务器（默认 http://localhost:5173 ）
npm run dev

# 生产构建
npm run build

# 预览生产构建
npm run preview
```

打开浏览器即可游玩。

## 目录结构

```
Summer/
├── index.html           # 页面与 UI 覆盖层（升级 / 结算）
├── package.json
├── tsconfig.json
├── vite.config.ts
└── src/
    ├── main.ts          # 入口：主循环、UI 绑定、自适应缩放
    ├── game.ts          # 核心游戏逻辑、渲染、HUD
    ├── player.ts        # 玩家与武器数据
    ├── enemy.ts         # 敌人定义（3 种）
    ├── projectile.ts    # 投射物
    ├── expOrb.ts        # 经验球
    ├── upgrades.ts      # 升级卡片池与抽卡逻辑
    ├── camera.ts        # 跟随相机
    ├── input.ts         # 键盘输入
    └── utils.ts         # 通用数学工具
```
