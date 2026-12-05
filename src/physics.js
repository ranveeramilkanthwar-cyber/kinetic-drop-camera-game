// Sub-stepped 2D physics engine for ball vs. hand/arm line segments,
// blocking obstacles, rotating spinners, orbiting shields, and center hole vortex.

export class PhysicsEngine {
  constructor(width = 1280, height = 720) {
    this.width = width;
    this.height = height;
    this.gravity = 520;
    this.maxSpeed = 1000;
    this.subSteps = 10;
  }

  createBall(x = 640, y = 78, vx = 0, vy = 40, golden = false) {
    return {
      x,
      y,
      vx,
      vy,
      r: 17,
      angle: 0,
      spin: 0,
      golden,
      alive: true,
      trail: [],
      goalHoldTime: 0,
      lastHitKind: null,
    };
  }

  step(ball, dt, playerSegments, gestures, levelState, options = {}) {
    const events = {
      playerHits: [],
      obstacleHits: [],
      collectedPickups: [],
      hazardHit: false,
      scored: false,
      fellOut: false,
    };

    if (!ball || !ball.alive) return events;

    const subDt = Math.min(dt, 0.05) / this.subSteps;
    const hole = levelState.hole;
    const effectiveHoleR = options.megaVortex ? hole.r * 1.24 : hole.r;

    for (let s = 0; s < this.subSteps; s++) {
      // Gravity
      ball.vy += this.gravity * subDt;

      // Subtle air drag
      const drag = Math.pow(0.996, subDt * 60);
      ball.vx *= drag;
      ball.vy *= drag;

      // Center hole vortex pull when close to the center rim
      const hdx = hole.x - ball.x;
      const hdy = hole.y - ball.y;
      const hDist = Math.hypot(hdx, hdy);
      if (hDist < effectiveHoleR * 1.65 && hDist > 1) {
        const strength = (1 - hDist / (effectiveHoleR * 1.65)) * 1450;
        ball.vx += (hdx / hDist) * strength * subDt;
        ball.vy += (hdy / hDist) * strength * subDt;
        // Slight damping inside rim so it drops in instead of orbiting endlessly
        if (hDist < effectiveHoleR) {
          ball.vx *= 0.992;
          ball.vy *= 0.992;
        }
      }

      // Integrate position
      ball.x += ball.vx * subDt;
      ball.y += ball.vy * subDt;
      ball.angle += ball.spin * subDt;

      // Walls (left, right, top)
      if (ball.x - ball.r < 12) {
        ball.x = 12 + ball.r;
        ball.vx = Math.abs(ball.vx) * 0.82;
      } else if (ball.x + ball.r > this.width - 12) {
        ball.x = this.width - 12 - ball.r;
        ball.vx = -Math.abs(ball.vx) * 0.82;
      }
      if (ball.y - ball.r < 12) {
        ball.y = 12 + ball.r;
        ball.vy = Math.abs(ball.vy) * 0.78;
      }

      // Swept player line collisions: resolve penetration cleanly across overlapping
      // hand/finger bones, then apply ONE unified impulse from the deepest contact.
      const frac = (s + 1) / this.subSteps;
      let bestContact = null;
      for (const seg of playerSegments) {
        const sx1 = (seg.prevX1 ?? seg.x1) + (seg.x1 - (seg.prevX1 ?? seg.x1)) * frac;
        const sy1 = (seg.prevY1 ?? seg.y1) + (seg.y1 - (seg.prevY1 ?? seg.y1)) * frac;
        const sx2 = (seg.prevX2 ?? seg.x2) + (seg.x2 - (seg.prevX2 ?? seg.x2)) * frac;
        const sy2 = (seg.prevY2 ?? seg.y2) + (seg.y2 - (seg.prevY2 ?? seg.y2)) * frac;
        const contact = this._findSegmentContact(ball, sx1, sy1, sx2, sy2, seg.radius);
        if (!contact) continue;

        // Push ball out of penetration immediately so fingers stay solid
        ball.x += contact.nx * contact.overlap;
        ball.y += contact.ny * contact.overlap;

        if (!bestContact || contact.overlap > bestContact.overlap) {
          bestContact = { ...contact, seg };
        }
      }

      if (bestContact) {
        const hit = this._applySegmentImpulse(
          ball,
          bestContact,
          bestContact.seg.vx1,
          bestContact.seg.vy1,
          bestContact.seg.vx2,
          bestContact.seg.vy2,
          bestContact.seg.restitution ?? 0.96,
          0.16
        );
        if (hit && hit.impact > 35) {
          events.playerHits.push({
            x: hit.cx,
            y: hit.cy,
            impact: hit.impact,
            kind: bestContact.seg.kind,
          });
        }
      }

      // Level obstacle collisions
      for (const obs of levelState.obstacles) {
        let hit = null;
        if (obs.type === "bar" || obs.type === "spinner") {
          hit = this._resolveOrientedBox(ball, obs);
        } else if (obs.type === "bumper") {
          hit = this._resolveCircleBumper(ball, obs);
        } else if (obs.type === "arc") {
          hit = this._resolveOrbitArc(ball, obs);
        }

        if (hit) {
          if (obs.hazard) {
            events.hazardHit = true;
            ball.alive = false;
            return events;
          }
          if (hit.impact > 40) {
            obs.flash = 1.0;
            events.obstacleHits.push({ x: hit.cx, y: hit.cy, impact: hit.impact });
          }
        }
      }

      // Re-clamp arena walls after obstacle/paddle resolution so ball never gets pushed out
      if (ball.x - ball.r < 12) {
        ball.x = 12 + ball.r;
        if (ball.vx < 0) ball.vx = Math.abs(ball.vx) * 0.78;
      } else if (ball.x + ball.r > this.width - 12) {
        ball.x = this.width - 12 - ball.r;
        if (ball.vx > 0) ball.vx = -Math.abs(ball.vx) * 0.78;
      }
      if (ball.y - ball.r < 12) {
        ball.y = 12 + ball.r;
        if (ball.vy < 0) ball.vy = Math.abs(ball.vy) * 0.75;
      }

      // Collectible stars & power-ups check
      if (levelState.pickups) {
        for (const item of levelState.pickups) {
          if (!item.active) continue;
          const pd = Math.hypot(ball.x - item.x, ball.y - item.y);
          if (pd < ball.r + item.r) {
            item.active = false;
            item.respawnTimer = item.type === "power" ? 12 : 7;
            events.collectedPickups.push(item);
          }
        }
      }

      // Clamp speed
      const spd = Math.hypot(ball.vx, ball.vy);
      if (spd > this.maxSpeed) {
        const scale = this.maxSpeed / spd;
        ball.vx *= scale;
        ball.vy *= scale;
      }

      // Center hole capture check
      const finalDist = Math.hypot(hole.x - ball.x, hole.y - ball.y);
      if (finalDist < effectiveHoleR * 0.65) {
        events.scored = true;
        ball.alive = false;
        return events;
      }

      // Fell below bottom edge
      if (ball.y - ball.r > this.height + 16) {
        events.fellOut = true;
        ball.alive = false;
        return events;
      }
    }

    // Trail update
    ball.trail.push({ x: ball.x, y: ball.y });
    if (ball.trail.length > 16) ball.trail.shift();

    return events;
  }

