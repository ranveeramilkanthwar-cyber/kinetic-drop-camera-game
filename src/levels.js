// Level definitions and dynamic obstacle kinematics.
// Logical playfield: 1280 x 720, center hole at (640, 360).

export const LEVELS = [
  {
    id: 1,
    name: "The Top Deflector",
    hint: "A roof shield blocks direct drops! Pinch to move your line under the ball and guide it into the center hole.",
    goalsRequired: 3,
    dropOffsetRange: 120,
    build: () => ({
      hole: { x: 640, y: 360, r: 46 },
      spawner: { x: 640, y: 54 },
      obstacles: [
        // Angled roof deflector right above the center hole
        { type: "bar", x: 565, y: 215, w: 175, h: 18, angle: -0.34, restitution: 0.96, flash: 0 },
        { type: "bar", x: 715, y: 215, w: 175, h: 18, angle: 0.34, restitution: 0.96, flash: 0 },
        // Lower side bumpers to keep action near center
        { type: "bumper", x: 370, y: 410, r: 26, restitution: 1.15, kick: 90, flash: 0 },
        { type: "bumper", x: 910, y: 410, r: 26, restitution: 1.15, kick: 90, flash: 0 },
      ],
    }),
  },
  {
    id: 2,
    name: "Avoiding Goalie Shield",
    hint: "The top blocker slides to intercept your ball! Curve or bounce around it into the center vortex.",
    goalsRequired: 3,
    dropOffsetRange: 160,
    build: () => ({
      hole: { x: 640, y: 360, r: 44 },
      spawner: { x: 640, y: 54 },
      obstacles: [
        // Active avoiding/guarding shield above center hole
        {
          type: "bar",
          x: 640,
          y: 235,
          baseX: 640,
          baseY: 235,
          w: 190,
          h: 18,
          angle: 0,
          restitution: 0.98,
          behavior: "intercept",
          rangeX: 165,
          speed: 320,
          flash: 0,
        },
        // Bottom patrol shield
        {
          type: "bar",
          x: 640,
          y: 485,
          baseX: 640,
          baseY: 485,
          w: 160,
          h: 16,
          angle: 0,
          restitution: 0.95,
          behavior: "patrol",
          ampX: 170,
          ampY: 0,
          freq: 1.4,
          phase: 0,
          flash: 0,
        },
        { type: "bumper", x: 290, y: 320, r: 28, restitution: 1.18, kick: 120, flash: 0 },
        { type: "bumper", x: 990, y: 320, r: 28, restitution: 1.18, kick: 120, flash: 0 },
      ],
    }),
  },
  {
    id: 3,
    name: "Orbiting Shields",
    hint: "Two curved shields orbit the center hole. Pinch & bounce through the rotating gaps!",
    goalsRequired: 4,
    dropOffsetRange: 180,
    build: () => ({
      hole: { x: 640, y: 360, r: 43 },
      spawner: { x: 640, y: 54 },
      obstacles: [
        {
          type: "arc",
          cx: 640,
          cy: 360,
          r: 112,
          thickness: 16,
          angle: 0,
          span: Math.PI * 0.62,
          omega: 1.35,
          restitution: 0.96,
          flash: 0,
        },
        {
          type: "arc",
          cx: 640,
          cy: 360,
          r: 112,
          thickness: 16,
          angle: Math.PI,
          span: Math.PI * 0.62,
          omega: 1.35,
          restitution: 0.96,
          flash: 0,
        },
        // Side angled deflectors
        { type: "bar", x: 255, y: 245, w: 150, h: 16, angle: 0.45, restitution: 0.95, flash: 0 },
        { type: "bar", x: 1025, y: 245, w: 150, h: 16, angle: -0.45, restitution: 0.95, flash: 0 },
      ],
    }),
  },
  {
    id: 4,
    name: "Twin Spinners",
    hint: "Spinning blades flank the hole while a patrolling deflector guards from above!",
    goalsRequired: 4,
    dropOffsetRange: 210,
    build: () => ({
      hole: { x: 640, y: 360, r: 42 },
      spawner: { x: 640, y: 54 },
      obstacles: [
        {
          type: "bar",
          x: 640,
          y: 210,
          baseX: 640,
          baseY: 210,
          w: 170,
          h: 16,
          angle: 0,
          behavior: "intercept",
          rangeX: 190,
          speed: 360,
          restitution: 0.98,
          flash: 0,
        },
        // Left & right rotating spinners
        { type: "spinner", x: 420, y: 360, w: 155, h: 15, angle: 0, omega: 2.1, restitution: 1.0, flash: 0 },
        { type: "spinner", x: 860, y: 360, w: 155, h: 15, angle: 1.57, omega: -2.1, restitution: 1.0, flash: 0 },
        { type: "bumper", x: 640, y: 515, r: 28, restitution: 1.22, kick: 150, flash: 0 },
      ],
    }),
  },
  {
    id: 5,
    name: "Laser Gauntlet",
    hint: "Avoid the red hazard bars! Show 2 hands for 2 lines and pinch to steer around the orbiting shield.",
    goalsRequired: 5,
    dropOffsetRange: 220,
    build: () => ({
      hole: { x: 640, y: 360, r: 41 },
      spawner: { x: 640, y: 54 },
      obstacles: [
        {
          type: "arc",
          cx: 640,
          cy: 360,
          r: 105,
          thickness: 16,
          angle: -Math.PI * 0.5,
          span: Math.PI * 0.95,
          omega: 1.65,
          restitution: 0.98,
          flash: 0,
        },
        {
          type: "bar",
          x: 640,
          y: 190,
          baseX: 640,
          baseY: 190,
          w: 165,
          h: 16,
          angle: 0,
          behavior: "patrol",
          ampX: 210,
          ampY: 0,
          freq: 1.9,
          phase: 0,
          restitution: 0.98,
          flash: 0,
        },
        // Red hazard bars in lower-side corners
        { type: "bar", x: 215, y: 520, w: 155, h: 16, angle: 0.26, hazard: true, flash: 0 },
        { type: "bar", x: 1065, y: 520, w: 155, h: 16, angle: -0.26, hazard: true, flash: 0 },
        { type: "bumper", x: 350, y: 285, r: 24, restitution: 1.2, kick: 130, flash: 0 },
        { type: "bumper", x: 930, y: 285, r: 24, restitution: 1.2, kick: 130, flash: 0 },
      ],
    }),
  },
  {
    id: 6,
    name: "Endless Vortex",
    hint: "Endless arcade challenge! Score as many goals as you can against rotating & avoiding obstacles.",
    goalsRequired: Infinity,
    dropOffsetRange: 260,
    build: () => ({
      hole: { x: 640, y: 360, r: 40 },
      spawner: { x: 640, y: 54 },
      obstacles: [
        {
          type: "arc",
          cx: 640,
          cy: 360,
          r: 108,
          thickness: 16,
          angle: 0,
          span: Math.PI * 0.65,
          omega: 1.85,
          restitution: 1.0,
          flash: 0,
        },
        {
          type: "arc",
          cx: 640,
          cy: 360,
          r: 108,
          thickness: 16,
          angle: Math.PI,
          span: Math.PI * 0.65,
          omega: 1.85,
          restitution: 1.0,
          flash: 0,
        },
        {
          type: "bar",
          x: 640,
          y: 195,
          baseX: 640,
          baseY: 195,
          w: 175,
          h: 16,
          angle: 0,
          behavior: "intercept",
          rangeX: 220,
          speed: 400,
          restitution: 1.0,
          flash: 0,
        },
        { type: "spinner", x: 340, y: 360, w: 135, h: 14, angle: 0, omega: 2.4, restitution: 1.0, flash: 0 },
        { type: "spinner", x: 940, y: 360, w: 135, h: 14, angle: 1.2, omega: -2.4, restitution: 1.0, flash: 0 },
        { type: "bumper", x: 640, y: 530, r: 26, restitution: 1.22, kick: 145, flash: 0 },
      ],
    }),
  },
];

