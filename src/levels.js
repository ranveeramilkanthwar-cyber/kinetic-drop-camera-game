// Level definitions, collectible stars & power-ups, and obstacle kinematics.
// Logical playfield: 1280 x 720, center hole at (640, 360).

function makePickups(coords) {
  return coords.map((c, idx) => ({
    id: idx,
    type: c.powerKind ? "power" : "star",
    powerKind: c.powerKind || null,
    x: c.x,
    y: c.y,
    baseY: c.y,
    r: c.powerKind ? 20 : 17,
    active: true,
    respawnTimer: 0,
    phase: idx * 1.4,
  }));
}

export const LEVELS = [
  {
    id: 1,
    name: "Warm-Up Bounce",
    hint: "The ball drops randomly from any side at the top! Use your arms, hands, and fingers to guide it into the center hole.",
    goalsRequired: 2,
    dropOffsetRange: 540,
    build: () => ({
      hole: { x: 640, y: 360, r: 58 },
      spawner: { x: 640, y: 54 },
      obstacles: [
        // Single friendly flat roof deflector above the center hole
        { type: "bar", x: 640, y: 210, w: 150, h: 16, angle: 0, restitution: 0.94, flash: 0 },
        // Side angled guide rails that bounce stray balls back toward the center
        { type: "bar", x: 240, y: 455, w: 140, h: 15, angle: 0.36, restitution: 0.96, flash: 0 },
        { type: "bar", x: 1040, y: 455, w: 140, h: 15, angle: -0.36, restitution: 0.96, flash: 0 },
        { type: "bumper", x: 400, y: 330, r: 24, restitution: 1.12, kick: 75, flash: 0 },
        { type: "bumper", x: 880, y: 330, r: 24, restitution: 1.12, kick: 75, flash: 0 },
      ],
      pickups: makePickups([
        { x: 470, y: 245 },
        { x: 810, y: 245 },
        { x: 640, y: 495, powerKind: "SUPER_BOUNCE" },
      ]),
    }),
  },
  {
    id: 2,
    name: "Side-Step Shield",
    hint: "The orange shield slowly slides to guard the top! Catch side drops with your arms & fingers and bank into the center hole.",
    goalsRequired: 3,
    dropOffsetRange: 540,
    build: () => ({
      hole: { x: 640, y: 360, r: 55 },
      spawner: { x: 640, y: 54 },
      obstacles: [
        // Slower, narrower avoiding/guarding shield above center hole
        {
          type: "bar",
          x: 640,
          y: 225,
          baseX: 640,
          baseY: 225,
          w: 155,
          h: 16,
          angle: 0,
          restitution: 0.96,
          behavior: "intercept",
          rangeX: 145,
          speed: 195,
          flash: 0,
        },
        // Friendly side bumpers
        { type: "bumper", x: 310, y: 345, r: 26, restitution: 1.15, kick: 95, flash: 0 },
        { type: "bumper", x: 970, y: 345, r: 26, restitution: 1.15, kick: 95, flash: 0 },
      ],
      pickups: makePickups([
        { x: 425, y: 240 },
        { x: 855, y: 240 },
        { x: 640, y: 510, powerKind: "MEGA_VORTEX" },
      ]),
    }),
  },
  {
    id: 3,
    name: "Orbiting Gate",
    hint: "Two gentle shields orbit the center hole with wide openings. Time your arm or hand bounce through the gap!",
    goalsRequired: 3,
    dropOffsetRange: 540,
    build: () => ({
      hole: { x: 640, y: 360, r: 53 },
      spawner: { x: 640, y: 54 },
      obstacles: [
        {
          type: "arc",
          cx: 640,
          cy: 360,
          r: 122,
          thickness: 15,
          angle: 0,
          span: Math.PI * 0.42,
          omega: 0.85,
          restitution: 0.95,
          flash: 0,
        },
        {
          type: "arc",
          cx: 640,
          cy: 360,
          r: 122,
          thickness: 15,
          angle: Math.PI,
          span: Math.PI * 0.42,
          omega: 0.85,
          restitution: 0.95,
          flash: 0,
        },
        { type: "bar", x: 250, y: 265, w: 135, h: 15, angle: 0.42, restitution: 0.95, flash: 0 },
        { type: "bar", x: 1030, y: 265, w: 135, h: 15, angle: -0.42, restitution: 0.95, flash: 0 },
      ],
      pickups: makePickups([
        { x: 380, y: 390 },
        { x: 900, y: 390 },
        { x: 640, y: 170, powerKind: "SLOW_TIME" },
      ]),
    }),
  },
  {
    id: 4,
    name: "Pinball Boost",
    hint: "Use the glowing bumpers and slow spinner to ricochet random top drops into the center vortex!",
    goalsRequired: 3,
    dropOffsetRange: 540,
    build: () => ({
      hole: { x: 640, y: 360, r: 51 },
      spawner: { x: 640, y: 54 },
      obstacles: [
        {
          type: "bar",
          x: 640,
          y: 205,
          baseX: 640,
          baseY: 205,
          w: 150,
          h: 15,
          angle: 0,
          behavior: "patrol",
          ampX: 165,
          ampY: 0,
          freq: 1.25,
          phase: 0,
          restitution: 0.96,
          flash: 0,
        },
        { type: "spinner", x: 405, y: 360, w: 130, h: 14, angle: 0, omega: 1.35, restitution: 0.98, flash: 0 },
        { type: "spinner", x: 875, y: 360, w: 130, h: 14, angle: 1.57, omega: -1.35, restitution: 0.98, flash: 0 },
        { type: "bumper", x: 640, y: 515, r: 26, restitution: 1.18, kick: 125, flash: 0 },
      ],
      pickups: makePickups([
        { x: 270, y: 245 },
        { x: 1010, y: 245 },
        { x: 510, y: 485, powerKind: "SUPER_BOUNCE" },
        { x: 770, y: 485, powerKind: "MEGA_VORTEX" },
      ]),
    }),
  },
  {
    id: 5,
    name: "Laser Dodge",
    hint: "Keep the ball away from the red corner lasers! Team up with friends or use both arms & hands to steer.",
    goalsRequired: 4,
    dropOffsetRange: 540,
    build: () => ({
      hole: { x: 640, y: 360, r: 50 },
      spawner: { x: 640, y: 54 },
      obstacles: [
        {
          type: "arc",
          cx: 640,
          cy: 360,
          r: 118,
          thickness: 15,
          angle: -Math.PI * 0.5,
          span: Math.PI * 0.65,
          omega: 1.05,
          restitution: 0.96,
          flash: 0,
        },
        {
          type: "bar",
          x: 640,
          y: 190,
          baseX: 640,
          baseY: 190,
          w: 150,
          h: 15,
          angle: 0,
          behavior: "intercept",
          rangeX: 170,
          speed: 225,
          restitution: 0.96,
          flash: 0,
        },
        // Compact corner laser hazards
        { type: "bar", x: 160, y: 545, w: 120, h: 14, angle: 0.28, hazard: true, flash: 0 },
        { type: "bar", x: 1120, y: 545, w: 120, h: 14, angle: -0.28, hazard: true, flash: 0 },
        { type: "bumper", x: 340, y: 300, r: 24, restitution: 1.15, kick: 100, flash: 0 },
        { type: "bumper", x: 940, y: 300, r: 24, restitution: 1.15, kick: 100, flash: 0 },
      ],
      pickups: makePickups([
        { x: 465, y: 215 },
        { x: 815, y: 215 },
        { x: 640, y: 515, powerKind: "SLOW_TIME" },
      ]),
    }),
  },
  {
    id: 6,
    name: "Endless Vortex",
    hint: "Endless arcade mode! Balls drop anywhere across the top—collect stars & power-ups and build huge streaks.",
    goalsRequired: Infinity,
    dropOffsetRange: 540,
    build: () => ({
      hole: { x: 640, y: 360, r: 49 },
      spawner: { x: 640, y: 54 },
      obstacles: [
        {
          type: "arc",
          cx: 640,
          cy: 360,
          r: 118,
          thickness: 15,
          angle: 0,
          span: Math.PI * 0.48,
          omega: 1.15,
          restitution: 0.98,
          flash: 0,
        },
        {
          type: "arc",
          cx: 640,
          cy: 360,
          r: 118,
          thickness: 15,
          angle: Math.PI,
          span: Math.PI * 0.48,
          omega: 1.15,
          restitution: 0.98,
          flash: 0,
        },
        {
          type: "bar",
          x: 640,
          y: 195,
          baseX: 640,
          baseY: 195,
          w: 155,
          h: 15,
          angle: 0,
          behavior: "intercept",
          rangeX: 185,
          speed: 240,
          restitution: 0.98,
          flash: 0,
        },
        { type: "spinner", x: 350, y: 365, w: 125, h: 14, angle: 0, omega: 1.5, restitution: 0.98, flash: 0 },
        { type: "spinner", x: 930, y: 365, w: 125, h: 14, angle: 1.2, omega: -1.5, restitution: 0.98, flash: 0 },
        { type: "bumper", x: 640, y: 525, r: 26, restitution: 1.18, kick: 125, flash: 0 },
      ],
      pickups: makePickups([
        { x: 465, y: 240 },
        { x: 815, y: 240 },
        { x: 255, y: 455, powerKind: "SUPER_BOUNCE" },
        { x: 1025, y: 455, powerKind: "MEGA_VORTEX" },
      ]),
    }),
  },
];