  _findSegmentContact(ball, x1, y1, x2, y2, segRadius) {
    const abx = x2 - x1;
    const aby = y2 - y1;
    const abLenSq = abx * abx + aby * aby;
    let t = 0;
    if (abLenSq > 1e-4) {
      t = Math.max(0, Math.min(1, ((ball.x - x1) * abx + (ball.y - y1) * aby) / abLenSq));
    }

    const cx = x1 + abx * t;
    const cy = y1 + aby * t;
    const dx = ball.x - cx;
    const dy = ball.y - cy;
    const dist = Math.hypot(dx, dy);
    const minDist = ball.r + segRadius;

    if (dist >= minDist) return null;

    let nx = 0;
    let ny = -1;
    if (dist > 1e-4) {
      nx = dx / dist;
      ny = dy / dist;
    }

    return { cx, cy, nx, ny, t, overlap: minDist - dist };
  }

  _applySegmentImpulse(ball, contact, vx1, vy1, vx2, vy2, restitution, friction) {
    const { cx, cy, nx, ny, t } = contact;

    // Interpolated segment velocity at contact point (clamped for natural control)
    const rawSvx = vx1 + (vx2 - vx1) * t;
    const rawSvy = vy1 + (vy2 - vy1) * t;
    const svMag = Math.hypot(rawSvx, rawSvy);
    const maxSwipe = 1050;
    const svx = svMag > maxSwipe ? (rawSvx / svMag) * maxSwipe : rawSvx;
    const svy = svMag > maxSwipe ? (rawSvy / svMag) * maxSwipe : rawSvy;

    const rvx = ball.vx - svx;
    const rvy = ball.vy - svy;
    const velAlongNormal = rvx * nx + rvy * ny;

    if (velAlongNormal < 0) {
      // Smooth cradling for gentle resting contacts; full bounce on drops/swipes
      const effRest = -velAlongNormal < 90 ? 0.08 : restitution;
      const j = -(1 + effRest) * velAlongNormal;
      ball.vx += nx * j;
      ball.vy += ny * j;

      // Tangential friction / spin
      const tx = -ny;
      const ty = nx;
      const velTangential = rvx * tx + rvy * ty;
      ball.vx -= tx * velTangential * friction;
      ball.vy -= ty * velTangential * friction;
      ball.spin = Math.max(-18, Math.min(18, velTangential * 0.025));

      return { cx, cy, impact: Math.abs(velAlongNormal) };
    }
    return null;
  }

