import { MotionTracker } from "./tracker.js";
import { PhysicsEngine } from "./physics.js";
import { LEVELS, updateLevelObstacles } from "./levels.js";
import { GameRenderer } from "./renderer.js";
import { SoundFX } from "./audio.js";

const STAGE_W = 1280;
const STAGE_H = 720;
const BEST_SCORE_KEY = "kineticDrop_bestScore";

class KineticDropGame {
  constructor() {
    this.canvas = document.getElementById("gameCanvas");
    this.video = document.getElementById("webcam");
    this.tracker = new MotionTracker();
    this.physics = new PhysicsEngine(STAGE_W, STAGE_H);
    this.renderer = new GameRenderer(this.canvas);
    this.sfx = new SoundFX();

    // UI elements
    this.el = {
      levelBadge: document.getElementById("levelBadge"),
      goalsText: document.getElementById("goalsText"),
      dropTimerText: document.getElementById("dropTimerText"),
      scoreText: document.getElementById("scoreText"),
      streakText: document.getElementById("streakText"),
      bestScoreText: document.getElementById("bestScoreText"),
      powerBadge: document.getElementById("powerBadge"),
      fpsBadge: document.getElementById("fpsBadge"),
      gestureBadge: document.getElementById("gestureBadge"),
      quickLevels: document.getElementById("quickLevels"),
      levelTitleText: document.getElementById("levelTitleText"),
      levelHintText: document.getElementById("levelHintText"),
      stageToast: document.getElementById("stageToast"),
      overlayModal: document.getElementById("overlayModal"),
      modalTitle: document.getElementById("modalTitle"),
      modalDesc: document.getElementById("modalDesc"),
      levelSelectRow: document.getElementById("levelSelectRow"),
      loadingStatus: document.getElementById("loadingStatus"),
      loadingText: document.getElementById("loadingText"),
      btnStartCamera: document.getElementById("btnStartCamera"),
      btnStartMouse: document.getElementById("btnStartMouse"),
      btnModeToggle: document.getElementById("btnModeToggle"),
      btnSettings: document.getElementById("btnSettings"),
      btnCloseSettings: document.getElementById("btnCloseSettings"),
      settingsPanel: document.getElementById("settingsPanel"),
      btnMute: document.getElementById("btnMute"),
      btnPause: document.getElementById("btnPause"),
      selCapacityMode: document.getElementById("selCapacityMode"),
      selTrackingMode: document.getElementById("selTrackingMode"),
      selResponsiveness: document.getElementById("selResponsiveness"),
      selDropDelay: document.getElementById("selDropDelay"),
      rngLineWidth: document.getElementById("rngLineWidth"),
      chkMirror: document.getElementById("chkMirror"),
      chkShowVideo: document.getElementById("chkShowVideo"),
    };

    // Game State
    this.status = "menu"; // "menu" | "playing" | "paused"
    this.levelIndex = 0;
    this.levelState = null;
    this.ball = null;
    this.goals = 0;
    this.score = 0;
    this.bestScore = parseInt(localStorage.getItem(BEST_SCORE_KEY) || "0", 10) || 0;
    this.streak = 1;
    this.dropCount = 0;
    this.activePower = null; // { kind, remaining }
    this.elapsed = 0;
    this.fpsSmoothed = 60;
    this.lastTime = performance.now();
    this.toastTimer = 0;
    this.lastTickSecond = -1;
    this.lastBounceSoundAt = 0;

    this.dropState = {
      waiting: true,
      delay: 2.5,
      countdown: 2.5,
      nextX: STAGE_W * 0.5,
      nextGolden: false,
    };

    this.tracker.bindPointerEvents(this.canvas, STAGE_W, STAGE_H);
    this._bindUI();
    this._renderLevelChips();
    this.loadLevel(0);
    requestAnimationFrame((t) => this._loop(t));
  }