export function updateLevelObstacles(levelState, elapsed, dt, ball, timeScale = 1.0) {
  const scaledDt = dt * timeScale;

  // Float & respawn collectible stars/power-ups
  for (const item of levelState.pickups || []) {
    if (!item.active) {
      item.respawnTimer -= dt;
      if (item.respawnTimer <= 0) {
        item.active = true;
      }
    } else {
      item.y = item.baseY + Math.sin(elapsed * 2.6 + item.phase) * 7;
    }
  }

  for (const obs of levelState.obstacles) {
    if (obs.flash > 0) {
      obs.flash = Math.max(0, obs.flash - dt * 4.5);
    }

    if (obs.omega) {
      obs.angle = (obs.angle || 0) + obs.omega * scaledDt;
    }

    if (obs.behavior === "patrol") {
      const prevX = obs.x;
      const prevY = obs.y;
      const t = elapsed * (obs.freq || 1.3) + (obs.phase || 0);
      obs.x = obs.baseX + Math.sin(t) * (obs.ampX || 0);
      obs.y = obs.baseY + Math.cos(t) * (obs.ampY || 0);
      obs.vx = scaledDt > 0 ? (obs.x - prevX) / dt : 0;
      obs.vy = scaledDt > 0 ? (obs.y - prevY) / dt : 0;
    } else if (obs.behavior === "intercept") {
      const prevX = obs.x;
      const targetX = ball && ball.alive
        ? Math.max(
            obs.baseX - obs.rangeX,
            Math.min(obs.baseX + obs.rangeX, ball.x)
          )
        : obs.baseX + Math.sin(elapsed * 1.2) * (obs.rangeX * 0.6);

      const diff = targetX - obs.x;
      const maxStep = (obs.speed || 200) * scaledDt;
      if (Math.abs(diff) <= maxStep) {
        obs.x = targetX;
      } else {
        obs.x += Math.sign(diff) * maxStep;
      }
      obs.vx = dt > 0 ? (obs.x - prevX) / dt : 0;
      obs.vy = 0;
    }
  }
}
