(function () {
  "use strict";

  const GRID = 20;
  const CANVAS = document.getElementById("game");
  const CTX = CANVAS.getContext("2d");
  const CELL = CANVAS.width / GRID;

  const HIGH_KEY = "snake_high_score";

  let snake;
  let dir;
  let nextDir;
  let food;
  let score;
  let highScore;
  let tickMs;
  let baseTickMs;
  let acc;
  let lastTs;
  let running;
  let paused;
  let gameOver;
  let muted;

  const pauseOverlay = document.getElementById("pauseOverlay");
  const gameOverOverlay = document.getElementById("gameOverOverlay");
  const finalScoreEl = document.getElementById("finalScore");
  const scoreHud = document.getElementById("scoreHud");
  const highHud = document.getElementById("highHud");
  const restartBtn = document.getElementById("restartBtn");

  let audioCtx;
  function ensureAudio() {
    if (!audioCtx) {
      try {
        audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      } catch (_) {
        muted = true;
      }
    }
    return audioCtx;
  }

  function beep(freq, duration, type) {
    if (muted) return;
    const ctx = ensureAudio();
    if (!ctx) return;
    if (ctx.state === "suspended") ctx.resume();
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.connect(g);
    g.connect(ctx.destination);
    o.type = type || "square";
    o.frequency.value = freq;
    g.gain.setValueAtTime(0.08, ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration);
    o.start(ctx.currentTime);
    o.stop(ctx.currentTime + duration);
  }

  function loadHigh() {
    const v = parseInt(localStorage.getItem(HIGH_KEY), 10);
    return Number.isFinite(v) ? v : 0;
  }

  function saveHigh(v) {
    localStorage.setItem(HIGH_KEY, String(v));
  }

  function opposite(a, b) {
    return (a.x + b.x === 0 && a.y + b.y === 0);
  }

  function randomFood() {
    if (snake.length >= GRID * GRID) return { x: -1, y: -1 };
    const taken = new Set(snake.map((p) => p.x + "," + p.y));
    let x, y, key;
    do {
      x = Math.floor(Math.random() * GRID);
      y = Math.floor(Math.random() * GRID);
      key = x + "," + y;
    } while (taken.has(key));
    return { x, y };
  }

  function reset() {
    const mid = Math.floor(GRID / 2);
    snake = [
      { x: mid - 1, y: mid },
      { x: mid - 2, y: mid },
      { x: mid - 3, y: mid },
    ];
    dir = { x: 1, y: 0 };
    nextDir = { ...dir };
    food = randomFood();
    score = 0;
    highScore = loadHigh();
    baseTickMs = 140;
    tickMs = baseTickMs;
    acc = 0;
    lastTs = 0;
    running = true;
    paused = false;
    gameOver = false;
    pauseOverlay.classList.remove("visible");
    gameOverOverlay.classList.remove("visible");
    updateHud();
  }

  function updateHud() {
    scoreHud.textContent = "Score: " + score;
    const displayHigh = Math.max(highScore, score);
    highHud.textContent = "High: " + displayHigh;
  }

  function drawChecker() {
    const c1 = "#2d5016";
    const c2 = "#355f1c";
    for (let y = 0; y < GRID; y++) {
      for (let x = 0; x < GRID; x++) {
        CTX.fillStyle = (x + y) % 2 === 0 ? c1 : c2;
        CTX.fillRect(x * CELL, y * CELL, CELL + 0.5, CELL + 0.5);
      }
    }
  }

  function drawSnake() {
    const pad = CELL * 0.12;
    const r = CELL * 0.35;
    snake.forEach((seg, i) => {
      const isHead = i === 0;
      CTX.fillStyle = isHead ? "#66bb6a" : "#43a047";
      CTX.beginPath();
      const x = seg.x * CELL + pad;
      const y = seg.y * CELL + pad;
      const w = CELL - pad * 2;
      const h = CELL - pad * 2;
      CTX.roundRect(x, y, w, h, r);
      CTX.fill();

      if (isHead) {
        CTX.fillStyle = "#1b5e20";
        const ex = CELL * 0.12;
        const ey = CELL * 0.15;
        const ew = CELL * 0.18;
        const eh = CELL * 0.18;
        let lx = seg.x * CELL + CELL * 0.22;
        let ly = seg.y * CELL + CELL * 0.28;
        let rx = seg.x * CELL + CELL * 0.6;
        if (dir.x === -1) {
          lx = seg.x * CELL + CELL * 0.15;
          rx = seg.x * CELL + CELL * 0.67;
        } else if (dir.x === 1) {
          lx = seg.x * CELL + CELL * 0.18;
          rx = seg.x * CELL + CELL * 0.65;
        } else if (dir.y === -1) {
          lx = seg.x * CELL + CELL * 0.25;
          rx = seg.x * CELL + CELL * 0.55;
          ly = seg.y * CELL + CELL * 0.22;
        } else if (dir.y === 1) {
          lx = seg.x * CELL + CELL * 0.25;
          rx = seg.x * CELL + CELL * 0.55;
          ly = seg.y * CELL + CELL * 0.55;
        }
        CTX.beginPath();
        CTX.ellipse(lx + ew / 2, ly + eh / 2, ew / 2, eh / 2, 0, 0, Math.PI * 2);
        CTX.ellipse(rx + ew / 2, ly + eh / 2, ew / 2, eh / 2, 0, 0, Math.PI * 2);
        CTX.fill();
      }
    });
  }

  function drawApple() {
    if (food.x < 0) return;
    const cx = food.x * CELL + CELL / 2;
    const cy = food.y * CELL + CELL / 2;
    const radius = CELL * 0.38;

    CTX.fillStyle = "#2e7d32";
    CTX.beginPath();
    CTX.ellipse(cx + CELL * 0.08, cy - CELL * 0.42, CELL * 0.12, CELL * 0.2, 0.5, 0, Math.PI * 2);
    CTX.fill();

    const g = CTX.createRadialGradient(cx - radius * 0.3, cy - radius * 0.3, 0, cx, cy, radius);
    g.addColorStop(0, "#ff8a80");
    g.addColorStop(0.55, "#e53935");
    g.addColorStop(1, "#b71c1c");
    CTX.fillStyle = g;
    CTX.beginPath();
    CTX.arc(cx, cy, radius, 0, Math.PI * 2);
    CTX.fill();

    CTX.fillStyle = "rgba(255,255,255,0.35)";
    CTX.beginPath();
    CTX.ellipse(cx - radius * 0.35, cy - radius * 0.35, CELL * 0.08, CELL * 0.12, -0.5, 0, Math.PI * 2);
    CTX.fill();
  }

  function render() {
    drawChecker();
    drawApple();
    drawSnake();
  }

  function collideWall(p) {
    return p.x < 0 || p.x >= GRID || p.y < 0 || p.y >= GRID;
  }

  function collideSelf(newHead, eating) {
    if (eating) return snake.some((s) => s.x === newHead.x && s.y === newHead.y);
    const body = snake.slice(0, -1);
    return body.some((s) => s.x === newHead.x && s.y === newHead.y);
  }

  function step() {
    dir = { ...nextDir };
    const head = snake[0];
    const newHead = { x: head.x + dir.x, y: head.y + dir.y };
    const eating = food.x >= 0 && newHead.x === food.x && newHead.y === food.y;

    if (collideWall(newHead) || collideSelf(newHead, eating)) {
      gameOver = true;
      running = false;
      beep(120, 0.25, "sawtooth");
      if (score > highScore) {
        highScore = score;
        saveHigh(highScore);
      }
      finalScoreEl.textContent = "Score: " + score;
      gameOverOverlay.classList.add("visible");
      updateHud();
      return;
    }

    snake.unshift(newHead);

    if (eating) {
      score += 10;
      beep(520, 0.06, "square");
      food = randomFood();
      if (food.x < 0) {
        score += 100;
        running = false;
        gameOver = true;
        beep(660, 0.15, "square");
        if (score > highScore) {
          highScore = score;
          saveHigh(highScore);
        }
        finalScoreEl.textContent = "You cleared the board! Score: " + score;
        gameOverOverlay.classList.add("visible");
        updateHud();
        return;
      }
      tickMs = Math.max(70, baseTickMs - Math.floor(score / 50) * 4);
    } else {
      snake.pop();
    }

    updateHud();
  }

  function loop(ts) {
    if (!lastTs) lastTs = ts;
    const dt = ts - lastTs;
    lastTs = ts;

    if (running && !paused && !gameOver) {
      acc += dt;
      while (acc >= tickMs) {
        acc -= tickMs;
        step();
        if (gameOver) break;
      }
    }

    render();
    requestAnimationFrame(loop);
  }

  const keyMap = {
    ArrowUp: { x: 0, y: -1 },
    ArrowDown: { x: 0, y: 1 },
    ArrowLeft: { x: -1, y: 0 },
    ArrowRight: { x: 1, y: 0 },
    w: { x: 0, y: -1 },
    s: { x: 0, y: 1 },
    a: { x: -1, y: 0 },
    d: { x: 1, y: 0 },
  };

  window.addEventListener("keydown", (e) => {
    if (e.key === "m" || e.key === "M") {
      muted = !muted;
      e.preventDefault();
      return;
    }
    if (e.key === " " || e.key === "p" || e.key === "P") {
      if (gameOver) return;
      paused = !paused;
      pauseOverlay.classList.toggle("visible", paused);
      e.preventDefault();
      return;
    }
    const k = keyMap[e.key];
    if (!k) return;
    if (!opposite(k, dir)) nextDir = k;
    e.preventDefault();
  });

  let touchStartX = 0;
  let touchStartY = 0;
  CANVAS.addEventListener(
    "touchstart",
    (e) => {
      if (e.touches.length !== 1) return;
      touchStartX = e.touches[0].clientX;
      touchStartY = e.touches[0].clientY;
    },
    { passive: true }
  );
  CANVAS.addEventListener(
    "touchend",
    (e) => {
      if (gameOver || paused) return;
      const t = e.changedTouches[0];
      const dx = t.clientX - touchStartX;
      const dy = t.clientY - touchStartY;
      const absX = Math.abs(dx);
      const absY = Math.abs(dy);
      if (absX < 24 && absY < 24) return;
      let k;
      if (absX > absY) k = dx > 0 ? keyMap.ArrowRight : keyMap.ArrowLeft;
      else k = dy > 0 ? keyMap.ArrowDown : keyMap.ArrowUp;
      if (k && !opposite(k, dir)) nextDir = k;
    },
    { passive: true }
  );

  restartBtn.addEventListener("click", () => {
    reset();
  });

  document.addEventListener("fullscreenchange", () => {
    /* optional: could rescale canvas on fullscreen */
  });

  document.addEventListener("keydown", (e) => {
    if (e.key === "f" || e.key === "F") {
      if (!document.fullscreenElement) document.documentElement.requestFullscreen?.();
      else document.exitFullscreen?.();
    }
  });

  reset();
  requestAnimationFrame(loop);
})();
