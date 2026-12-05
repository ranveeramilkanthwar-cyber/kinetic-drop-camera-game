// High-clarity neon arcade canvas renderer:
// draws mirrored webcam feed, top drop tube countdown, center vortex hole,
// obstacles, glowing kinetic hand/arm lines, ball, and particle bursts.

export class GameRenderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
    this.particles = [];
    this.showVideo = true;
  }

  spawnParticles(x, y, color, count = 14, speed = 260) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const s = speed * (0.35 + Math.random() * 0.85);
      this.particles.push({
        x,
        y,
        vx: Math.cos(a) * s,
        vy: Math.sin(a) * s,
        life: 1,
        decay: 1.5 + Math.random() * 1.4,
        r: 2.5 + Math.random() * 3.5,
        color,
      });
    }
  }

  updateParticles(dt) {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 0.96;
      p.vy *= 0.96;
      p.life -= p.decay * dt;
      if (p.life <= 0) this.particles.splice(i, 1);
    }
  }

  render(state) {
    const ctx = this.ctx;
    const W = this.canvas.width;
    const H = this.canvas.height;
    const { tracker, ball, levelState, dropState, elapsed } = state;

    ctx.clearRect(0, 0, W, H);

    // 1. Background / Mirrored Camera Feed
    this._drawBackground(ctx, W, H, tracker);

    // 2. Subtle tactical grid & arena border
    this._drawArenaFrame(ctx, W, H);

    // 3. Center Target Vortex Hole
    if (levelState) {
      this._drawCenterHole(ctx, levelState.hole, elapsed);
    }

    // 4. Top Ball Spawner & Drop Countdown
    if (levelState) {
      this._drawSpawner(ctx, levelState.spawner, dropState, elapsed);
    }

    // 5. Obstacles (blocking bars, interceptors, spinners, bumpers, arcs)
    if (levelState) {
      this._drawObstacles(ctx, levelState.obstacles, elapsed);
    }

    // 6. Player's Hands & Arms as Glowing Kinetic Lines
    this._drawPlayerLines(ctx, tracker);

    // 7. Ball & Motion Trail
    if (ball && ball.alive) {
      this._drawBall(ctx, ball);
    }

    // 8. Impact & Goal Particles
    this._drawParticles(ctx);
  }

  _drawBackground(ctx, W, H, tracker) {
    ctx.fillStyle = "#060b16";
    ctx.fillRect(0, 0, W, H);

    if (
      this.showVideo &&
      tracker.mode === "camera" &&
      tracker.video &&
      tracker.video.readyState >= 2
    ) {
      const rect = tracker.getVideoDrawRect(W, H);
      ctx.save();
      if (tracker.mirror) {
        ctx.translate(W, 0);
        ctx.scale(-1, 1);
      }
      ctx.drawImage(tracker.video, rect.x, rect.y, rect.w, rect.h);
      ctx.restore();

      // Dark translucent veil so neon lines, obstacles, and ball pop cleanly
      ctx.fillStyle = "rgba(6, 12, 24, 0.44)";
      ctx.fillRect(0, 0, W, H);
    } else {
      // Grid backdrop for mouse mode or video-off mode
      const grad = ctx.createRadialGradient(W * 0.5, H * 0.5, 40, W * 0.5, H * 0.5, W * 0.65);
      grad.addColorStop(0, "#101e3b");
      grad.addColorStop(1, "#050912");
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, W, H);

      ctx.strokeStyle = "rgba(56, 242, 255, 0.06)";
      ctx.lineWidth = 1;
      for (let x = 0; x <= W; x += 64) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, H);
        ctx.stroke();
      }
      for (let y = 0; y <= H; y += 64) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(W, y);
        ctx.stroke();
      }
    }
  }

  _drawArenaFrame(ctx, W, H) {
    ctx.save();
    ctx.strokeStyle = "rgba(56, 242, 255, 0.25)";
    ctx.lineWidth = 3;
    ctx.strokeRect(10, 10, W - 20, H - 20);
    ctx.restore();
  }

  _drawCenterHole(ctx, hole, elapsed) {
    const { x, y, r } = hole;
    ctx.save();

    // Outer magnetic pull aura
    const aura = ctx.createRadialGradient(x, y, r * 0.3, x, y, r * 1.75);
    aura.addColorStop(0, "rgba(0, 0, 0, 0.95)");
    aura.addColorStop(0.45, "rgba(18, 220, 255, 0.22)");
    aura.addColorStop(0.75, "rgba(61, 245, 158, 0.14)");
    aura.addColorStop(1, "rgba(0, 0, 0, 0)");
    ctx.fillStyle = aura;
    ctx.beginPath();
    ctx.arc(x, y, r * 1.75, 0, Math.PI * 2);
    ctx.fill();

    // Dark core hole
    ctx.fillStyle = "#02050c";
    ctx.beginPath();
    ctx.arc(x, y, r * 0.85, 0, Math.PI * 2);
    ctx.fill();

    // Rotating dashed target rings
    ctx.lineWidth = 3;
    ctx.strokeStyle = "#3df59e";
    ctx.shadowColor = "#3df59e";
    ctx.shadowBlur = 16;
    ctx.setLineDash([14, 10]);
    ctx.lineDashOffset = -elapsed * 45;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.stroke();

    ctx.lineWidth = 2;
    ctx.strokeStyle = "#38f2ff";
    ctx.setLineDash([8, 8]);
    ctx.lineDashOffset = elapsed * 55;
    ctx.beginPath();
    ctx.arc(x, y, r * 0.62, 0, Math.PI * 2);
    ctx.stroke();

    ctx.setLineDash([]);
    ctx.shadowBlur = 0;
    ctx.fillStyle = "rgba(61, 245, 158, 0.88)";
    ctx.font = "700 11px Inter, Segoe UI, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("CENTER HOLE", x, y + r + 18);

    ctx.restore();
  }

  _drawSpawner(ctx, spawner, dropState, elapsed) {
    const x = dropState.nextX ?? spawner.x;
    const y = spawner.y;

    ctx.save();
    // Top drop chute
    ctx.fillStyle = "rgba(16, 28, 52, 0.88)";
    ctx.strokeStyle = "rgba(255, 209, 102, 0.55)";
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.roundRect(x - 32, 10, 64, 42, [0, 0, 14, 14]);
    ctx.fill();
    ctx.stroke();

    if (dropState.waiting) {
      const progress = 1 - Math.max(0, dropState.countdown / dropState.delay);
      // Countdown ring
      ctx.strokeStyle = "rgba(255, 209, 102, 0.25)";
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(x, y + 18, 22, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = "#ffd166";
      ctx.shadowColor = "#ffd166";
      ctx.shadowBlur = 12;
      ctx.beginPath();
      ctx.arc(
        x,
        y + 18,
        22,
        -Math.PI / 2,
        -Math.PI / 2 + progress * Math.PI * 2
      );
      ctx.stroke();
      ctx.shadowBlur = 0;

      // Preview ball growing inside chute
      const r = 7 + progress * 10;
      ctx.fillStyle = "#ffd166";
      ctx.beginPath();
      ctx.arc(x, y + 18, r, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = "#ffe9a8";
      ctx.font = "800 13px Inter, Segoe UI, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(
        `DROP IN ${Math.max(0, dropState.countdown).toFixed(1)}s`,
        x,
        y + 58
      );
    } else {
      // Active indicator arrow
      const pulse = 0.5 + 0.5 * Math.sin(elapsed * 5);
      ctx.fillStyle = `rgba(56, 242, 255, ${0.35 + pulse * 0.4})`;
      ctx.beginPath();
      ctx.arc(x, y - 10, 7, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  _drawObstacles(ctx, obstacles, elapsed) {
    for (const obs of obstacles) {
      ctx.save();
      const flash = obs.flash || 0;

      if (obs.type === "bar" || obs.type === "spinner") {
        ctx.translate(obs.x, obs.y);
        ctx.rotate(obs.angle || 0);

        const isHazard = !!obs.hazard;
        const isInterceptor = obs.behavior === "intercept";
        const baseColor = isHazard
          ? "#ff495c"
          : isInterceptor
          ? "#ff9f1c"
          : obs.type === "spinner"
          ? "#c77dff"
          : "#4ea8de";

        ctx.shadowColor = baseColor;
        ctx.shadowBlur = 10 + flash * 18;
        ctx.fillStyle = flash > 0.2 ? "#ffffff" : baseColor;
        ctx.beginPath();
        ctx.roundRect(-obs.w * 0.5, -obs.h * 0.5, obs.w, obs.h, obs.h * 0.5);
        ctx.fill();

        ctx.strokeStyle = "rgba(255,255,255,0.65)";
        ctx.lineWidth = 1.5;
        ctx.stroke();

        if (obs.type === "spinner") {
          ctx.fillStyle = "#fff";
          ctx.beginPath();
          ctx.arc(0, 0, 5, 0, Math.PI * 2);
          ctx.fill();
        }
      } else if (obs.type === "bumper") {
        const pulse = 1 + flash * 0.14;
        ctx.shadowColor = "#ff4fd8";
        ctx.shadowBlur = 14 + flash * 18;
        ctx.fillStyle = flash > 0.2 ? "#ffe3fa" : "#ff4fd8";
        ctx.beginPath();
        ctx.arc(obs.x, obs.y, obs.r * pulse, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = "#ffffff";
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(obs.x, obs.y, obs.r * 0.62 * pulse, 0, Math.PI * 2);
        ctx.stroke();
      } else if (obs.type === "arc") {
        const start = obs.angle - obs.span * 0.5;
        const end = obs.angle + obs.span * 0.5;
        ctx.lineCap = "round";
        ctx.lineWidth = obs.thickness;
        ctx.strokeStyle = flash > 0.2 ? "#ffffff" : "#ffb703";
        ctx.shadowColor = "#ffb703";
        ctx.shadowBlur = 12 + flash * 16;
        ctx.beginPath();
        ctx.arc(obs.cx, obs.cy, obs.r, start, end);
        ctx.stroke();

        // Highlight inner core line
        ctx.lineWidth = 3;
        ctx.strokeStyle = "rgba(255, 255, 255, 0.65)";
        ctx.shadowBlur = 0;
        ctx.beginPath();
        ctx.arc(obs.cx, obs.cy, obs.r, start, end);
        ctx.stroke();
      }

      ctx.restore();
    }
  }

  _drawPlayerLines(ctx, tracker) {
    ctx.save();
    ctx.lineCap = "round";
    ctx.lineJoin = "round";

    // Draw each active paddle line (1 when 1 hand shown, 2 when 2 hands shown)
    for (const seg of tracker.segments) {
      const isMoving = !!seg.pinching;
      const color = isMoving
        ? seg.id === 0
          ? "#38f2ff"
          : "#3df59e"
        : seg.id === 0
        ? "#4ea8de"
        : "#a78bfa";

      // Outer glow halo
      ctx.strokeStyle = color;
      ctx.shadowColor = color;
      ctx.shadowBlur = isMoving ? 22 : 10;
      ctx.lineWidth = seg.radius * 1.6;
      ctx.globalAlpha = isMoving ? 0.55 : 0.34;
      ctx.beginPath();
      ctx.moveTo(seg.x1, seg.y1);
      ctx.lineTo(seg.x2, seg.y2);
      ctx.stroke();

      // Crisp inner kinetic bar
      ctx.shadowBlur = 0;
      ctx.globalAlpha = 0.98;
      ctx.strokeStyle = isMoving ? "#ffffff" : "#cfe9ff";
      ctx.lineWidth = Math.max(4, seg.radius * 0.65);
      ctx.beginPath();
      ctx.moveTo(seg.x1, seg.y1);
      ctx.lineTo(seg.x2, seg.y2);
      ctx.stroke();

      // End-caps and center grip indicator
      ctx.fillStyle = color;
      for (const pt of [
        { x: seg.x1, y: seg.y1, r: seg.radius * 0.48 },
        { x: seg.x2, y: seg.y2, r: seg.radius * 0.48 },
      ]) {
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, pt.r, 0, Math.PI * 2);
        ctx.fill();
      }

      // Center grip node
      ctx.fillStyle = isMoving ? "#ffd166" : "rgba(255, 255, 255, 0.7)";
      ctx.beginPath();
      ctx.arc(seg.cx, seg.cy, isMoving ? 7 : 4.5, 0, Math.PI * 2);
      ctx.fill();
    }

    // Draw thumb + index pinch cursors on the player's hands
    for (const ind of tracker.handIndicators || []) {
      const accent = ind.pinching ? "#ffd166" : "rgba(56, 242, 255, 0.8)";

      // Subtle guide line from hand pinch to parked paddle when not pinching
      if (!ind.pinching) {
        const d = Math.hypot(ind.pinchX - ind.paddleX, ind.pinchY - ind.paddleY);
        if (d > 24) {
          ctx.strokeStyle = "rgba(255, 255, 255, 0.25)";
          ctx.lineWidth = 1.5;
          ctx.setLineDash([5, 6]);
          ctx.beginPath();
          ctx.moveTo(ind.pinchX, ind.pinchY);
          ctx.lineTo(ind.paddleX, ind.paddleY);
          ctx.stroke();
          ctx.setLineDash([]);
        }
      }

      // Thumb & Index tip dots
      ctx.fillStyle = accent;
      ctx.globalAlpha = 0.95;
      for (const tip of [ind.thumb, ind.index]) {
        ctx.beginPath();
        ctx.arc(tip.x, tip.y, ind.pinching ? 5.5 : 4.5, 0, Math.PI * 2);
        ctx.fill();
      }

      // Pinch ring
      ctx.strokeStyle = accent;
      ctx.lineWidth = ind.pinching ? 2.8 : 1.8;
      ctx.beginPath();
      ctx.arc(ind.pinchX, ind.pinchY, ind.pinching ? 16 : 12, 0, Math.PI * 2);
      ctx.stroke();

      if (!ind.pinching) {
        ctx.fillStyle = "rgba(238, 246, 255, 0.85)";
        ctx.font = "700 11px Inter, Segoe UI, sans-serif";
        ctx.textAlign = "center";
        ctx.fillText("PINCH TO MOVE", ind.pinchX, ind.pinchY - 18);
      }
    }

    ctx.restore();
  }

  _drawBall(ctx, ball) {
    ctx.save();

    // Motion trail
    for (let i = 0; i < ball.trail.length; i++) {
      const pt = ball.trail[i];
      const alpha = ((i + 1) / ball.trail.length) * 0.35;
      const r = ball.r * ((i + 1) / ball.trail.length) * 0.82;
      ctx.fillStyle = `rgba(255, 209, 102, ${alpha})`;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Ball body
    ctx.shadowColor = "#ffd166";
    ctx.shadowBlur = 22;
    const grad = ctx.createRadialGradient(
      ball.x - ball.r * 0.35,
      ball.y - ball.r * 0.35,
      2,
      ball.x,
      ball.y,
      ball.r
    );
    grad.addColorStop(0, "#fffbe6");
    grad.addColorStop(0.45, "#ffd166");
    grad.addColorStop(1, "#ff7b00");

    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(ball.x, ball.y, ball.r, 0, Math.PI * 2);
    ctx.fill();

    // Spin stripe
    ctx.shadowBlur = 0;
    ctx.translate(ball.x, ball.y);
    ctx.rotate(ball.angle);
    ctx.strokeStyle = "rgba(255, 255, 255, 0.55)";
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(0, 0, ball.r * 0.56, 0, Math.PI * 0.9);
    ctx.stroke();

    ctx.restore();
  }

  _drawParticles(ctx) {
    ctx.save();
    for (const p of this.particles) {
      ctx.globalAlpha = Math.max(0, p.life);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}