  _bindUI() {
    this.el.btnStartCamera.addEventListener("click", () => this.startCameraGame());
    this.el.btnStartMouse.addEventListener("click", () => this.startMouseGame());

    this.el.btnModeToggle.addEventListener("click", async () => {
      if (this.tracker.mode === "camera") {
        this.tracker.setMode("mouse");
        this.el.btnModeToggle.textContent = "🖱️ Mouse";
        this.showToast("Switched to Mouse Practice Mode");
      } else {
        await this.startCameraGame();
      }
    });

    this.el.btnSettings.addEventListener("click", () => {
      this.el.settingsPanel.classList.toggle("hidden");
    });
    this.el.btnCloseSettings.addEventListener("click", () => {
      this.el.settingsPanel.classList.add("hidden");
    });

    this.el.btnMute.addEventListener("click", () => {
      this.sfx.muted = !this.sfx.muted;
      this.el.btnMute.textContent = this.sfx.muted ? "🔇" : "🔊";
    });

    this.el.btnPause.addEventListener("click", () => {
      if (this.status === "playing") {
        this.status = "paused";
        this.el.btnPause.textContent = "▶";
        this._openPauseModal();
      } else if (this.status === "paused") {
        this.status = "playing";
        this.el.btnPause.textContent = "⏸";
        this.el.overlayModal.classList.add("hidden");
      }
    });

    this.el.selCapacityMode.addEventListener("change", async (e) => {
      await this.tracker.setCapacityMode(e.target.value);
      this.showToast(
        e.target.value === "group"
          ? "Group Tracking (Up to 4 People)"
          : "Fast Duo Tracking (1–2 People)"
      );
    });
    this.el.selTrackingMode.addEventListener("change", (e) => {
      this.tracker.trackingMode = e.target.value;
    });
    this.el.selResponsiveness.addEventListener("change", (e) => {
      this.tracker.responsiveness = e.target.value;
    });
    this.el.selDropDelay.addEventListener("change", (e) => {
      this.dropState.delay = parseFloat(e.target.value);
      if (this.dropState.waiting) {
        this.dropState.countdown = Math.min(this.dropState.countdown, this.dropState.delay);
      }
    });
    this.el.rngLineWidth.addEventListener("input", (e) => {
      this.tracker.lineRadius = parseInt(e.target.value, 10);
    });
    this.el.chkMirror.addEventListener("change", (e) => {
      this.tracker.mirror = e.target.checked;
    });
    this.el.chkShowVideo.addEventListener("change", (e) => {
      this.renderer.showVideo = e.target.checked;
    });
  }

  _syncSuperBounce() {
    this.tracker.superBounce = this.activePower?.kind === "SUPER_BOUNCE";
  }

  _renderLevelChips() {
    this.el.levelSelectRow.innerHTML = "";
    this.el.quickLevels.innerHTML = "";
    LEVELS.forEach((lvl, idx) => {
      const btn = document.createElement("button");
      btn.className = `lvl-chip ${idx === this.levelIndex ? "active" : ""}`;
      btn.textContent = `${lvl.id}. ${lvl.name}`;
      btn.addEventListener("click", () => {
        this.loadLevel(idx);
        this._renderLevelChips();
      });
      this.el.levelSelectRow.appendChild(btn);

      const qBtn = document.createElement("button");
      qBtn.className = `q-lvl-btn ${idx === this.levelIndex ? "active" : ""}`;
      qBtn.textContent = `L${lvl.id}`;
      qBtn.title = lvl.name;
      qBtn.addEventListener("click", () => {
        this.loadLevel(idx);
        this._renderLevelChips();
        this.showToast(`Level ${lvl.id}: ${lvl.name}`, 1.4);
      });
      this.el.quickLevels.appendChild(qBtn);
    });
  }

  loadLevel(index) {
    this.levelIndex = Math.max(0, Math.min(LEVELS.length - 1, index));
    const lvl = LEVELS[this.levelIndex];
    this.levelState = lvl.build();
    this.goals = 0;
    this.ball = null;
    this._scheduleNextDrop();

    this.el.levelBadge.textContent = `LVL ${lvl.id}`;
    this.el.levelTitleText.textContent = `Level ${lvl.id}: ${lvl.name}`;
    this.el.levelHintText.textContent = lvl.hint;
    if (this.el.quickLevels) {
      Array.from(this.el.quickLevels.children).forEach((btn, i) => {
        btn.classList.toggle("active", i === this.levelIndex);
      });
    }
    this._updateHUD();
  }

