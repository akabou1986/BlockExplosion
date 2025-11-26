/**
 * BlockExplosion
 * A grid-based action puzzle game.
 */

class Game {
    constructor() {
        this.canvas = document.getElementById('gameCanvas');
        this.ctx = this.canvas.getContext('2d');
        this.width = this.canvas.width;
        this.height = this.canvas.height;

        this.lastTime = 0;
        this.score = 0;
        this.lives = 3;
        this.isGameOver = false;

        // Grid settings
        this.gridSize = 40; // 40px blocks
        this.cols = this.width / this.gridSize;
        this.rows = this.height / this.gridSize;

        // Initialize components
        this.input = new InputHandler();
        this.grid = new GridManager(this.cols, this.rows, this.gridSize);
        this.player = new Player(this);
        this.enemies = [];
        this.renderer = new Renderer(this);

        // Bind methods
        this.loop = this.loop.bind(this);
        this.restart = this.restart.bind(this);

        // UI Event Listeners
        document.getElementById('restart-btn').addEventListener('click', this.restart);

        this.start();
    }

    start() {
        this.grid.initialize();
        this.player.reset();
        this.enemies = [];
        this.score = 0;
        this.lives = 3;
        this.isGameOver = false;
        this.updateUI();
        document.getElementById('game-over-screen').classList.remove('visible');
        requestAnimationFrame(this.loop);
    }

    restart() {
        this.start();
    }

    spawnEnemies(coords) {
        for (const { x, y } of coords) {
            this.enemies.push(new Enemy(this, x, y));
        }
    }

    destroyEnemiesInArea(cluster) {
        this.enemies = this.enemies.filter(e => {
            const inCluster = cluster.blocks.some(b => b.x === e.gridX && b.y === e.gridY);
            return !inCluster;
        });
    }

    update(deltaTime) {
        if (this.isGameOver) return;

        this.player.update(this.input, this.grid);

        // Update enemies
        for (const enemy of this.enemies) {
            enemy.update();
            // Collision with player
            if (enemy.gridX === this.player.gridX && enemy.gridY === this.player.gridY) {
                this.lives--;
                this.updateUI();
                this.player.reset();

                if (this.lives <= 0) {
                    this.gameOver();
                }
            }
        }

        this.input.update();
    }

    draw() {
        this.ctx.clearRect(0, 0, this.width, this.height);

        this.renderer.drawGrid(this.ctx, this.grid);
        this.renderer.drawEnemies(this.ctx, this.enemies);
        this.renderer.drawPlayer(this.ctx, this.player);
    }

    loop(timestamp) {
        const deltaTime = timestamp - this.lastTime;
        this.lastTime = timestamp;

        this.update(deltaTime);
        this.draw();

        if (!this.isGameOver) {
            requestAnimationFrame(this.loop);
        }
    }

    updateUI() {
        document.getElementById('score').textContent = this.score;
        document.getElementById('lives').textContent = this.lives;
    }

    gameOver() {
        this.isGameOver = true;
        document.getElementById('final-score').textContent = this.score;
        document.getElementById('game-over-screen').classList.add('visible');
    }
}

class InputHandler {
    constructor() {
        this.keys = {};
        this.lastKeys = {};

        window.addEventListener('keydown', e => {
            this.keys[e.key] = true;
        });

        window.addEventListener('keyup', e => {
            this.keys[e.key] = false;
        });
    }

    isDown(key) {
        return !!this.keys[key];
    }

    isPressed(key) {
        const pressed = this.keys[key] && !this.lastKeys[key];
        return pressed;
    }

    update() {
        this.lastKeys = { ...this.keys };
    }
}

class GridManager {
    constructor(cols, rows, size) {
        this.cols = cols;
        this.rows = rows;
        this.size = size;
        this.data = []; // 2D array: 0=empty, 1=block
    }

    initialize() {
        this.data = [];
        for (let y = 0; y < this.rows; y++) {
            const row = [];
            for (let x = 0; x < this.cols; x++) {
                row.push(1);
            }
            this.data.push(row);
        }
        // Clear center for player
        const cx = Math.floor(this.cols / 2);
        const cy = Math.floor(this.rows / 2);
        this.data[cy][cx] = 0;
    }

