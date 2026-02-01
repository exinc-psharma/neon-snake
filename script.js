const canvas = document.getElementById('game-board');
const ctx = canvas.getContext('2d');
const scoreElement = document.getElementById('score');
const highScoreElement = document.getElementById('high-score');
const gameOverScreen = document.getElementById('game-over-screen');
const startScreen = document.getElementById('start-screen');
const pauseScreen = document.getElementById('pause-screen');
const restartBtn = document.getElementById('restart-btn');
const startBtn = document.getElementById('start-btn');
const soundBtn = document.getElementById('sound-btn');
const finalScoreElement = document.getElementById('final-score');

// Game Constants
const GRID_SIZE = 20;
const TILE_COUNT = canvas.width / GRID_SIZE;
const BASE_SPEED = 100;

// Game State
let snake = [];
let food = { x: 0, y: 0 };
let dx = 0;
let dy = 0;
let score = 0;
let highScore = localStorage.getItem('snakeHighScore') || 0;
let gameLoop;
let changing_direction = false;
let isGameRunning = false;
let isPaused = false;
let currentSpeed = BASE_SPEED;
let particles = [];
let soundEnabled = true;

// Audio Context
const AudioContext = window.AudioContext || window.webkitAudioContext;
let audioCtx = new AudioContext();

// Sound Generator
const playSound = (type) => {
    if (!soundEnabled) return;
    if (audioCtx.state === 'suspended') audioCtx.resume();

    const osc = audioCtx.createOscillator();
    const gainNode = audioCtx.createGain();

    osc.connect(gainNode);
    gainNode.connect(audioCtx.destination);

    if (type === 'eat') {
        osc.type = 'sine';
        osc.frequency.setValueAtTime(600, audioCtx.currentTime);
        osc.frequency.exponentialRampToValueAtTime(1200, audioCtx.currentTime + 0.1);
        gainNode.gain.setValueAtTime(0.3, audioCtx.currentTime);
        gainNode.gain.exponentialRampToValueAtTime(0.01, audioCtx.currentTime + 0.1);
        osc.start();
        osc.stop(audioCtx.currentTime + 0.1);
    } else if (type === 'crash') {
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(100, audioCtx.currentTime);
        osc.frequency.exponentialRampToValueAtTime(20, audioCtx.currentTime + 0.3);
        gainNode.gain.setValueAtTime(0.3, audioCtx.currentTime);
        gainNode.gain.exponentialRampToValueAtTime(0.01, audioCtx.currentTime + 0.3);
        osc.start();
        osc.stop(audioCtx.currentTime + 0.3);
    } else if (type === 'move') {
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(200, audioCtx.currentTime);
        gainNode.gain.setValueAtTime(0.05, audioCtx.currentTime);
        gainNode.gain.exponentialRampToValueAtTime(0.01, audioCtx.currentTime + 0.05);
        osc.start();
        osc.stop(audioCtx.currentTime + 0.05);
    }
};

// Particle Class
class Particle {
    constructor(x, y, color) {
        this.x = x;
        this.y = y;
        this.color = color;
        this.size = Math.random() * 3 + 1;
        this.speedX = Math.random() * 2 - 1;
        this.speedY = Math.random() * 2 - 1;
        this.life = 1.0;
    }

    update() {
        this.x += this.speedX;
        this.y += this.speedY;
        this.life -= 0.05;
    }

    draw() {
        ctx.fillStyle = this.color;
        ctx.globalAlpha = Math.max(0, this.life);
        ctx.beginPath();
        ctx.arc(this.x, this.y, this.size, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1.0;
    }
}

// Initialize High Score
highScoreElement.textContent = highScore;

// Event Listeners
document.addEventListener('keydown', handleKeydown);
restartBtn.addEventListener('click', startGame);
startBtn.addEventListener('click', startGame);
soundBtn.addEventListener('click', toggleSound);

// Touch Controls
let touchStartX = 0;
let touchStartY = 0;

document.addEventListener('touchstart', e => {
    touchStartX = e.changedTouches[0].screenX;
    touchStartY = e.changedTouches[0].screenY;
}, { passive: false });

document.addEventListener('touchmove', e => { e.preventDefault(); }, { passive: false }); // Prevent block pinch zoom

document.addEventListener('touchend', e => {
    if (!isGameRunning || isPaused) return;

    const touchEndX = e.changedTouches[0].screenX;
    const touchEndY = e.changedTouches[0].screenY;

    const xDiff = touchEndX - touchStartX;
    const yDiff = touchEndY - touchStartY;

    if (Math.abs(xDiff) > Math.abs(yDiff)) { // Horizontal swipe
        if (xDiff > 0 && dx !== -1) { dx = 1; dy = 0; changing_direction = true; } // Right
        else if (xDiff < 0 && dx !== 1) { dx = -1; dy = 0; changing_direction = true; } // Left
    } else { // Vertical swipe
        if (yDiff > 0 && dy !== -1) { dx = 0; dy = 1; changing_direction = true; } // Down
        else if (yDiff < 0 && dy !== 1) { dx = 0; dy = -1; changing_direction = true; } // Up
    }
});

function toggleSound() {
    soundEnabled = !soundEnabled;
    soundBtn.textContent = `SOUND: ${soundEnabled ? 'ON' : 'OFF'}`;
    // Initialize audio context on user gesture if suspended
    if (audioCtx.state === 'suspended') audioCtx.resume();
}

function startGame() {
    if (gameLoop) clearInterval(gameLoop);

    isGameRunning = true;
    isPaused = false;
    changing_direction = false;
    score = 0;
    currentSpeed = BASE_SPEED;
    particles = [];

    snake = [
        { x: 10, y: 10 },
        { x: 9, y: 10 },
        { x: 8, y: 10 }
    ];
    dx = 1;
    dy = 0;

    scoreElement.textContent = score;
    gameOverScreen.classList.add('hidden');
    startScreen.classList.add('hidden');
    pauseScreen.classList.add('hidden');

    createFood();
    gameLoop = setInterval(main, currentSpeed);
}

function main() {
    if (isPaused) return;

    if (didGameEnd()) {
        playSound('crash');
        endGame();
        return;
    }

    changing_direction = false;
    clearCanvas();
    drawGrid(); // New Visual

    // Update and draw particles
    particles.forEach((p, index) => {
        p.update();
        p.draw();
        if (p.life <= 0) particles.splice(index, 1);
    });

    drawFood();
    advanceSnake();
    drawSnake();
}

function clearCanvas() {
    ctx.fillStyle = '#16213e';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
}

function drawGrid() {
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.03)';
    ctx.lineWidth = 1;