  _scheduleNextDrop() {
    const lvl = LEVELS[this.levelIndex];
    const jitter = (Math.random() * 2 - 1) * lvl.dropOffsetRange;
    this.dropCount += 1;
    this.dropState.waiting = true;
    this.dropState.countdown = this.dropState.delay;
    this.dropState.nextX = STAGE_W * 0.5 + jitter;
    this.dropState.nextGolden = this.dropCount % 3 === 0 || this.streak >= 3;
    this.lastTickSecond = -1;
  }

  _spawnBall() {
    const x = this.dropState.nextX;
    const y = this.levelState.spawner.y + 18;
    const vx = (Math.random() - 0.5) * 35;
    this.ball = this.physics.createBall(x, y, vx, 30, this.dropState.nextGolden);
    this.dropState.waiting = false;
    this.sfx.playDrop();
    this.renderer.spawnParticles(
      x,
      y,
      this.dropState.nextGolden ? "#ffe066" : "#38f2ff",
      14,
      190
    );
  }

  async startCameraGame() {
    if (this.tracker.ready && this.tracker.stream) {
      this.tracker.setMode("camera");
      this.el.btnModeToggle.textContent = "📷 Camera";
      this.el.overlayModal.classList.add("hidden");
      this.status = "playing";
      this.el.btnPause.textContent = "⏸";
      this.showToast("Camera Tracking Resumed!");
      return;
    }

    this.el.loadingStatus.classList.remove("hidden");
    this.el.btnStartCamera.disabled = true;
    try {
      await this.tracker.initCamera(this.video, (msg) => {
        this.el.loadingText.textContent = msg;
      });
      this.el.btnModeToggle.textContent = "📷 Camera";
      this.el.overlayModal.classList.add("hidden");
      this.status = "playing";
      this.el.btnPause.textContent = "⏸";
      this._scheduleNextDrop();
      this.showToast(`Level ${LEVELS[this.levelIndex].id} — Show Arms, Hands & Fingers!`);
    } catch (err) {
      this.el.loadingText.textContent = `Camera error: ${err.message}. You can play with Mouse Practice!`;
      setTimeout(() => this.el.loadingStatus.classList.add("hidden"), 3500);
    } finally {
      this.el.btnStartCamera.disabled = false;
      if (this.status === "playing") {
        this.el.loadingStatus.classList.add("hidden");
      }
    }
  }

  startMouseGame() {
    this.tracker.setMode("mouse");
    this.el.btnModeToggle.textContent = "🖱️ Mouse";
    this.el.overlayModal.classList.add("hidden");
    this.status = "playing";
    this.el.btnPause.textContent = "⏸";
    this._scheduleNextDrop();
    this.showToast("Mouse Practice: Move pointer to steer ball!");
  }

  _openPauseModal() {
    this.el.modalTitle.textContent = "Game Paused";
    this.el.modalDesc.textContent = "Choose a level or resume playing.";
    this.el.btnStartCamera.textContent =
      this.tracker.mode === "camera" && this.tracker.ready ? "Resume Camera" : "Start with Camera";
    this.el.btnStartMouse.textContent = "Play with Mouse";
    this._renderLevelChips();
    this.el.overlayModal.classList.remove("hidden");
  }

  showToast(text, duration = 2.0) {
    this.el.stageToast.textContent = text;
    this.el.stageToast.classList.remove("hidden");
    this.toastTimer = duration;
  }

  _addScore(points) {
    this.score += points;
    if (this.score > this.bestScore) {
      this.bestScore = this.score;
      localStorage.setItem(BEST_SCORE_KEY, String(this.bestScore));
    }
  }