    isValid(x, y) {
        return x >= 0 && x < this.cols && y >= 0 && y < this.rows;
    }

    isSolid(x, y) {
        if (!this.isValid(x, y)) return true;
        return false;
    }

    getBlock(x, y) {
        if (!this.isValid(x, y)) return 0;
        return this.data[y][x];
    }

    destroyBlock(x, y) {
        if (this.isValid(x, y) && this.data[y][x] === 1) {
            this.data[y][x] = 0;
            return true;
        }
        return false;
    }

    checkCluster(startX, startY) {
        if (!this.isValid(startX, startY) || this.data[startY][startX] !== 1) return null;

        const visited = new Set();
        const queue = [{ x: startX, y: startY }];
        const cluster = [];

        visited.add(`${startX},${startY}`);

        while (queue.length > 0) {
            const { x, y } = queue.shift();
            cluster.push({ x, y });

            const dirs = [[0, 1], [0, -1], [1, 0], [-1, 0]];
            for (const [dx, dy] of dirs) {
                const nx = x + dx;
                const ny = y + dy;
                const key = `${nx},${ny}`;

                if (this.isValid(nx, ny) && this.data[ny][nx] === 1 && !visited.has(key)) {
                    visited.add(key);
                    queue.push({ x: nx, y: ny });
                }
            }
        }

        if (cluster.length < 2) return null;

        let minX = Infinity, maxX = -Infinity;
        let minY = Infinity, maxY = -Infinity;

        for (const b of cluster) {
            minX = Math.min(minX, b.x);
            maxX = Math.max(maxX, b.x);
            minY = Math.min(minY, b.y);
            maxY = Math.max(maxY, b.y);
        }

        const width = maxX - minX + 1;
        const height = maxY - minY + 1;
        const expectedCount = width * height;

        if (cluster.length === expectedCount) {
            return { blocks: cluster, width, height };
        }

        return null;
    }

    destroyCluster(cluster) {
        if (!cluster) return 0;

        for (const b of cluster.blocks) {
            this.data[b.y][b.x] = 0;
        }
        return cluster.blocks.length;
    }

    applyGravity() {
        // 1. Make blocks fall
        for (let x = 0; x < this.cols; x++) {
            for (let y = this.rows - 1; y >= 0; y--) {
                if (this.data[y][x] === 0) {
                    for (let k = y - 1; k >= 0; k--) {
                        if (this.data[k][x] !== 0) {
                            this.data[y][x] = this.data[k][x];
                            this.data[k][x] = 0;
                            break;
                        }
                    }
                }
            }
        }

        // 2. Fill top with new blocks or enemies
        const newEnemies = [];
        for (let x = 0; x < this.cols; x++) {
            for (let y = 0; y < this.rows; y++) {
                if (this.data[y][x] === 0) {
                    // 5% chance to spawn enemy
                    if (Math.random() < 0.05) {
                        newEnemies.push({ x, y });
                        this.data[y][x] = 1;
                    } else {
                        this.data[y][x] = 1;
                    }
                } else {
                    break;
                }
            }
        }
        return newEnemies;
    }
}

class Enemy {
    constructor(game, x, y) {
        this.game = game;
        this.gridX = x;
        this.gridY = y;
        this.moveTimer = 0;
        this.moveInterval = 500;
        this.lastMoveTime = performance.now();
    }

    update() {
        const now = performance.now();
        if (now - this.lastMoveTime > this.moveInterval) {
            const dirs = [[0, 1], [0, -1], [1, 0], [-1, 0]];
            const [dx, dy] = dirs[Math.floor(Math.random() * dirs.length)];

            const newX = this.gridX + dx;
            const newY = this.gridY + dy;

            if (this.game.grid.isValid(newX, newY)) {
                this.gridX = newX;
                this.gridY = newY;
            }
            this.lastMoveTime = now;
        }
    }
}