  _resolveOrientedBox(ball, obs) {
    const angle = obs.angle || 0;
    const cos = Math.cos(-angle);
    const sin = Math.sin(-angle);
    const dx = ball.x - obs.x;
    const dy = ball.y - obs.y;

    // Local coordinates of ball relative to box center
    const lx = dx * cos - dy * sin;
    const ly = dx * sin + dy * cos;

    const hw = obs.w * 0.5;
    const hh = obs.h * 0.5;
    const clampedX = Math.max(-hw, Math.min(hw, lx));
    const clampedY = Math.max(-hh, Math.min(hh, ly));

    const diffX = lx - clampedX;
    const diffY = ly - clampedY;
    const distSq = diffX * diffX + diffY * diffY;

    if (distSq >= ball.r * ball.r) return null;

    let lnx = 0;
    let lny = 0;
    let overlap = 0;

    if (distSq > 1e-6) {
      const dist = Math.sqrt(distSq);
      lnx = diffX / dist;
      lny = diffY / dist;
      overlap = ball.r - dist;
    } else {
      // Ball center inside box: push out along shallowest axis
      const penX = hw - Math.abs(lx);
      const penY = hh - Math.abs(ly);
      if (penX < penY) {
        lnx = lx >= 0 ? 1 : -1;
        overlap = penX + ball.r;
      } else {
        lny = ly >= 0 ? 1 : -1;
        overlap = penY + ball.r;
      }
    }

    // Rotate normal back to world space
    const wCos = Math.cos(angle);
    const wSin = Math.sin(angle);
    const nx = lnx * wCos - lny * wSin;
    const ny = lnx * wSin + lny * wCos;

    ball.x += nx * overlap;
    ball.y += ny * overlap;

    // Contact point velocity (linear + angular)
    const cx = obs.x + (clampedX * wCos - clampedY * wSin);
    const cy = obs.y + (clampedX * wSin + clampedY * wCos);
    const rx = cx - obs.x;
    const ry = cy - obs.y;
    const omega = obs.omega || 0;
    const svx = (obs.vx || 0) - omega * ry;
    const svy = (obs.vy || 0) + omega * rx;

    const rvx = ball.vx - svx;
    const rvy = ball.vy - svy;
    const vn = rvx * nx + rvy * ny;

    if (vn < 0) {
      const rest = obs.restitution ?? 0.92;
      const j = -(1 + rest) * vn;
      ball.vx += nx * j;
      ball.vy += ny * j;
      return { cx, cy, impact: Math.abs(vn) };
    }
    return { cx, cy, impact: 0 };
  }

