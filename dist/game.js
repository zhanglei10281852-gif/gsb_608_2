"use strict";
const CANVAS_WIDTH = 960;
const CANVAS_HEIGHT = 640;
const UPGRADES = [
    {
        id: 'attack_damage',
        name: '攻击力提升',
        description: '武器伤害增加 25%',
        icon: '⚔️',
        apply: (game) => {
            game.player.attackDamage *= 1.25;
        }
    },
    {
        id: 'attack_speed',
        name: '攻击速度',
        description: '攻击速度提升 20%',
        icon: '⚡',
        apply: (game) => {
            game.player.attackSpeed *= 0.8;
        }
    },
    {
        id: 'move_speed',
        name: '移动速度',
        description: '移动速度提升 15%',
        icon: '👟',
        apply: (game) => {
            game.player.speed *= 1.15;
        }
    },
    {
        id: 'max_health',
        name: '生命上限',
        description: '最大生命值 +30，并回满生命',
        icon: '❤️',
        apply: (game) => {
            game.player.maxHealth += 30;
            game.player.health = game.player.maxHealth;
        }
    },
    {
        id: 'projectile_speed',
        name: '飞弹速度',
        description: '飞弹飞行速度提升 30%',
        icon: '💨',
        apply: (game) => {
            game.player.projectileSpeed *= 1.3;
        }
    },
    {
        id: 'heal',
        name: '恢复生命',
        description: '立即恢复 50% 最大生命值',
        icon: '💚',
        apply: (game) => {
            game.player.health = Math.min(game.player.maxHealth, game.player.health + game.player.maxHealth * 0.5);
        }
    },
    {
        id: 'multi_shot',
        name: '多重射击',
        description: '每次攻击发射 2 发飞弹',
        icon: '🎯',
        apply: (game) => {
            game.player.attackCooldown = (game.player.attackCooldown || 1) + 1;
        }
    },
    {
        id: 'exp_magnet',
        name: '经验磁铁',
        description: '经验球拾取范围增大',
        icon: '🧲',
        apply: (game) => {
            game.player.radius += 20;
        }
    }
];
function createGame() {
    const canvas = document.getElementById('gameCanvas');
    const ctx = canvas.getContext('2d');
    return {
        canvas,
        ctx,
        camera: { x: 0, y: 0 },
        player: createPlayer(),
        enemies: [],
        projectiles: [],
        expOrbs: [],
        input: { up: false, down: false, left: false, right: false },
        gameTime: 0,
        kills: 0,
        isRunning: false,
        isPaused: false,
        isGameOver: false,
        isUpgradeScreen: false,
        availableUpgrades: [],
        spawnTimer: 0,
        spawnInterval: 2.0,
        enemyIdCounter: 0,
        projectileIdCounter: 0,
        expOrbIdCounter: 0,
        lastFrameTime: 0,
        deltaTime: 0,
        mapWidth: 4000,
        mapHeight: 4000
    };
}
function createPlayer() {
    return {
        x: 2000,
        y: 2000,
        radius: 20,
        speed: 200,
        maxHealth: 100,
        health: 100,
        level: 1,
        exp: 0,
        expToNextLevel: 10,
        attackDamage: 10,
        attackSpeed: 0.8,
        attackCooldown: 1,
        lastAttackTime: 0,
        projectileSpeed: 400,
        invincibleTime: 0.5,
        lastDamageTime: -999
    };
}
function createEnemy(type, x, y, gameTime) {
    const difficulty = 1 + gameTime / 120;
    const configs = {
        normal: {
            radius: 15,
            speed: 80,
            maxHealth: 20,
            damage: 10,
            expReward: 2,
            color: '#e94560'
        },
        fast: {
            radius: 12,
            speed: 150,
            maxHealth: 10,
            damage: 8,
            expReward: 3,
            color: '#ffd700'
        },
        tank: {
            radius: 25,
            speed: 40,
            maxHealth: 80,
            damage: 25,
            expReward: 8,
            color: '#533483'
        }
    };
    const config = configs[type];
    return {
        id: 0,
        type,
        x,
        y,
        radius: config.radius,
        speed: config.speed * (0.8 + difficulty * 0.2),
        maxHealth: Math.floor(config.maxHealth * (1 + difficulty * 0.3)),
        health: Math.floor(config.maxHealth * (1 + difficulty * 0.3)),
        damage: Math.floor(config.damage * (1 + difficulty * 0.2)),
        expReward: Math.floor(config.expReward * (1 + difficulty * 0.1)),
        color: config.color,
        hitFlash: 0
    };
}
function createProjectile(x, y, targetX, targetY, damage, speed) {
    const dx = targetX - x;
    const dy = targetY - y;
    const dist = Math.sqrt(dx * dx + dy * dy);
    const vx = (dx / dist) * speed;
    const vy = (dy / dist) * speed;
    return {
        id: 0,
        x,
        y,
        vx,
        vy,
        radius: 6,
        damage,
        speed,
        lifeTime: 0,
        maxLifeTime: 3
    };
}
function createExpOrb(x, y, value) {
    return {
        id: 0,
        x,
        y,
        radius: 8,
        value,
        attractSpeed: 300
    };
}
function setupInput(game) {
    const keyMap = {
        'w': 'up',
        'W': 'up',
        'ArrowUp': 'up',
        's': 'down',
        'S': 'down',
        'ArrowDown': 'down',
        'a': 'left',
        'A': 'left',
        'ArrowLeft': 'left',
        'd': 'right',
        'D': 'right',
        'ArrowRight': 'right'
    };
    window.addEventListener('keydown', (e) => {
        const action = keyMap[e.key];
        if (action) {
            game.input[action] = true;
            e.preventDefault();
        }
    });
    window.addEventListener('keyup', (e) => {
        const action = keyMap[e.key];
        if (action) {
            game.input[action] = false;
            e.preventDefault();
        }
    });
}
function spawnEnemy(game) {
    const angle = Math.random() * Math.PI * 2;
    const spawnDistance = Math.max(CANVAS_WIDTH, CANVAS_HEIGHT) * 0.7;
    const spawnX = game.player.x + Math.cos(angle) * spawnDistance;
    const spawnY = game.player.y + Math.sin(angle) * spawnDistance;
    const clampedX = Math.max(50, Math.min(game.mapWidth - 50, spawnX));
    const clampedY = Math.max(50, Math.min(game.mapHeight - 50, spawnY));
    let type = 'normal';
    const rand = Math.random();
    if (game.gameTime > 30) {
        if (rand < 0.25) {
            type = 'fast';
        }
        else if (rand < 0.35 && game.gameTime > 60) {
            type = 'tank';
        }
    }
    const enemy = createEnemy(type, clampedX, clampedY, game.gameTime);
    enemy.id = game.enemyIdCounter++;
    game.enemies.push(enemy);
}
function findNearestEnemy(game) {
    let nearest = null;
    let nearestDist = Infinity;
    for (const enemy of game.enemies) {
        const dx = enemy.x - game.player.x;
        const dy = enemy.y - game.player.y;
        const dist = dx * dx + dy * dy;
        if (dist < nearestDist) {
            nearestDist = dist;
            nearest = enemy;
        }
    }
    return nearest;
}
function updatePlayer(game) {
    const dt = game.deltaTime;
    const player = game.player;
    let dx = 0;
    let dy = 0;
    if (game.input.up)
        dy -= 1;
    if (game.input.down)
        dy += 1;
    if (game.input.left)
        dx -= 1;
    if (game.input.right)
        dx += 1;
    if (dx !== 0 || dy !== 0) {
        const length = Math.sqrt(dx * dx + dy * dy);
        dx /= length;
        dy /= length;
        player.x += dx * player.speed * dt;
        player.y += dy * player.speed * dt;
        player.x = Math.max(player.radius, Math.min(game.mapWidth - player.radius, player.x));
        player.y = Math.max(player.radius, Math.min(game.mapHeight - player.radius, player.y));
    }
}
function updateEnemies(game) {
    const dt = game.deltaTime;
    const player = game.player;
    for (let i = game.enemies.length - 1; i >= 0; i--) {
        const enemy = game.enemies[i];
        const dx = player.x - enemy.x;
        const dy = player.y - enemy.y;
        const dist = Math.sqrt(dx * dx + dy * dy);
        if (dist > 0) {
            enemy.x += (dx / dist) * enemy.speed * dt;
            enemy.y += (dy / dist) * enemy.speed * dt;
        }
        if (enemy.hitFlash > 0) {
            enemy.hitFlash -= dt;
        }
        const collisionDist = player.radius + enemy.radius;
        if (dist < collisionDist) {
            if (game.gameTime - player.lastDamageTime > player.invincibleTime) {
                player.health -= enemy.damage;
                player.lastDamageTime = game.gameTime;
                if (player.health <= 0) {
                    player.health = 0;
                    gameOver(game);
                }
            }
        }
    }
}
function updateProjectiles(game) {
    const dt = game.deltaTime;
    for (let i = game.projectiles.length - 1; i >= 0; i--) {
        const proj = game.projectiles[i];
        proj.x += proj.vx * dt;
        proj.y += proj.vy * dt;
        proj.lifeTime += dt;
        if (proj.lifeTime >= proj.maxLifeTime) {
            game.projectiles.splice(i, 1);
            continue;
        }
        for (let j = game.enemies.length - 1; j >= 0; j--) {
            const enemy = game.enemies[j];
            const dx = proj.x - enemy.x;
            const dy = proj.y - enemy.y;
            const dist = Math.sqrt(dx * dx + dy * dy);
            if (dist < proj.radius + enemy.radius) {
                enemy.health -= proj.damage;
                enemy.hitFlash = 0.1;
                game.projectiles.splice(i, 1);
                if (enemy.health <= 0) {
                    killEnemy(game, j);
                }
                break;
            }
        }
    }
}
function killEnemy(game, index) {
    const enemy = game.enemies[index];
    const expOrb = createExpOrb(enemy.x, enemy.y, enemy.expReward);
    expOrb.id = game.expOrbIdCounter++;
    game.expOrbs.push(expOrb);
    game.enemies.splice(index, 1);
    game.kills++;
}
function updateExpOrbs(game) {
    const dt = game.deltaTime;
    const player = game.player;
    const pickupRange = player.radius + 10;
    const attractRange = player.radius + 150;
    for (let i = game.expOrbs.length - 1; i >= 0; i--) {
        const orb = game.expOrbs[i];
        const dx = player.x - orb.x;
        const dy = player.y - orb.y;
        const dist = Math.sqrt(dx * dx + dy * dy);
        if (dist < pickupRange) {
            addExp(game, orb.value);
            game.expOrbs.splice(i, 1);
        }
        else if (dist < attractRange) {
            const speed = orb.attractSpeed * (1 - dist / attractRange + 0.3);
            orb.x += (dx / dist) * speed * dt;
            orb.y += (dy / dist) * speed * dt;
        }
    }
}
function addExp(game, amount) {
    const player = game.player;
    player.exp += amount;
    while (player.exp >= player.expToNextLevel) {
        player.exp -= player.expToNextLevel;
        levelUp(game);
    }
}
function levelUp(game) {
    game.player.level++;
    game.player.expToNextLevel = Math.floor(game.player.expToNextLevel * 1.5);
    game.isPaused = true;
    game.isUpgradeScreen = true;
    showUpgradeScreen(game);
}
function showUpgradeScreen(game) {
    const panel = document.getElementById('upgradePanel');
    const cardsContainer = document.getElementById('upgradeCards');
    const shuffled = [...UPGRADES].sort(() => Math.random() - 0.5);
    game.availableUpgrades = shuffled.slice(0, 3);
    cardsContainer.innerHTML = '';
    for (const upgrade of game.availableUpgrades) {
        const card = document.createElement('div');
        card.className = 'upgrade-card';
        card.innerHTML = `
            <div class="icon">${upgrade.icon}</div>
            <div class="name">${upgrade.name}</div>
            <div class="desc">${upgrade.description}</div>
        `;
        card.addEventListener('click', () => selectUpgrade(game, upgrade));
        cardsContainer.appendChild(card);
    }
    panel.style.display = 'flex';
}
function selectUpgrade(game, upgrade) {
    upgrade.apply(game);
    const panel = document.getElementById('upgradePanel');
    panel.style.display = 'none';
    game.isUpgradeScreen = false;
    game.isPaused = false;
    game.lastFrameTime = performance.now() / 1000;
}
function updateWeapons(game) {
    if (game.enemies.length === 0)
        return;
    const player = game.player;
    if (game.gameTime - player.lastAttackTime >= player.attackSpeed) {
        const nearest = findNearestEnemy(game);
        if (nearest) {
            const shotCount = player.attackCooldown || 1;
            for (let i = 0; i < shotCount; i++) {
                let targetX = nearest.x;
                let targetY = nearest.y;
                if (shotCount > 1) {
                    const angleOffset = (i - (shotCount - 1) / 2) * 0.2;
                    const dx = nearest.x - player.x;
                    const dy = nearest.y - player.y;
                    const angle = Math.atan2(dy, dx) + angleOffset;
                    const dist = Math.sqrt(dx * dx + dy * dy);
                    targetX = player.x + Math.cos(angle) * dist;
                    targetY = player.y + Math.sin(angle) * dist;
                }
                const proj = createProjectile(player.x, player.y, targetX, targetY, player.attackDamage, player.projectileSpeed);
                proj.id = game.projectileIdCounter++;
                game.projectiles.push(proj);
            }
            player.lastAttackTime = game.gameTime;
        }
    }
}
function updateCamera(game) {
    game.camera.x = game.player.x - CANVAS_WIDTH / 2;
    game.camera.y = game.player.y - CANVAS_HEIGHT / 2;
}
function updateSpawning(game) {
    const dt = game.deltaTime;
    game.spawnTimer += dt;
    const difficulty = 1 + game.gameTime / 60;
    const currentSpawnInterval = Math.max(0.3, game.spawnInterval / difficulty);
    if (game.spawnTimer >= currentSpawnInterval) {
        game.spawnTimer = 0;
        const spawnCount = Math.min(5, Math.floor(1 + game.gameTime / 60));
        for (let i = 0; i < spawnCount; i++) {
            spawnEnemy(game);
        }
    }
}
function drawBackground(game) {
    const ctx = game.ctx;
    const cam = game.camera;
    ctx.fillStyle = '#0f3460';
    ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
    const gridSize = 80;
    const startX = -cam.x % gridSize;
    const startY = -cam.y % gridSize;
    ctx.strokeStyle = '#16213e';
    ctx.lineWidth = 1;
    for (let x = startX; x < CANVAS_WIDTH; x += gridSize) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, CANVAS_HEIGHT);
        ctx.stroke();
    }
    for (let y = startY; y < CANVAS_HEIGHT; y += gridSize) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(CANVAS_WIDTH, y);
        ctx.stroke();
    }
    ctx.strokeStyle = '#e94560';
    ctx.lineWidth = 4;
    ctx.strokeRect(-cam.x, -cam.y, game.mapWidth, game.mapHeight);
}
function drawPlayer(game) {
    const ctx = game.ctx;
    const player = game.player;
    const cam = game.camera;
    const screenX = player.x - cam.x;
    const screenY = player.y - cam.y;
    const invincible = game.gameTime - player.lastDamageTime < player.invincibleTime;
    ctx.save();
    if (invincible) {
        ctx.globalAlpha = 0.5 + Math.sin(game.gameTime * 20) * 0.3;
    }
    const gradient = ctx.createRadialGradient(screenX, screenY, 0, screenX, screenY, player.radius);
    gradient.addColorStop(0, '#4ecdc4');
    gradient.addColorStop(1, '#45b7d1');
    ctx.beginPath();
    ctx.arc(screenX, screenY, player.radius, 0, Math.PI * 2);
    ctx.fillStyle = gradient;
    ctx.fill();
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.fillStyle = '#16213e';
    ctx.beginPath();
    ctx.arc(screenX - 5, screenY - 3, 4, 0, Math.PI * 2);
    ctx.arc(screenX + 5, screenY - 3, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
}
function drawEnemies(game) {
    const ctx = game.ctx;
    const cam = game.camera;
    for (const enemy of game.enemies) {
        const screenX = enemy.x - cam.x;
        const screenY = enemy.y - cam.y;
        if (screenX < -50 || screenX > CANVAS_WIDTH + 50 ||
            screenY < -50 || screenY > CANVAS_HEIGHT + 50) {
            continue;
        }
        ctx.save();
        let color = enemy.color;
        if (enemy.hitFlash > 0) {
            color = '#fff';
        }
        const gradient = ctx.createRadialGradient(screenX, screenY, 0, screenX, screenY, enemy.radius);
        gradient.addColorStop(0, color);
        gradient.addColorStop(1, shadeColor(color, -30));
        ctx.beginPath();
        ctx.arc(screenX, screenY, enemy.radius, 0, Math.PI * 2);
        ctx.fillStyle = gradient;
        ctx.fill();
        ctx.strokeStyle = shadeColor(color, -50);
        ctx.lineWidth = 2;
        ctx.stroke();
        if (enemy.health < enemy.maxHealth) {
            const barWidth = enemy.radius * 2;
            const barHeight = 4;
            const barX = screenX - barWidth / 2;
            const barY = screenY - enemy.radius - 10;
            ctx.fillStyle = '#333';
            ctx.fillRect(barX, barY, barWidth, barHeight);
            ctx.fillStyle = '#4ecdc4';
            ctx.fillRect(barX, barY, barWidth * (enemy.health / enemy.maxHealth), barHeight);
        }
        ctx.restore();
    }
}
function drawProjectiles(game) {
    const ctx = game.ctx;
    const cam = game.camera;
    for (const proj of game.projectiles) {
        const screenX = proj.x - cam.x;
        const screenY = proj.y - cam.y;
        const gradient = ctx.createRadialGradient(screenX, screenY, 0, screenX, screenY, proj.radius);
        gradient.addColorStop(0, '#fff');
        gradient.addColorStop(0.5, '#ffd700');
        gradient.addColorStop(1, '#ff6b35');
        ctx.beginPath();
        ctx.arc(screenX, screenY, proj.radius, 0, Math.PI * 2);
        ctx.fillStyle = gradient;
        ctx.fill();
        ctx.shadowColor = '#ffd700';
        ctx.shadowBlur = 10;
        ctx.fill();
        ctx.shadowBlur = 0;
    }
}
function drawExpOrbs(game) {
    const ctx = game.ctx;
    const cam = game.camera;
    for (const orb of game.expOrbs) {
        const screenX = orb.x - cam.x;
        const screenY = orb.y - cam.y;
        const gradient = ctx.createRadialGradient(screenX, screenY, 0, screenX, screenY, orb.radius);
        gradient.addColorStop(0, '#fff');
        gradient.addColorStop(1, '#4ecdc4');
        ctx.beginPath();
        ctx.arc(screenX, screenY, orb.radius, 0, Math.PI * 2);
        ctx.fillStyle = gradient;
        ctx.fill();
        ctx.shadowColor = '#4ecdc4';
        ctx.shadowBlur = 8;
        ctx.fill();
        ctx.shadowBlur = 0;
    }
}
function render(game) {
    const ctx = game.ctx;
    ctx.clearRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
    drawBackground(game);
    drawExpOrbs(game);
    drawEnemies(game);
    drawProjectiles(game);
    drawPlayer(game);
}
function updateHUD(game) {
    const minutes = Math.floor(game.gameTime / 60);
    const seconds = Math.floor(game.gameTime % 60);
    const timeStr = `${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`;
    document.getElementById('timeText').textContent = timeStr;
    document.getElementById('killsText').textContent = game.kills.toString();
    const healthPercent = (game.player.health / game.player.maxHealth) * 100;
    document.getElementById('healthBar').style.width = `${healthPercent}%`;
    const expPercent = (game.player.exp / game.player.expToNextLevel) * 100;
    document.getElementById('expBar').style.width = `${expPercent}%`;
    document.getElementById('levelText').textContent = `等级 ${game.player.level}`;
}
function gameOver(game) {
    game.isRunning = false;
    game.isGameOver = true;
    const minutes = Math.floor(game.gameTime / 60);
    const seconds = Math.floor(game.gameTime % 60);
    const timeStr = `${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`;
    document.getElementById('finalTime').textContent = timeStr;
    document.getElementById('finalKills').textContent = game.kills.toString();
    document.getElementById('finalLevel').textContent = game.player.level.toString();
    document.getElementById('gameOverPanel').style.display = 'flex';
}
function gameLoop(currentTime) {
    const game = window.game;
    const currentTimeSeconds = currentTime / 1000;
    game.deltaTime = Math.min(0.05, currentTimeSeconds - game.lastFrameTime);
    game.lastFrameTime = currentTimeSeconds;
    if (game.isRunning && !game.isPaused) {
        game.gameTime += game.deltaTime;
        updatePlayer(game);
        updateEnemies(game);
        updateWeapons(game);
        updateProjectiles(game);
        updateExpOrbs(game);
        updateSpawning(game);
        updateCamera(game);
        updateHUD(game);
    }
    if (game.isRunning) {
        render(game);
    }
    requestAnimationFrame(gameLoop);
}
function startGame(game) {
    game.player = createPlayer();
    game.enemies = [];
    game.projectiles = [];
    game.expOrbs = [];
    game.gameTime = 0;
    game.kills = 0;
    game.isRunning = true;
    game.isPaused = false;
    game.isGameOver = false;
    game.isUpgradeScreen = false;
    game.spawnTimer = 0;
    game.enemyIdCounter = 0;
    game.projectileIdCounter = 0;
    game.expOrbIdCounter = 0;
    game.lastFrameTime = performance.now() / 1000;
    document.getElementById('startPanel').style.display = 'none';
    document.getElementById('gameOverPanel').style.display = 'none';
    document.getElementById('upgradePanel').style.display = 'none';
    updateCamera(game);
    updateHUD(game);
}
function shadeColor(color, percent) {
    const num = parseInt(color.replace('#', ''), 16);
    const amt = Math.round(2.55 * percent);
    const R = (num >> 16) + amt;
    const G = (num >> 8 & 0x00FF) + amt;
    const B = (num & 0x0000FF) + amt;
    return '#' + (0x1000000 +
        (R < 255 ? R < 1 ? 0 : R : 255) * 0x10000 +
        (G < 255 ? G < 1 ? 0 : G : 255) * 0x100 +
        (B < 255 ? B < 1 ? 0 : B : 255)).toString(16).slice(1);
}
window.addEventListener('DOMContentLoaded', () => {
    const game = createGame();
    window.game = game;
    setupInput(game);
    document.getElementById('startBtn').addEventListener('click', () => {
        startGame(game);
    });
    document.getElementById('restartBtn').addEventListener('click', () => {
        startGame(game);
    });
    requestAnimationFrame(gameLoop);
});