class Player {
    constructor(game) {
        this.game = game;
        this.gridX = Math.floor(game.cols / 2);
        this.gridY = Math.floor(game.rows / 2);
        this.moveTimer = 0;
        this.moveInterval = 120;
        this.lastMoveTime = 0;
    }

    reset() {
        this.gridX = Math.floor(this.game.cols / 2);
        this.gridY = Math.floor(this.game.rows / 2);
    }

    update(input, grid) {
        const now = performance.now();

        // Movement
        if (now - this.lastMoveTime > this.moveInterval) {
            let dx = 0;
            let dy = 0;

            if (input.isDown('ArrowUp')) dy = -1;
            else if (input.isDown('ArrowDown')) dy = 1;
            else if (input.isDown('ArrowLeft')) dx = -1;
            else if (input.isDown('ArrowRight')) dx = 1;

            if (dx !== 0 || dy !== 0) {
                const newX = this.gridX + dx;
                const newY = this.gridY + dy;

                if (grid.isValid(newX, newY)) {
                    this.gridX = newX;
                    this.gridY = newY;
                    this.lastMoveTime = now;
                }
            }
        }

        // Action: Destroy Block (Z)
        if (input.isPressed('z') || input.isPressed('Z')) {
            if (grid.destroyBlock(this.gridX, this.gridY)) {
                this.game.score += 10;
                this.game.updateUI();
            }
        }

        // Action: Place Bomb (X)
        if (input.isPressed('x') || input.isPressed('X')) {
            const cluster = grid.checkCluster(this.gridX, this.gridY);
            if (cluster) {
                const count = grid.destroyCluster(cluster);
                const points = count * count * 10;
                this.game.score += points;
                this.game.updateUI();

                this.game.destroyEnemiesInArea(cluster);
                console.log(`Exploded cluster of size ${cluster.width}x${cluster.height} (${count} blocks)`);

                const newEnemies = grid.applyGravity();
                this.game.spawnEnemies(newEnemies);
            } else {
                console.log("No rectangular cluster found here.");
            }
        }
    }
}

class Renderer {
    constructor(game) {
        this.game = game;
    }

    drawGrid(ctx, grid) {
        for (let y = 0; y < grid.rows; y++) {
            for (let x = 0; x < grid.cols; x++) {
                const block = grid.data[y][x];
                const px = x * grid.size;
                const py = y * grid.size;

                if (block === 1) {
                    ctx.fillStyle = '#2a2a40';
                    ctx.fillRect(px, py, grid.size, grid.size);

                    ctx.strokeStyle = '#3a3a55';
                    ctx.lineWidth = 2;
                    ctx.strokeRect(px + 1, py + 1, grid.size - 2, grid.size - 2);
                } else if (block === 0) {
                    ctx.fillStyle = '#0f0f1a';
                    ctx.strokeStyle = '#1a1a2e';
                    ctx.lineWidth = 1;
                    ctx.strokeRect(px, py, grid.size, grid.size);
                }
            }
        }
    }

    drawPlayer(ctx, player) {
        const size = this.game.gridSize;
        const x = player.gridX * size;
        const y = player.gridY * size;

        ctx.shadowBlur = 15;
        ctx.shadowColor = '#00f3ff';

        ctx.fillStyle = '#00f3ff';
        ctx.beginPath();
        ctx.arc(x + size / 2, y + size / 2, size / 3, 0, Math.PI * 2);
        ctx.fill();

        ctx.shadowBlur = 0;
    }

    drawEnemies(ctx, enemies) {
        const size = this.game.gridSize;
        ctx.shadowBlur = 10;
        ctx.shadowColor = '#ff0055';
        ctx.fillStyle = '#ff0055';

        for (const enemy of enemies) {
            const x = enemy.gridX * size;
            const y = enemy.gridY * size;

            ctx.beginPath();
            ctx.moveTo(x + size / 2, y + 5);
            ctx.lineTo(x + size - 5, y + size - 5);
            ctx.lineTo(x + 5, y + size - 5);
            ctx.closePath();
            ctx.fill();
        }
        ctx.shadowBlur = 0;
    }
}

window.onload = () => {
    const game = new Game();
};
