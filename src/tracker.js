// High-speed real-time pinch-controlled paddle line tracker.
// Shows 1 kinetic line when 1 hand is visible, and 2 lines when 2 hands are visible.
// Pinching (thumb tip + index tip) grabs and moves that hand's line in real time;
// releasing the pinch parks the line at its current position until pinched again.

const TASKS_VISION_URL =
  "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.21/vision_bundle.mjs";
const WASM_BASE_URL =
  "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.21/wasm";
const HAND_MODEL_URL =
  "https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/latest/hand_landmarker.task";

function createPaddleSlot(id) {
  return {
    id,
    active: false,
    initialized: false,
    lastSeen: 0,
    x: 640,
    y: 500,
    angle: 0,
    prevX: 640,
    prevY: 500,
    prevAngle: 0,
    vx: 0,
    vy: 0,
    omega: 0,
    pinching: false,
    pinchX: 640,
    pinchY: 500,
    thumb: { x: 640, y: 500 },
    index: { x: 640, y: 500 },
  };
}

export class MotionTracker {
  constructor() {
    this.mode = "camera"; // "camera" | "mouse"
    this.responsiveness = "realtime"; // "realtime" | "balanced" | "smooth"
    this.angleMode = "tilt"; // "tilt" | "flat"
    this.mirror = true;
    this.lineRadius = 11;
    this.lineLength = 185;

    this.video = null;
    this.stream = null;
    this.handLandmarker = null;
    this.ready = false;
    this.lastVideoTime = -1;

    this.paddles = [createPaddleSlot(0), createPaddleSlot(1)];
    this.segments = [];
    this.handIndicators = []; // { thumb, index, pinchX, pinchY, pinching, paddleX, paddleY }
    this.gestures = [];
    this.primaryGestureLabel = "Show 1 or 2 Hands";

    // Mouse / Touch practice state
    this.pointer = {
      x: 640,
      y: 520,
      prevX: 640,
      prevY: 520,
      vx: 0,
      vy: 0,
      angle: 0,
      downLeft: false,
      downRight: false,
      active: false,
    };
  }

  async initCamera(videoEl, onStatus) {
    this.video = videoEl;

    onStatus?.("Requesting webcam access…");
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      throw new Error("Webcam API is unavailable in this browser.");
    }

    this.stream = await navigator.mediaDevices.getUserMedia({
      video: {
        width: { ideal: 640 },
        height: { ideal: 360 },
        frameRate: { ideal: 60, min: 30 },
        facingMode: "user",
      },
      audio: false,
    });

    this.video.srcObject = this.stream;
    await new Promise((resolve) => {
      if (this.video.readyState >= 2) resolve();
      else this.video.onloadedmetadata = () => resolve();
    });
    await this.video.play();

    if (!this.handLandmarker) {
      onStatus?.("Loading fast pinch-line tracking model…");
      const visionModule = await import(TASKS_VISION_URL);
      const { FilesetResolver, HandLandmarker } = visionModule;
      const vision = await FilesetResolver.forVisionTasks(WASM_BASE_URL);

      const createHand = async (delegate) =>
        HandLandmarker.createFromOptions(vision, {
          baseOptions: { modelAssetPath: HAND_MODEL_URL, delegate },
          runningMode: "VIDEO",
          numHands: 2,
          minHandDetectionConfidence: 0.35,
          minHandPresenceConfidence: 0.35,
          minTrackingConfidence: 0.3,
        });

      try {
        this.handLandmarker = await createHand("GPU");
      } catch {
        this.handLandmarker = await createHand("CPU");
      }
    }