  _activatePower(kind, x, y) {
    this.activePower = { kind, remaining: 9.0 };
    this._syncSuperBounce();
    const labelMap = {
      SUPER_BOUNCE: { text: "SUPER BOUNCE!", color: "#38f2ff" },
      MEGA_VORTEX: { text: "MEGA HOLE!", color: "#3df59e" },
      SLOW_TIME: { text: "SLOW MOTION!", color: "#c77dff" },
    };
    const info = labelMap[kind] || { text: "POWER UP!", color: "#ffd166" };
    this.renderer.spawnPopup(x, y - 12, info.text, info.color);
    this.renderer.spawnRing(x, y, info.color, 85);
    this.renderer.spawnParticles(x, y, info.color, 20, 260);
    this.showToast(`${info.text} (9s)`, 1.6);
  }

  _updateHUD() {
    const lvl = LEVELS[this.levelIndex];
    const reqLabel = Number.isFinite(lvl.goalsRequired) ? lvl.goalsRequired : "∞";
    this.el.goalsText.textContent = `${this.goals} / ${reqLabel}`;
    this.el.dropTimerText.textContent = this.dropState.waiting
      ? `${Math.max(0, this.dropState.countdown).toFixed(1)}s`
      : "LIVE";
    this.el.scoreText.textContent = String(this.score);
    this.el.streakText.textContent = `x${this.streak}`;
    this.el.bestScoreText.textContent = String(this.bestScore);
    this.el.gestureBadge.textContent = this.tracker.primaryGestureLabel;
    this.el.fpsBadge.textContent =
      this.tracker.mode === "camera" && this.tracker.lastInferenceMs > 0
        ? `${Math.round(this.fpsSmoothed)} FPS • ${this.tracker.lastInferenceMs}ms`
        : `${Math.round(this.fpsSmoothed)} FPS`;

    if (this.activePower) {
      const names = {
        SUPER_BOUNCE: "⚡ SUPER BOUNCE",
        MEGA_VORTEX: "🌀 MEGA HOLE",
        SLOW_TIME: "⏱ SLOW MO",
      };
      this.el.powerBadge.textContent = `${names[this.activePower.kind]} ${Math.ceil(
        this.activePower.remaining
      )}s`;
      this.el.powerBadge.classList.remove("hidden");
    } else {
      this.el.powerBadge.classList.add("hidden");
    }
  }

