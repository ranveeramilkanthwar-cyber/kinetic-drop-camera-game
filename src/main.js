import { MotionTracker } from "./tracker.js";
import { PhysicsEngine } from "./physics.js";
import { LEVELS, updateLevelObstacles } from "./levels.js";
import { GameRenderer } from "./renderer.js";
import { SoundFX } from "./audio.js";

const STAGE_W = 1280;
const STAGE_H = 720;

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
      gestureBadge: document.getElementById("gestureBadge"),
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
      selResponsiveness: document.getElementById("selResponsiveness"),
      selAngleMode: document.getElementById("selAngleMode"),
      rngLineLength: document.getElementById("rngLineLength"),
      selDropDelay: document.getElementById("selDropDelay"),
      rngLineWidth: document.getElementById("rngLineWidth"),
      chkMirror: document.getElementById("chkMirror"),
      chkShowVideo: document.getElementById("chkShowVideo"),
    };

    // Game State
    this.status = "menu"; // "menu" | "playing" | "paused" | "level_complete"
    this.levelIndex = 0;
    this.levelState = null;
    this.ball = null;
    this.goals = 0;
    this.score = 0;
    this.streak = 1;
    this.elapsed = 0;
    this.lastTime = performance.now();
    this.toastTimer = 0;
    this.lastTickSecond = -1;
    this.lastBounceSoundAt = 0;

    this.dropState = {
      waiting: true,
      delay: 2.5,
      countdown: 2.5,
      nextX: STAGE_W * 0.5,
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

    this.el.selResponsiveness.addEventListener("change", (e) => {
      this.tracker.responsiveness = e.target.value;
    });
    this.el.selAngleMode.addEventListener("change", (e) => {
      this.tracker.angleMode = e.target.value;
    });
    this.el.rngLineLength.addEventListener("input", (e) => {
      this.tracker.lineLength = parseInt(e.target.value, 10);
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

  _renderLevelChips() {
    this.el.levelSelectRow.innerHTML = "";
    LEVELS.forEach((lvl, idx) => {
      const btn = document.createElement("button");
      btn.className = `lvl-chip ${idx === this.levelIndex ? "active" : ""}`;
      btn.textContent = `${lvl.id}. ${lvl.name}`;
      btn.addEventListener("click", () => {
        this.loadLevel(idx);
        this._renderLevelChips();
      });
      this.el.levelSelectRow.appendChild(btn);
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
    this._updateHUD();
  }

  _scheduleNextDrop() {
    const lvl = LEVELS[this.levelIndex];
    const jitter = (Math.random() * 2 - 1) * lvl.dropOffsetRange;
    this.dropState.waiting = true;
    this.dropState.countdown = this.dropState.delay;
    this.dropState.nextX = STAGE_W * 0.5 + jitter;
    this.lastTickSecond = -1;
  }

  _spawnBall() {
    const x = this.dropState.nextX;
    const y = this.levelState.spawner.y + 18;
    const vx = (Math.random() - 0.5) * 45;
    this.ball = this.physics.createBall(x, y, vx, 30);
    this.dropState.waiting = false;
    this.sfx.playDrop();
    this.renderer.spawnParticles(x, y, "#ffd166", 12, 180);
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
      this.showToast(`Level ${LEVELS[this.levelIndex].id} — Show 1 or 2 Hands & Pinch to Move!`);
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

  _updateHUD() {
    const lvl = LEVELS[this.levelIndex];
    const reqLabel = Number.isFinite(lvl.goalsRequired) ? lvl.goalsRequired : "∞";
    this.el.goalsText.textContent = `${this.goals} / ${reqLabel}`;
    this.el.dropTimerText.textContent = this.dropState.waiting
      ? `${Math.max(0, this.dropState.countdown).toFixed(1)}s`
      : "LIVE";
    this.el.scoreText.textContent = String(this.score);
    this.el.streakText.textContent = `x${this.streak}`;
    this.el.gestureBadge.textContent = this.tracker.primaryGestureLabel;
  }

  _loop(now) {
    const dt = Math.min(0.033, Math.max(0.001, (now - this.lastTime) / 1000));
    this.lastTime = now;

    if (this.toastTimer > 0) {
      this.toastTimer -= dt;
      if (this.toastTimer <= 0) {
        this.el.stageToast.classList.add("hidden");
      }
    }

    if (this.status === "playing") {
      this.elapsed += dt;

      // 1. Update camera hand/arm lines or mouse paddle
      this.tracker.update(dt, STAGE_W, STAGE_H);

      // 2. Update moving/orbiting/avoiding obstacles
      updateLevelObstacles(this.levelState, this.elapsed, dt, this.ball);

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
          this.levelState
        );

        // Bounce FX
        if (events.playerHits.length > 0 && now - this.lastBounceSoundAt > 55) {
          const hit = events.playerHits[0];
          this.sfx.playHandBounce(hit.impact);
          this.renderer.spawnParticles(hit.x, hit.y, "#38f2ff", 8, 210);
          this.lastBounceSoundAt = now;
        }
        if (events.obstacleHits.length > 0 && now - this.lastBounceSoundAt > 55) {
          const hit = events.obstacleHits[0];
          this.sfx.playObstacleHit(hit.impact);
          this.renderer.spawnParticles(hit.x, hit.y, "#ffb703", 6, 170);
          this.lastBounceSoundAt = now;
        }

        // Goal / Hazard / Fall Out handling
        if (events.scored) {
          this._handleGoal();
        } else if (events.hazardHit) {
          this.sfx.playHazard();
          this.renderer.spawnParticles(this.ball.x, this.ball.y, "#ff495c", 24, 340);
          this.streak = 1;
          this.showToast("Hazard Hit! Next Ball Dropping…", 1.5);
          this._scheduleNextDrop();
        } else if (events.fellOut) {
          this.streak = 1;
          this.showToast("Missed! Catch the next drop!", 1.3);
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
    });

    requestAnimationFrame((t) => this._loop(t));
  }

  _handleGoal() {
    this.sfx.playGoal();
    this.renderer.spawnParticles(
      this.levelState.hole.x,
      this.levelState.hole.y,
      "#3df59e",
      36,
      400
    );
    this.renderer.spawnParticles(
      this.levelState.hole.x,
      this.levelState.hole.y,
      "#38f2ff",
      22,
      280
    );

    this.goals += 1;
    this.score += 100 * this.streak;
    this.streak += 1;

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
      this.showToast(`GOAL! +${100 * (this.streak - 1)} pts`, 1.4);
      this._scheduleNextDrop();
    }
  }
}

window.addEventListener("DOMContentLoaded", () => {
  new KineticDropGame();
});