    this.ready = true;
    this.mode = "camera";
    this.lastVideoTime = -1;
    this._resetSlots();
  }

  _resetSlots() {
    this.paddles = [createPaddleSlot(0), createPaddleSlot(1)];
    this.segments = [];
    this.handIndicators = [];
    this.gestures = [];
  }

  stopCamera() {
    if (this.stream) {
      for (const track of this.stream.getTracks()) {
        track.stop();
      }
      this.stream = null;
    }
    if (this.video) {
      this.video.srcObject = null;
    }
    this.ready = false;
  }

  setMode(mode) {
    this.mode = mode;
    this._resetSlots();
    this.primaryGestureLabel =
      mode === "mouse" ? "Click & Drag Line" : "Show 1 or 2 Hands";
  }

  bindPointerEvents(canvas, stageWidth, stageHeight) {
    const toStage = (clientX, clientY) => {
      const rect = canvas.getBoundingClientRect();
      return {
        x: ((clientX - rect.left) / rect.width) * stageWidth,
        y: ((clientY - rect.top) / rect.height) * stageHeight,
      };
    };

    canvas.addEventListener("pointermove", (e) => {
      const p = toStage(e.clientX, e.clientY);
      this.pointer.x = p.x;
      this.pointer.y = p.y;
      this.pointer.active = true;
    });

    canvas.addEventListener("pointerdown", (e) => {
      const p = toStage(e.clientX, e.clientY);
      this.pointer.x = p.x;
      this.pointer.y = p.y;
      this.pointer.active = true;
      if (e.button === 2) this.pointer.downRight = true;
      else this.pointer.downLeft = true;
    });

    window.addEventListener("pointerup", (e) => {
      if (e.button === 2) this.pointer.downRight = false;
      else this.pointer.downLeft = false;
    });

    canvas.addEventListener("contextmenu", (e) => {
      if (this.mode === "mouse") e.preventDefault();
    });

    canvas.addEventListener(
      "wheel",
      (e) => {
        if (this.mode !== "mouse") return;
        e.preventDefault();
        this.pointer.angle = Math.max(
          -1.05,
          Math.min(1.05, this.pointer.angle + e.deltaY * 0.0012)
        );
      },
      { passive: false }
    );
  }

  getVideoDrawRect(stageW, stageH) {
    if (!this.video || !this.video.videoWidth || !this.video.videoHeight) {
      return { x: 0, y: 0, w: stageW, h: stageH };
    }
    const vw = this.video.videoWidth;
    const vh = this.video.videoHeight;
    const scale = Math.max(stageW / vw, stageH / vh);
    const w = vw * scale;
    const h = vh * scale;
    return {
      x: (stageW - w) * 0.5,
      y: (stageH - h) * 0.5,
      w,
      h,
    };
  }

  _extractHandData(landmarks, drawRect) {
    const mapPoint = (lm) => {
      const nx = this.mirror ? 1 - lm.x : lm.x;
      return {
        x: drawRect.x + nx * drawRect.w,
        y: drawRect.y + lm.y * drawRect.h,
      };
    };

    const wrist = mapPoint(landmarks[0]);
    const thumb = mapPoint(landmarks[4]);
    const indexMcp = mapPoint(landmarks[5]);
    const index = mapPoint(landmarks[8]);
    const middleMcp = mapPoint(landmarks[9]);
    const pinkyMcp = mapPoint(landmarks[17]);

    const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
    const palmSize = Math.max(
      24,
      dist(wrist, middleMcp),
      dist(indexMcp, pinkyMcp)
    );
    const pinchDist = dist(thumb, index);

    // Knuckle bar vector (index MCP -> pinky MCP) normalized to [-PI/2, PI/2]
    let kdx = pinkyMcp.x - indexMcp.x;
    let kdy = pinkyMcp.y - indexMcp.y;
    if (kdx < 0) {
      kdx = -kdx;
      kdy = -kdy;
    }
    let tiltAngle = Math.atan2(kdy, Math.max(1e-3, kdx));
    tiltAngle = Math.max(-1.05, Math.min(1.05, tiltAngle));

    return {
      thumb,
      index,
      pinchX: (thumb.x + index.x) * 0.5,
      pinchY: (thumb.y + index.y) * 0.5,
      pinchRatio: pinchDist / palmSize,
      tiltAngle,
    };
  }

  _assignHandsToSlots(handInfos) {
    if (handInfos.length === 0) return [];

    if (handInfos.length === 1) {
      const h = handInfos[0];
      const s0 = this.paddles[0];
      const s1 = this.paddles[1];

      if (s0.active && !s1.active) return [{ slot: s0, hand: h }];
      if (s1.active && !s0.active) return [{ slot: s1, hand: h }];
      if (s0.active && s1.active) {
        const d0 = Math.hypot(h.pinchX - s0.pinchX, h.pinchY - s0.pinchY);
        const d1 = Math.hypot(h.pinchX - s1.pinchX, h.pinchY - s1.pinchY);
        return [{ slot: d0 <= d1 ? s0 : s1, hand: h }];
      }
      return [{ slot: s0, hand: h }];
    }

    // 2 hands: minimize total movement distance between slots and detected hands
    const [h0, h1] = handInfos;
    const s0 = this.paddles[0];
    const s1 = this.paddles[1];

    if (!s0.active && !s1.active) {
      // Initial order: left hand -> slot 0, right hand -> slot 1
      return h0.pinchX <= h1.pinchX
        ? [
            { slot: s0, hand: h0 },
            { slot: s1, hand: h1 },
          ]
        : [
            { slot: s0, hand: h1 },
            { slot: s1, hand: h0 },
          ];
    }

    const costA =
      Math.hypot(h0.pinchX - s0.pinchX, h0.pinchY - s0.pinchY) +
      Math.hypot(h1.pinchX - s1.pinchX, h1.pinchY - s1.pinchY);
    const costB =
      Math.hypot(h0.pinchX - s1.pinchX, h0.pinchY - s1.pinchY) +
      Math.hypot(h1.pinchX - s0.pinchX, h1.pinchY - s0.pinchY);

    return costA <= costB
      ? [
          { slot: s0, hand: h0 },
          { slot: s1, hand: h1 },
        ]
      : [
          { slot: s0, hand: h1 },
          { slot: s1, hand: h0 },
        ];
  }

  _updateSlotFromHand(slot, hand, now) {
    const firstActivation = !slot.active || !slot.initialized;

    // Hysteresis pinch detection: easy to enter, steady while moving fast
    const wasPinching = slot.pinching;
    const isPinching = wasPinching
      ? hand.pinchRatio < 0.62
      : hand.pinchRatio < 0.45;

    const frameDt = slot.lastSeen
      ? Math.max(1 / 120, Math.min(0.1, (now - slot.lastSeen) / 1000))
      : 1 / 60;

    slot.active = true;
    slot.initialized = true;
    slot.lastSeen = now;
    slot.thumb = hand.thumb;
    slot.index = hand.index;
    slot.pinchX = hand.pinchX;
    slot.pinchY = hand.pinchY;
    slot.pinching = isPinching;

    if (firstActivation) {
      // Spawn the line right at the hand when first shown
      slot.x = hand.pinchX;
      slot.y = hand.pinchY;
      slot.angle = this.angleMode === "flat" ? 0 : hand.tiltAngle;
      slot.prevX = slot.x;
      slot.prevY = slot.y;
      slot.prevAngle = slot.angle;
      slot.vx = 0;
      slot.vy = 0;
      slot.omega = 0;
      return;
    }

    if (isPinching) {
      const dx = hand.pinchX - slot.x;
      const dy = hand.pinchY - slot.y;
      const dist = Math.hypot(dx, dy);

      let alpha = 1.0;
      if (this.responsiveness === "realtime") {
        alpha = dist < 2.2 ? 0.68 : 1.0;
      } else if (this.responsiveness === "balanced") {
        alpha = Math.min(0.96, Math.max(0.55, dist / 12));
      } else {
        alpha = Math.min(0.86, Math.max(0.35, dist / 22));
      }

      // On fresh pinch grab, snap cleanly without creating a huge velocity spike
      const nx = !wasPinching ? hand.pinchX : slot.x + dx * alpha;
      const ny = !wasPinching ? hand.pinchY : slot.y + dy * alpha;

      const targetAngle = this.angleMode === "flat" ? 0 : hand.tiltAngle;
      const dAngle = targetAngle - slot.angle;
      const nextAngle = !wasPinching
        ? targetAngle
        : slot.angle + dAngle * (this.responsiveness === "realtime" ? 0.85 : 0.55);

      if (!wasPinching) {
        slot.prevX = nx;
        slot.prevY = ny;
        slot.prevAngle = nextAngle;
        slot.vx = 0;
        slot.vy = 0;
        slot.omega = 0;
      } else {
        slot.prevX = slot.x;
        slot.prevY = slot.y;
        slot.prevAngle = slot.angle;
        const instVx = (nx - slot.x) / frameDt;
        const instVy = (ny - slot.y) / frameDt;
        const maxVel = 2400;
        slot.vx = Math.max(-maxVel, Math.min(maxVel, slot.vx * 0.2 + instVx * 0.8));
        slot.vy = Math.max(-maxVel, Math.min(maxVel, slot.vy * 0.2 + instVy * 0.8));
        slot.omega = Math.max(-8, Math.min(8, (nextAngle - slot.angle) / frameDt));
      }

      slot.x = nx;
      slot.y = ny;
      slot.angle = nextAngle;
    } else {
      // Unpinched: line stays parked/locked in place until pinched again
      slot.prevX = slot.x;
      slot.prevY = slot.y;
      slot.prevAngle = slot.angle;
      slot.vx = 0;
      slot.vy = 0;
      slot.omega = 0;
    }
  }

  _rebuildSegmentsFromSlots(now) {
    const newSegments = [];
    const newIndicators = [];
    const halfLen = this.lineLength * 0.5;
    let activeCount = 0;
    let movingCount = 0;

    for (const slot of this.paddles) {
      // Brief 260ms grace window prevents 1-frame flicker from hiding the line
      if (!slot.active || now - slot.lastSeen > 260) {
        slot.active = false;
        slot.pinching = false;
        continue;
      }

      activeCount += 1;
      if (slot.pinching) movingCount += 1;

      const dx = Math.cos(slot.angle) * halfLen;
      const dy = Math.sin(slot.angle) * halfLen;
      const pdx = Math.cos(slot.prevAngle) * halfLen;
      const pdy = Math.sin(slot.prevAngle) * halfLen;

      // Tangential endpoint velocity from line rotation
      const vx1 = slot.vx - slot.omega * -dy;
      const vy1 = slot.vy + slot.omega * -dx;
      const vx2 = slot.vx - slot.omega * dy;
      const vy2 = slot.vy + slot.omega * dx;

      newSegments.push({
        id: slot.id,
        x1: slot.x - dx,
        y1: slot.y - dy,
        x2: slot.x + dx,
        y2: slot.y + dy,
        prevX1: slot.prevX - pdx,
        prevY1: slot.prevY - pdy,
        prevX2: slot.prevX + pdx,
        prevY2: slot.prevY + pdy,
        vx1,
        vy1,
        vx2,
        vy2,
        cx: slot.x,
        cy: slot.y,
        radius: this.lineRadius,
        restitution: slot.pinching ? 1.05 : 0.94,
        pinching: slot.pinching,
        kind: "paddle",
      });

      newIndicators.push({
        id: slot.id,
        thumb: slot.thumb,
        index: slot.index,
        pinchX: slot.pinchX,
        pinchY: slot.pinchY,
        pinching: slot.pinching,
        paddleX: slot.x,
        paddleY: slot.y,
      });
    }

    this.segments = newSegments;
    this.handIndicators = newIndicators;
    this.gestures = [];

    if (activeCount === 0) {
      this.primaryGestureLabel = "Show 1 or 2 Hands";
    } else if (movingCount > 0) {
      this.primaryGestureLabel = `${activeCount} ${
        activeCount === 1 ? "Line" : "Lines"
      } • Moving (${movingCount} Pinched)`;
    } else {
      this.primaryGestureLabel = `${activeCount} ${
        activeCount === 1 ? "Line" : "Lines"
      } • Pinch to Move`;
    }
  }

  update(dt, stageW, stageH) {
    if (this.mode === "mouse") {
      this._updateMouse(dt);
      return;
    }

    if (!this.ready || !this.video || this.video.readyState < 2 || !this.handLandmarker) {
      this.segments = [];
      this.handIndicators = [];
      return;
    }

    const now = performance.now();
    if (this.video.currentTime === this.lastVideoTime) {
      // Between webcam frames, keep segments steady at current pose (no phantom sweep)
      for (const slot of this.paddles) {
        slot.prevX = slot.x;
        slot.prevY = slot.y;
        slot.prevAngle = slot.angle;
      }
      this._rebuildSegmentsFromSlots(now);
      return;
    }
    this.lastVideoTime = this.video.currentTime;

    const drawRect = this.getVideoDrawRect(stageW, stageH);
    const handRes = this.handLandmarker.detectForVideo(this.video, now);
    const hands = handRes?.landmarks || [];

    const handInfos = hands.slice(0, 2).map((lm) => this._extractHandData(lm, drawRect));
    const assignments = this._assignHandsToSlots(handInfos);
    const updatedIds = new Set();

    for (const { slot, hand } of assignments) {
      this._updateSlotFromHand(slot, hand, now);
      updatedIds.add(slot.id);
    }

    // Immediately deactivate unseen slots once grace window expires
    for (const slot of this.paddles) {
      if (!updatedIds.has(slot.id) && now - slot.lastSeen > 260) {
        slot.active = false;
        slot.pinching = false;
      }
    }

    this._rebuildSegmentsFromSlots(now);
  }

  _updateMouse(dt) {
    const safeDt = Math.max(dt, 1 / 120);
    const slot = this.paddles[0];
    slot.active = true;
    const prevX = slot.x;
    const prevY = slot.y;
    const prevAngle = slot.angle;

    const grabbing = this.pointer.downLeft || this.pointer.active;
    if (this.pointer.downLeft) {
      const rawVx = (this.pointer.x - this.pointer.prevX) / safeDt;
      const rawVy = (this.pointer.y - this.pointer.prevY) / safeDt;
      slot.vx = Math.max(-1800, Math.min(1800, slot.vx * 0.3 + rawVx * 0.7));
      slot.vy = Math.max(-1800, Math.min(1800, slot.vy * 0.3 + rawVy * 0.7));
      slot.x = this.pointer.x;
      slot.y = this.pointer.y;
      slot.pinching = true;
    } else if (!this.pointer.active) {
      slot.x = 640;
      slot.y = 520;
      slot.vx = 0;
      slot.vy = 0;
      slot.pinching = false;
    } else {
      // Allow moving freely on hover or clicking to move in mouse mode
      const rawVx = (this.pointer.x - this.pointer.prevX) / safeDt;
      const rawVy = (this.pointer.y - this.pointer.prevY) / safeDt;
      slot.vx = Math.max(-1800, Math.min(1800, slot.vx * 0.3 + rawVx * 0.7));
      slot.vy = Math.max(-1800, Math.min(1800, slot.vy * 0.3 + rawVy * 0.7));
      slot.x = this.pointer.x;
      slot.y = this.pointer.y;
      slot.pinching = grabbing;
    }

    this.pointer.prevX = this.pointer.x;
    this.pointer.prevY = this.pointer.y;

    const autoTilt = Math.max(-0.35, Math.min(0.35, slot.vx * 0.00025));
    const angle = this.pointer.angle + autoTilt;
    slot.angle = angle;
    const halfLen = this.lineLength * 0.5;
    const dx = Math.cos(angle) * halfLen;
    const dy = Math.sin(angle) * halfLen;
    const pdx = Math.cos(prevAngle) * halfLen;
    const pdy = Math.sin(prevAngle) * halfLen;

    this.segments = [
      {
        id: 0,
        x1: slot.x - dx,
        y1: slot.y - dy,
        x2: slot.x + dx,
        y2: slot.y + dy,
        prevX1: prevX - pdx,
        prevY1: prevY - pdy,
        prevX2: prevX + pdx,
        prevY2: prevY + pdy,
        vx1: slot.vx,
        vy1: slot.vy,
        vx2: slot.vx,
        vy2: slot.vy,
        cx: slot.x,
        cy: slot.y,
        radius: this.lineRadius,
        restitution: this.pointer.downLeft ? 1.15 : 0.96,
        pinching: this.pointer.downLeft,
        kind: "paddle",
      },
    ];
    this.handIndicators = [];
    this.gestures = [];
    this.primaryGestureLabel = "1 Line • Mouse Active (Scroll to Tilt)";
  }
}