  _loop(now) {
    const rawDt = Math.max(0.001, (now - this.lastTime) / 1000);
    const dt = Math.min(0.033, rawDt);
    this.lastTime = now;
    this.fpsSmoothed = this.fpsSmoothed * 0.9 + Math.min(120, 1 / rawDt) * 0.1;

    if (this.toastTimer > 0) {
      this.toastTimer -= dt;
      if (this.toastTimer <= 0) {
        this.el.stageToast.classList.add("hidden");
      }
    }

    if (this.status === "playing") {
      this.elapsed += dt;

      if (this.activePower) {
        this.activePower.remaining -= dt;
        if (this.activePower.remaining <= 0) {
          this.activePower = null;
          this._syncSuperBounce();
        }
      }

      const timeScale = this.activePower?.kind === "SLOW_TIME" ? 0.42 : 1.0;

      // 1. Update 1-or-2 pinch-controlled lines
      this.tracker.update(dt, STAGE_W, STAGE_H);

      // 2. Update obstacles & floating stars/power-ups
      updateLevelObstacles(this.levelState, this.elapsed, dt, this.ball, timeScale);

      // 3. Handle drop countdown timer
      if (this.dropState.waiting) {
        this.dropState.countdown -= dt;
        const sec = Math.ceil(this.dropState.countdown);
        if (sec > 0 && sec <= 3 && sec !== this.lastTickSecond) {
          this.lastTickSecond = sec;
          this.sfx.playTick(sec === 1);
        }
        if (this.dropState.countdown <= 0) {
          this._spawnBall();
        }
      } else if (this.ball && this.ball.alive) {
        // 4. Step physics
        const events = this.physics.step(
          this.ball,
          dt,
          this.tracker.segments,
          this.tracker.gestures,
          this.levelState,
          { megaVortex: this.activePower?.kind === "MEGA_VORTEX" }
        );

        // Bounce FX
        if (events.playerHits.length > 0 && now - this.lastBounceSoundAt > 55) {
          const hit = events.playerHits[0];
          this.sfx.playHandBounce(hit.impact);
          this.renderer.spawnParticles(hit.x, hit.y, "#38f2ff", 10, 220);
          if (hit.impact > 360) {
            this.renderer.spawnRing(hit.x, hit.y, "#38f2ff", 48);
          }
          this.lastBounceSoundAt = now;
        }
        if (events.obstacleHits.length > 0 && now - this.lastBounceSoundAt > 55) {
          const hit = events.obstacleHits[0];
          this.sfx.playObstacleHit(hit.impact);
          this.renderer.spawnParticles(hit.x, hit.y, "#ffb703", 8, 180);
          this.renderer.triggerShake(4);
          this.lastBounceSoundAt = now;
        }

        // Collectible stars & power-ups
        for (const item of events.collectedPickups) {
          if (item.type === "star") {
            this.sfx.playPickup(false);
            this._addScore(50);
            this.renderer.spawnPopup(item.x, item.y - 10, "+50 ★", "#ffd166");
            this.renderer.spawnParticles(item.x, item.y, "#ffd166", 14, 210);
            this.renderer.spawnRing(item.x, item.y, "#ffd166", 55);
          } else {
            this.sfx.playPickup(true);
            this._addScore(75);
            this._activatePower(item.powerKind, item.x, item.y);
          }
        }

        // Goal / Hazard / Fall Out handling
        if (events.scored) {
          this._handleGoal();
        } else if (events.hazardHit) {
          this.sfx.playHazard();
          this.renderer.triggerShake(10);
          this.renderer.spawnRing(this.ball.x, this.ball.y, "#ff495c", 90);
          this.renderer.spawnParticles(this.ball.x, this.ball.y, "#ff495c", 28, 360);
          this.renderer.spawnPopup(this.ball.x, this.ball.y, "ZAP!", "#ff495c");
          this.streak = 1;
          this.showToast("Hazard Hit! Next Ball Dropping…", 1.4);
          this._scheduleNextDrop();
        } else if (events.fellOut) {
          this.streak = 1;
          this.showToast("Missed! Catch the next drop!", 1.2);
          this._scheduleNextDrop();
        }
      }

      this._updateHUD();
    }

    this.renderer.updateParticles(dt);
    this.renderer.render({
      tracker: this.tracker,
      ball: this.ball,
      levelState: this.levelState,
      dropState: this.dropState,
      elapsed: this.elapsed,
      activePower: this.activePower,
      goals: this.goals,
      goalsRequired: LEVELS[this.levelIndex].goalsRequired,
    });

    requestAnimationFrame((t) => this._loop(t));
  }

  _handleGoal() {
    this.sfx.playGoal();
    this.renderer.triggerShake(7);
    const hx = this.levelState.hole.x;
    const hy = this.levelState.hole.y;
    this.renderer.spawnRing(hx, hy, "#3df59e", 130);
    this.renderer.spawnParticles(hx, hy, "#3df59e", 38, 420);
    this.renderer.spawnParticles(hx, hy, "#ffd166", 24, 300);

    const mult = this.ball?.golden ? 2 : 1;
    const pts = 100 * this.streak * mult;
    this._addScore(pts);
    this.goals += 1;
    this.streak += 1;

    this.renderer.spawnPopup(
      hx,
      hy - 30,
      `${mult === 2 ? "2X GOLDEN GOAL " : "GOAL "}+${pts}!`,
      mult === 2 ? "#ffe066" : "#3df59e"
    );

    const lvl = LEVELS[this.levelIndex];
    if (this.goals >= lvl.goalsRequired) {
      if (this.levelIndex < LEVELS.length - 1) {
        this.showToast(`Level ${lvl.id} Complete!`, 2.0);
        this.loadLevel(this.levelIndex + 1);
      } else {
        this.showToast("All Levels Mastered!", 2.5);
        this._scheduleNextDrop();
      }
    } else {
      this.showToast(`GOAL! +${pts} pts`, 1.4);
      this._scheduleNextDrop();
    }
  }
}

window.addEventListener("DOMContentLoaded", () => {
  new KineticDropGame();
});