    for (let x = 0; x <= canvas.width; x += GRID_SIZE) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, canvas.height);
        ctx.stroke();
    }
    for (let y = 0; y <= canvas.height; y += GRID_SIZE) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(canvas.width, y);
        ctx.stroke();
    }
}

function drawSnake() {
    snake.forEach((part, index) => {
        ctx.fillStyle = index === 0 ? '#00ff88' : '#00cc6a';
        ctx.shadowBlur = 10;
        ctx.shadowColor = '#00ff88';
        ctx.fillRect(part.x * GRID_SIZE, part.y * GRID_SIZE, GRID_SIZE - 2, GRID_SIZE - 2);
        ctx.shadowBlur = 0;
    });
}

function advanceSnake() {
    const head = { x: snake[0].x + dx, y: snake[0].y + dy };
    snake.unshift(head);

    const didEatFood = snake[0].x === food.x && snake[0].y === food.y;
    if (didEatFood) {
        score += 10;
        scoreElement.textContent = score;

        playSound('eat');
        spawnParticles(food.x * GRID_SIZE + GRID_SIZE / 2, food.y * GRID_SIZE + GRID_SIZE / 2, '#ff0055');

        // Difficulty Scaling: Speed up every 50 points, capped at 40ms
        if (score % 50 === 0 && currentSpeed > 40) {
            currentSpeed -= 5;
            clearInterval(gameLoop);
            gameLoop = setInterval(main, currentSpeed);
        }

        createFood();
    } else {
        snake.pop();
    }
}

function spawnParticles(x, y, color) {
    for (let i = 0; i < 10; i++) {
        particles.push(new Particle(x, y, color));
    }
}

function handleKeydown(event) {
    const keyPressed = event.keyCode;
    const SPACE_KEY = 32;

    // Pause Toggle
    if (keyPressed === SPACE_KEY && isGameRunning) {
        isPaused = !isPaused;
        if (isPaused) {
            pauseScreen.classList.remove('hidden');
        } else {
            pauseScreen.classList.add('hidden');
        }
        return;
    }

    if (changing_direction || isPaused || !isGameRunning) return;

    const LEFT_KEY = 37;
    const RIGHT_KEY = 39;
    const UP_KEY = 38;
    const DOWN_KEY = 40;

    const goingUp = dy === -1;
    const goingDown = dy === 1;
    const goingRight = dx === 1;
    const goingLeft = dx === -1;

    let moved = false;
    if (keyPressed === LEFT_KEY && !goingRight) { dx = -1; dy = 0; moved = true; }
    if (keyPressed === UP_KEY && !goingDown) { dx = 0; dy = -1; moved = true; }
    if (keyPressed === RIGHT_KEY && !goingLeft) { dx = 1; dy = 0; moved = true; }
    if (keyPressed === DOWN_KEY && !goingUp) { dx = 0; dy = 1; moved = true; }

    if (moved) {
        changing_direction = true;
        playSound('move');
    }
}

function createFood() {
    food.x = Math.floor(Math.random() * TILE_COUNT);
    food.y = Math.floor(Math.random() * TILE_COUNT);
    snake.forEach(part => {
        if (part.x === food.x && part.y === food.y) createFood();
    });
}

function drawFood() {
    ctx.fillStyle = '#ff0055';
    ctx.shadowBlur = 15;
    ctx.shadowColor = '#ff0055';
    ctx.beginPath();
    ctx.arc((food.x * GRID_SIZE) + (GRID_SIZE / 2), (food.y * GRID_SIZE) + (GRID_SIZE / 2), GRID_SIZE / 2 - 2, 0, 2 * Math.PI);
    ctx.fill();
    ctx.shadowBlur = 0;
}

function didGameEnd() {
    for (let i = 4; i < snake.length; i++) {
        if (snake[i].x === snake[0].x && snake[i].y === snake[0].y) return true;
    }
    const hitLeftWall = snake[0].x < 0;
    const hitRightWall = snake[0].x > TILE_COUNT - 1;
    const hitTopWall = snake[0].y < 0;
    const hitBottomWall = snake[0].y > TILE_COUNT - 1;
    return hitLeftWall || hitRightWall || hitTopWall || hitBottomWall;
}

function endGame() {
    isGameRunning = false;
    clearInterval(gameLoop);
    finalScoreElement.textContent = score;
    gameOverScreen.classList.remove('hidden');

    if (score > highScore) {
        highScore = score;
        highScoreElement.textContent = highScore;
        localStorage.setItem('snakeHighScore', highScore);
    }
}