export function updateLevelObstacles(levelState, elapsed, dt, ball) {
  for (const obs of levelState.obstacles) {
    if (obs.flash > 0) {
      obs.flash = Math.max(0, obs.flash - dt * 4.5);
    }

    if (obs.omega) {
      obs.angle = (obs.angle || 0) + obs.omega * dt;
    }

    if (obs.behavior === "patrol") {
      const prevX = obs.x;
      const prevY = obs.y;
      const t = elapsed * (obs.freq || 1.5) + (obs.phase || 0);
      obs.x = obs.baseX + Math.sin(t) * (obs.ampX || 0);
      obs.y = obs.baseY + Math.cos(t) * (obs.ampY || 0);
      obs.vx = dt > 0 ? (obs.x - prevX) / dt : 0;
      obs.vy = dt > 0 ? (obs.y - prevY) / dt : 0;
    } else if (obs.behavior === "intercept") {
      // Actively moves horizontally to stay between the ball and the center hole!
      const prevX = obs.x;
      const targetX = ball && ball.alive
        ? Math.max(
            obs.baseX - obs.rangeX,
            Math.min(obs.baseX + obs.rangeX, ball.x)
          )
        : obs.baseX + Math.sin(elapsed * 1.4) * (obs.rangeX * 0.6);

      const diff = targetX - obs.x;
      const maxStep = (obs.speed || 300) * dt;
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
