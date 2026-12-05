// High-clarity neon arcade canvas renderer:
// draws mirrored webcam feed, top drop chute with trajectory guide,
// swirling center vortex hole, stylized obstacles, collectible stars & power-ups,
// 1-or-2 pinch-controlled lines, shockwave rings, floating score popups, and particles.

export class GameRenderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
    this.particles = [];
    this.rings = [];
    this.popups = [];
    this.shake = 0;
    this.showVideo = true;
  }

  triggerShake(amount = 6) {
    this.shake = Math.min(14, Math.max(this.shake, amount));
  }

  spawnRing(x, y, color = "#38f2ff", maxR = 75) {
    this.rings.push({ x, y, r: 10, maxR, color, life: 1 });
  }

  spawnPopup(x, y, text, color = "#ffd166") {
    this.popups.push({
      x,
      y,
      vy: -58,
      text,
      color,
      life: 1,
    });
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
    if (this.shake > 0) {
      this.shake = Math.max(0, this.shake - dt * 28);
    }

    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 0.96;
      p.vy *= 0.96;
      p.life -= p.decay * dt;
      if (p.life <= 0) this.particles.splice(i, 1);
    }

    for (let i = this.rings.length - 1; i >= 0; i--) {
      const r = this.rings[i];
      r.r += (r.maxR - r.r) * Math.min(1, dt * 8.5);
      r.life -= dt * 2.2;
      if (r.life <= 0) this.rings.splice(i, 1);
    }

    for (let i = this.popups.length - 1; i >= 0; i--) {
      const pop = this.popups[i];
      pop.y += pop.vy * dt;
      pop.life -= dt * 1.05;
      if (pop.life <= 0) this.popups.splice(i, 1);
    }
  }

  render(state) {
    const ctx = this.ctx;
    const W = this.canvas.width;
    const H = this.canvas.height;
    const { tracker, ball, levelState, dropState, elapsed, activePower, goals, goalsRequired } = state;

    ctx.clearRect(0, 0, W, H);
    ctx.save();

    if (this.shake > 0.2) {
      const sx = (Math.random() - 0.5) * this.shake;
      const sy = (Math.random() - 0.5) * this.shake;
      ctx.translate(sx, sy);
    }

    // 1. Background / Mirrored Camera Feed
    this._drawBackground(ctx, W, H, tracker);

    // 2. Arena frame & corner brackets
    this._drawArenaFrame(ctx, W, H, activePower);

    // 3. Center Target Vortex Hole
    if (levelState) {
      this._drawCenterHole(ctx, levelState.hole, elapsed, activePower, goals, goalsRequired);
    }

    // 4. Top Ball Spawner & Drop Countdown
    if (levelState) {
      this._drawSpawner(ctx, levelState.spawner, dropState, elapsed);
    }

    // 5. Collectible Stars & Power-Ups
    if (levelState && levelState.pickups) {
      this._drawPickups(ctx, levelState.pickups, elapsed);
    }

    // 6. Obstacles
    if (levelState) {
      this._drawObstacles(ctx, levelState.obstacles, elapsed);
    }

    // 7. Player's 1-or-2 Pinch Paddle Lines
    this._drawPlayerLines(ctx, tracker);

    // 8. Ball & Motion Trail
    if (ball && ball.alive) {
      this._drawBall(ctx, ball);
    }

    // 9. Shockwave Rings, Particles & Floating Score Popups
    this._drawRings(ctx);
    this._drawParticles(ctx);
    this._drawPopups(ctx);

    ctx.restore();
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

      // Subtle dark contrast overlay so neon game objects remain super legible
      ctx.fillStyle = "rgba(6, 12, 24, 0.36)";
      ctx.fillRect(0, 0, W, H);
    } else {
      const grad = ctx.createRadialGradient(
        W * 0.5,
        H * 0.5,
        40,
        W * 0.5,
        H * 0.5,
        W * 0.68
      );
      grad.addColorStop(0, "#122346");
      grad.addColorStop(1, "#050912");
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, W, H);

      ctx.strokeStyle = "rgba(56, 242, 255, 0.07)";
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

  _drawArenaFrame(ctx, W, H, activePower) {
    ctx.save();
    const borderColor =
      activePower?.kind === "SLOW_TIME"
        ? "rgba(199, 125, 255, 0.55)"
        : activePower?.kind === "MEGA_VORTEX"
        ? "rgba(61, 245, 158, 0.55)"
        : "rgba(56, 242, 255, 0.32)";

    ctx.strokeStyle = borderColor;
    ctx.lineWidth = 3;
    ctx.strokeRect(10, 10, W - 20, H - 20);

    // Glowing corner accents
    const corners = [
      [10, 10, 1, 1],
      [W - 10, 10, -1, 1],
      [10, H - 10, 1, -1],
      [W - 10, H - 10, -1, -1],
    ];
    ctx.strokeStyle = "#38f2ff";
    ctx.lineWidth = 4;
    for (const [cx, cy, sx, sy] of corners) {
      ctx.beginPath();
      ctx.moveTo(cx, cy + sy * 28);
      ctx.lineTo(cx, cy);
      ctx.lineTo(cx + sx * 28, cy);
      ctx.stroke();
    }
    ctx.restore();
  }

  _drawCenterHole(ctx, hole, elapsed, activePower, goals = 0, goalsRequired = 3) {
    const isMega = activePower?.kind === "MEGA_VORTEX";
    const r = isMega ? hole.r * 1.24 : hole.r;
    const { x, y } = hole;

    ctx.save();

    // Outer magnetic pull aura
    const auraRadius = r * (isMega ? 2.1 : 1.75);
    const aura = ctx.createRadialGradient(x, y, r * 0.25, x, y, auraRadius);
    aura.addColorStop(0, "rgba(0, 0, 0, 0.96)");
    aura.addColorStop(0.45, isMega ? "rgba(61, 245, 158, 0.34)" : "rgba(18, 220, 255, 0.24)");
    aura.addColorStop(0.75, "rgba(61, 245, 158, 0.14)");
    aura.addColorStop(1, "rgba(0, 0, 0, 0)");
    ctx.fillStyle = aura;
    ctx.beginPath();
    ctx.arc(x, y, auraRadius, 0, Math.PI * 2);
    ctx.fill();

    // Dark core hole
    ctx.fillStyle = "#02050c";
    ctx.beginPath();
    ctx.arc(x, y, r * 0.86, 0, Math.PI * 2);
    ctx.fill();

    // Swirling spiral arms inside the vortex
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(elapsed * 2.2);
    for (let i = 0; i < 4; i++) {
      ctx.rotate(Math.PI * 0.5);
      ctx.strokeStyle = isMega
        ? "rgba(255, 209, 102, 0.45)"
        : "rgba(56, 242, 255, 0.35)";
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(r * 0.22, 0, r * 0.45, 0, Math.PI * 0.85);
      ctx.stroke();
    }
    ctx.restore();

    // Outer animated target ring
    ctx.lineWidth = 3.5;
    ctx.strokeStyle = isMega ? "#ffd166" : "#3df59e";
    ctx.shadowColor = isMega ? "#ffd166" : "#3df59e";
    ctx.shadowBlur = 18;
    ctx.setLineDash([16, 10]);
    ctx.lineDashOffset = -elapsed * 52;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.stroke();

    // Inner ring
    ctx.lineWidth = 2;
    ctx.strokeStyle = "#38f2ff";
    ctx.setLineDash([9, 8]);
    ctx.lineDashOffset = elapsed * 60;
    ctx.beginPath();
    ctx.arc(x, y, r * 0.62, 0, Math.PI * 2);
    ctx.stroke();

    // Goal progress segments around the center hole
    ctx.setLineDash([]);
    if (Number.isFinite(goalsRequired) && goalsRequired > 0) {
      const segSpan = (Math.PI * 2) / goalsRequired;
      const gap = 0.14;
      for (let i = 0; i < goalsRequired; i++) {
        const start = -Math.PI / 2 + i * segSpan + gap * 0.5;
        const end = -Math.PI / 2 + (i + 1) * segSpan - gap * 0.5;
        ctx.lineWidth = 4;
        ctx.strokeStyle =
          i < goals ? "#ffd166" : "rgba(255, 255, 255, 0.14)";
        ctx.shadowColor = i < goals ? "#ffd166" : "transparent";
        ctx.shadowBlur = i < goals ? 10 : 0;
        ctx.beginPath();
        ctx.arc(x, y, r + 9, start, end);
        ctx.stroke();
      }
    }

    ctx.shadowBlur = 0;
    ctx.fillStyle = isMega ? "#ffd166" : "rgba(61, 245, 158, 0.92)";
    ctx.font = "800 11px Inter, Segoe UI, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(isMega ? "MEGA HOLE" : "CENTER HOLE", x, y + r + 24);

    ctx.restore();
  }

  _drawSpawner(ctx, spawner, dropState, elapsed) {
    const x = dropState.nextX ?? spawner.x;
    const y = spawner.y;
    const isGolden = dropState.nextGolden;

    ctx.save();

    // Top horizontal drop rail showing the ball can spawn from any side
    ctx.strokeStyle = "rgba(56, 242, 255, 0.2)";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(64, 14);
    ctx.lineTo(this.canvas.width - 64, 14);
    ctx.stroke();

    // Drop trajectory preview guide while waiting
    if (dropState.waiting) {
      ctx.strokeStyle = isGolden
        ? "rgba(255, 209, 102, 0.3)"
        : "rgba(56, 242, 255, 0.24)";
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 8]);
      ctx.beginPath();
      ctx.moveTo(x, y + 40);
      ctx.lineTo(x, 210);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // Top drop chute housing
    ctx.fillStyle = "rgba(16, 28, 52, 0.92)";
    ctx.strokeStyle = isGolden
      ? "rgba(255, 209, 102, 0.85)"
      : "rgba(56, 242, 255, 0.65)";
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.roundRect(x - 36, 10, 72, 44, [0, 0, 16, 16]);
    ctx.fill();
    ctx.stroke();

    if (dropState.waiting) {
      const progress = 1 - Math.max(0, dropState.countdown / dropState.delay);
      const ringColor = isGolden ? "#ffd166" : "#38f2ff";

      ctx.strokeStyle = "rgba(255, 255, 255, 0.16)";
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(x, y + 18, 22, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = ringColor;
      ctx.shadowColor = ringColor;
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

      const r = 7 + progress * 10;
      ctx.fillStyle = isGolden ? "#ffe066" : "#ffd166";
      ctx.beginPath();
      ctx.arc(x, y + 18, r, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = isGolden ? "#ffe066" : "#e8f8ff";
      ctx.font = "800 12px Inter, Segoe UI, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(
        `${isGolden ? "2X BALL " : "DROP "}${Math.max(0, dropState.countdown).toFixed(1)}s`,
        x,
        y + 58
      );
    } else {
      const pulse = 0.5 + 0.5 * Math.sin(elapsed * 5);
      ctx.fillStyle = `rgba(56, 242, 255, ${0.4 + pulse * 0.45})`;
      ctx.beginPath();
      ctx.arc(x, y - 10, 7, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  _drawPickups(ctx, pickups, elapsed) {
    for (const item of pickups) {
      if (!item.active) continue;
      ctx.save();
      ctx.translate(item.x, item.y);

      if (item.type === "star") {
        ctx.rotate(Math.sin(elapsed * 2.2 + item.phase) * 0.25);
        ctx.shadowColor = "#ffd166";
        ctx.shadowBlur = 16;
        ctx.fillStyle = "#ffd166";
        ctx.strokeStyle = "#fff8d6";
        ctx.lineWidth = 2;

        ctx.beginPath();
        const spikes = 5;
        const outerR = item.r;
        const innerR = item.r * 0.46;
        for (let i = 0; i < spikes * 2; i++) {
          const rad = i % 2 === 0 ? outerR : innerR;
          const a = (i * Math.PI) / spikes - Math.PI / 2;
          const px = Math.cos(a) * rad;
          const py = Math.sin(a) * rad;
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      } else {
        // Power-up orb
        const palette =
          item.powerKind === "SUPER_BOUNCE"
            ? { color: "#38f2ff", label: "BOUNCE" }
            : item.powerKind === "MEGA_VORTEX"
            ? { color: "#3df59e", label: "MEGA" }
            : { color: "#c77dff", label: "SLOW" };

        const pulse = 1 + 0.08 * Math.sin(elapsed * 5 + item.phase);
        ctx.shadowColor = palette.color;
        ctx.shadowBlur = 18;
        ctx.fillStyle = "rgba(10, 18, 36, 0.9)";
        ctx.strokeStyle = palette.color;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(0, 0, item.r * pulse, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        ctx.shadowBlur = 0;
        ctx.fillStyle = palette.color;
        ctx.font = "800 9px Inter, Segoe UI, sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(palette.label, 0, 1);
      }

      ctx.restore();
    }
  }

  _drawObstacles(ctx, obstacles, elapsed) {
    // Draw subtle orbit guide circles for orbiting arcs first
    const drawnOrbits = new Set();
    for (const obs of obstacles) {
      if (obs.type === "arc") {
        const key = `${obs.cx}_${obs.cy}_${obs.r}`;
        if (!drawnOrbits.has(key)) {
          drawnOrbits.add(key);
          ctx.save();
          ctx.strokeStyle = "rgba(255, 183, 3, 0.16)";
          ctx.lineWidth = 1.5;
          ctx.setLineDash([6, 8]);
          ctx.beginPath();
          ctx.arc(obs.cx, obs.cy, obs.r, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        }
      }
    }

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
        ctx.shadowBlur = 12 + flash * 18;
        ctx.fillStyle = flash > 0.2 ? "#ffffff" : baseColor;
        ctx.beginPath();
        ctx.roundRect(-obs.w * 0.5, -obs.h * 0.5, obs.w, obs.h, obs.h * 0.5);
        ctx.fill();

        ctx.strokeStyle = "rgba(255,255,255,0.72)";
        ctx.lineWidth = 1.8;
        ctx.stroke();

        // Inner detail
        if (isInterceptor) {
          ctx.shadowBlur = 0;
          ctx.fillStyle = "#fff";
          ctx.font = "800 10px Inter, Segoe UI, sans-serif";
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText("◄ GUARD ►", 0, 0.5);
        } else if (isHazard) {
          ctx.shadowBlur = 0;
          ctx.fillStyle = "#ffe3e6";
          ctx.font = "800 9px Inter, Segoe UI, sans-serif";
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText("HAZARD", 0, 0.5);
        } else if (obs.type === "spinner") {
          ctx.fillStyle = "#fff";
          ctx.beginPath();
          ctx.arc(0, 0, 5.5, 0, Math.PI * 2);
          ctx.fill();
        }
      } else if (obs.type === "bumper") {
        const pulse = 1 + flash * 0.16;
        ctx.shadowColor = "#ff4fd8";
        ctx.shadowBlur = 16 + flash * 18;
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
        ctx.shadowBlur = 14 + flash * 16;
        ctx.beginPath();
        ctx.arc(obs.cx, obs.cy, obs.r, start, end);
        ctx.stroke();

        ctx.lineWidth = 3;
        ctx.strokeStyle = "rgba(255, 255, 255, 0.72)";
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

    const superBounce = !!tracker.superBounce;

    // Translucent cyber-palm glow fill for each hand
    for (const poly of tracker.palmPolys || []) {
      if (poly.points.length < 3) continue;
      ctx.save();
      ctx.fillStyle = superBounce ? "#ffe066" : poly.color || "#38f2ff";
      ctx.globalAlpha = superBounce ? 0.24 : 0.15;
      ctx.beginPath();
      poly.points.forEach((pt, idx) => {
        if (idx === 0) ctx.moveTo(pt.x, pt.y);
        else ctx.lineTo(pt.x, pt.y);
      });
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    // Draw every person's arm, hand, and finger segments as glowing neon lines
    for (const seg of tracker.segments) {
      const color = superBounce ? "#ffe066" : seg.color || "#38f2ff";

      // Outer glow halo
      ctx.strokeStyle = color;
      ctx.shadowColor = color;
      ctx.shadowBlur = superBounce ? 22 : 15;
      ctx.lineWidth = seg.radius * 1.5;
      ctx.globalAlpha = superBounce ? 0.56 : 0.44;
      ctx.beginPath();
      ctx.moveTo(seg.x1, seg.y1);
      ctx.lineTo(seg.x2, seg.y2);
      ctx.stroke();

      // Crisp inner line core
      ctx.shadowBlur = 0;
      ctx.globalAlpha = 0.96;
      ctx.strokeStyle = "#f2fbff";
      ctx.lineWidth = Math.max(3, seg.radius * 0.55);
      ctx.beginPath();
      ctx.moveTo(seg.x1, seg.y1);
      ctx.lineTo(seg.x2, seg.y2);
      ctx.stroke();
    }

    // Joint nodes (shoulders, elbows, wrists, knuckles, fingertips)
    ctx.globalAlpha = 1;
    for (const j of tracker.joints || []) {
      ctx.fillStyle = j.kind === "arm" ? j.color || "#4cc9f0" : "#ffffff";
      ctx.beginPath();
      ctx.arc(j.x, j.y, j.r, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }

  _drawBall(ctx, ball) {
    ctx.save();
    const isGolden = !!ball.golden;
    const trailColor = isGolden ? "255, 230, 80" : "56, 242, 255";

    for (let i = 0; i < ball.trail.length; i++) {
      const pt = ball.trail[i];
      const alpha = ((i + 1) / ball.trail.length) * 0.36;
      const r = ball.r * ((i + 1) / ball.trail.length) * 0.85;
      ctx.fillStyle = `rgba(${trailColor}, ${alpha})`;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, r, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.shadowColor = isGolden ? "#ffe066" : "#ffd166";
    ctx.shadowBlur = isGolden ? 28 : 22;
    const grad = ctx.createRadialGradient(
      ball.x - ball.r * 0.35,
      ball.y - ball.r * 0.35,
      2,
      ball.x,
      ball.y,
      ball.r
    );
    if (isGolden) {
      grad.addColorStop(0, "#ffffff");
      grad.addColorStop(0.4, "#ffe66d");
      grad.addColorStop(1, "#ff9f1c");
    } else {
      grad.addColorStop(0, "#fffbe6");
      grad.addColorStop(0.45, "#ffd166");
      grad.addColorStop(1, "#ff7b00");
    }

    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(ball.x, ball.y, ball.r, 0, Math.PI * 2);
    ctx.fill();

    ctx.shadowBlur = 0;
    ctx.translate(ball.x, ball.y);
    ctx.rotate(ball.angle);
    ctx.strokeStyle = "rgba(255, 255, 255, 0.65)";
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(0, 0, ball.r * 0.56, 0, Math.PI * 0.9);
    ctx.stroke();

    ctx.restore();
  }

  _drawRings(ctx) {
    ctx.save();
    for (const ring of this.rings) {
      ctx.globalAlpha = Math.max(0, ring.life);
      ctx.strokeStyle = ring.color;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(ring.x, ring.y, ring.r, 0, Math.PI * 2);
      ctx.stroke();
    }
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

  _drawPopups(ctx) {
    ctx.save();
    ctx.font = "800 18px Inter, Segoe UI, sans-serif";
    ctx.textAlign = "center";
    for (const pop of this.popups) {
      ctx.globalAlpha = Math.max(0, pop.life);
      ctx.shadowColor = "rgba(0,0,0,0.85)";
      ctx.shadowBlur = 6;
      ctx.fillStyle = pop.color;
      ctx.fillText(pop.text, pop.x, pop.y);
    }
    ctx.restore();
  }
}