  _resolveCircleBumper(ball, obs) {
    const dx = ball.x - obs.x;
    const dy = ball.y - obs.y;
    const dist = Math.hypot(dx, dy);
    const minDist = ball.r + obs.r;
    if (dist >= minDist) return null;

    const nx = dist > 1e-4 ? dx / dist : 0;
    const ny = dist > 1e-4 ? dy / dist : -1;
    const overlap = minDist - dist;
    ball.x += nx * overlap;
    ball.y += ny * overlap;

    const svx = obs.vx || 0;
    const svy = obs.vy || 0;
    const rvx = ball.vx - svx;
    const rvy = ball.vy - svy;
    const vn = rvx * nx + rvy * ny;

    if (vn < 0) {
      const rest = obs.restitution ?? 1.18;
      const j = -(1 + rest) * vn;
      ball.vx += nx * j;
      ball.vy += ny * j;

      // Extra pinball bumper pop
      if (obs.kick) {
        ball.vx += nx * obs.kick;
        ball.vy += ny * obs.kick;
      }
      return { cx: obs.x + nx * obs.r, cy: obs.y + ny * obs.r, impact: Math.abs(vn) + (obs.kick || 0) };
    }
    return null;
  }

  _resolveOrbitArc(ball, arc) {
    // Arc centered at (arc.cx, arc.cy) with radius arc.r, thickness arc.thickness,
    // spanning angle [arc.angle - arc.span/2, arc.angle + arc.span/2]
    const dx = ball.x - arc.cx;
    const dy = ball.y - arc.cy;
    const dist = Math.hypot(dx, dy);
    const halfThick = arc.thickness * 0.5;
    const outerR = arc.r + halfThick;
    const innerR = arc.r - halfThick;

    if (dist + ball.r < innerR || dist - ball.r > outerR) return null;

    // Normalize angle difference to [-PI, PI]
    const theta = Math.atan2(dy, dx);
    let diff = theta - arc.angle;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;

    const halfSpan = arc.span * 0.5;
    const clampedDiff = Math.max(-halfSpan, Math.min(halfSpan, diff));
    const closestAngle = arc.angle + clampedDiff;

    // Clamp radial distance to [innerR, outerR]
    const clampedR = Math.max(innerR, Math.min(outerR, dist));
    const cx = arc.cx + Math.cos(closestAngle) * clampedR;
    const cy = arc.cy + Math.sin(closestAngle) * clampedR;

    const cdx = ball.x - cx;
    const cdy = ball.y - cy;
    const cDist = Math.hypot(cdx, cdy);

    if (cDist >= ball.r) return null;

    let nx = 0;
    let ny = -1;
    if (cDist > 1e-4) {
      nx = cdx / cDist;
      ny = cdy / cDist;
    } else if (dist > 1e-4) {
      nx = dist > arc.r ? dx / dist : -dx / dist;
      ny = dist > arc.r ? dy / dist : -dy / dist;
    }

    const overlap = ball.r - cDist;
    ball.x += nx * overlap;
    ball.y += ny * overlap;

    const rx = cx - arc.cx;
    const ry = cy - arc.cy;
    const omega = arc.omega || 0;
    const svx = -omega * ry;
    const svy = omega * rx;

    const rvx = ball.vx - svx;
    const rvy = ball.vy - svy;
    const vn = rvx * nx + rvy * ny;

    if (vn < 0) {
      const rest = arc.restitution ?? 0.96;
      const j = -(1 + rest) * vn;
      ball.vx += nx * j;
      ball.vy += ny * j;
      return { cx, cy, impact: Math.abs(vn) };
    }
    return null;
  }
}
