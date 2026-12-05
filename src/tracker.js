// High-speed real-time multi-person Arm + Hand + Finger tracker
// with One-Euro low-latency filtering and Duo/Group capacity modes.

const TASKS_VISION_URL =
  "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.21/vision_bundle.mjs";
const WASM_BASE_URL =
  "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.21/wasm";
const HAND_MODEL_URL =
  "https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/latest/hand_landmarker.task";
const POSE_MODEL_URL =
  "https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/latest/pose_landmarker_lite.task";

const ARM_CHAINS = [
  [11, 13, 15], // Left shoulder -> elbow -> wrist
  [12, 14, 16], // Right shoulder -> elbow -> wrist
  [15, 19],     // Left wrist -> index knuckle
  [15, 17],     // Left wrist -> pinky knuckle
  [16, 20],     // Right wrist -> index knuckle
  [16, 18],     // Right wrist -> pinky knuckle
];

const HAND_FINGER_CHAINS = [
  [0, 1, 2, 3, 4],     // Thumb
  [0, 5, 6, 7, 8],     // Index
  [0, 9, 10, 11, 12],  // Middle
  [0, 13, 14, 15, 16], // Ring
  [0, 17, 18, 19, 20], // Pinky
  [5, 9, 13, 17],      // Palm knuckles bridge
  [1, 5],              // Thumb-index web
];

const PALM_POLY_IDS = [0, 1, 5, 9, 13, 17];

const PLAYER_COLORS = [
  "#38f2ff", // Cyan
  "#3df59e", // Emerald
  "#ff4fd8", // Magenta
  "#ffd166", // Gold
  "#a78bfa", // Violet
  "#ff9f1c", // Amber
];

function lowPassAlpha(cutoff, dt) {
  const tau = 1.0 / (2 * Math.PI * cutoff);
  return 1.0 / (1.0 + tau / Math.max(dt, 1 / 240));
}

export class MotionTracker {
  constructor() {
    this.mode = "camera"; // "camera" | "mouse"
    this.trackingMode = "both"; // "both" | "hands" | "arms"
    this.responsiveness = "realtime"; // "realtime" | "balanced" | "smooth"
    this.capacityMode = "duo"; // "duo" (2 poses, 4 hands - fastest) | "group" (4 poses, 6 hands)
    this.mirror = true;
    this.lineRadius = 11;
    this.superBounce = false;

    this.video = null;
    this.stream = null;
    this.vision = null;
    this.HandLandmarkerCls = null;
    this.PoseLandmarkerCls = null;
    this.handLandmarker = null;
    this.poseLandmarker = null;
    this.ready = false;
    this.lastVideoTime = -1;
    this.lastInferenceMs = 0;

    this.smoothedPoints = new Map();
    this.poseSlotCentroids = new Map();
    this.handSlotCentroids = new Map();
    this.segments = [];
    this.joints = [];
    this.palmPolys = [];
    this.gestures = [];
    this.primaryGestureLabel = "Show Arms & Hands";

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
      active: false,
    };
  }

  async _createModels() {
    const numHands = this.capacityMode === "group" ? 6 : 4;
    const numPoses = this.capacityMode === "group" ? 4 : 2;

    const createHand = async (delegate) =>
      this.HandLandmarkerCls.createFromOptions(this.vision, {
        baseOptions: { modelAssetPath: HAND_MODEL_URL, delegate },
        runningMode: "VIDEO",
        numHands,
        minHandDetectionConfidence: 0.38,
        minHandPresenceConfidence: 0.38,
        minTrackingConfidence: 0.35,
      });

    const createPose = async (delegate) =>
      this.PoseLandmarkerCls.createFromOptions(this.vision, {
        baseOptions: { modelAssetPath: POSE_MODEL_URL, delegate },
        runningMode: "VIDEO",
        numPoses,
        minPoseDetectionConfidence: 0.42,
        minPosePresenceConfidence: 0.42,
        minTrackingConfidence: 0.38,
      });

    try {
      [this.handLandmarker, this.poseLandmarker] = await Promise.all([
        createHand("GPU"),
        createPose("GPU"),
      ]);
    } catch {
      [this.handLandmarker, this.poseLandmarker] = await Promise.all([
        createHand("CPU"),
        createPose("CPU"),
      ]);
    }
  }

  async setCapacityMode(mode) {
    if (this.capacityMode === mode) return;
    this.capacityMode = mode;
    if (this.vision && this.HandLandmarkerCls && this.PoseLandmarkerCls) {
      this.handLandmarker?.close?.();
      this.poseLandmarker?.close?.();
      this.handLandmarker = null;
      this.poseLandmarker = null;
      await this._createModels();
      this._clearTrackingState();
    }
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

    if (!this.vision) {
      onStatus?.("Loading fast real-time vision models…");
      const visionModule = await import(TASKS_VISION_URL);
      this.HandLandmarkerCls = visionModule.HandLandmarker;
      this.PoseLandmarkerCls = visionModule.PoseLandmarker;
      this.vision = await visionModule.FilesetResolver.forVisionTasks(WASM_BASE_URL);
    }

    if (!this.handLandmarker || !this.poseLandmarker) {
      await this._createModels();
    }

    this.ready = true;
    this.mode = "camera";
    this.lastVideoTime = -1;
    this._clearTrackingState();
  }

  _clearTrackingState() {
    this.smoothedPoints.clear();
    this.poseSlotCentroids.clear();
    this.handSlotCentroids.clear();
    this.segments = [];
    this.joints = [];
    this.palmPolys = [];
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
    this._clearTrackingState();
    this.primaryGestureLabel =
      mode === "mouse" ? "Mouse Paddle Active" : "Show Arms & Hands";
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
      if (e.button === 0) this.pointer.downLeft = true;
    });

    window.addEventListener("pointerup", (e) => {
      if (e.button === 0) this.pointer.downLeft = false;
    });

    canvas.addEventListener(
      "wheel",
      (e) => {
        if (this.mode !== "mouse") return;
        e.preventDefault();
        this.pointer.angle = Math.max(
          -0.95,
          Math.min(0.95, this.pointer.angle + e.deltaY * 0.0012)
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

  _matchToSlots(centroids, slotMap, maxSlots, now) {
    for (const [id, entry] of slotMap.entries()) {
      if (now - entry.lastSeen > 450) slotMap.delete(id);
    }

    const usedSlots = new Set();
    const assigned = new Array(centroids.length).fill(-1);
    const pairs = [];

    for (let i = 0; i < centroids.length; i++) {
      for (const [slotId, entry] of slotMap.entries()) {
        const d = Math.hypot(centroids[i].x - entry.x, centroids[i].y - entry.y);
        if (d < 240) pairs.push({ i, slotId, d });
      }
    }
    pairs.sort((a, b) => a.d - b.d);

    for (const p of pairs) {
      if (assigned[p.i] !== -1 || usedSlots.has(p.slotId)) continue;
      assigned[p.i] = p.slotId;
      usedSlots.add(p.slotId);
    }

    for (let i = 0; i < centroids.length; i++) {
      if (assigned[i] !== -1) continue;
      for (let s = 0; s < maxSlots; s++) {
        if (!usedSlots.has(s)) {
          assigned[i] = s;
          usedSlots.add(s);
          break;
        }
      }
      if (assigned[i] === -1) assigned[i] = i % maxSlots;
    }

    for (let i = 0; i < centroids.length; i++) {
      slotMap.set(assigned[i], {
        x: centroids[i].x,
        y: centroids[i].y,
        lastSeen: now,
      });
    }

    return assigned;
  }

  // One-Euro Filter: silky-steady when hands are still, zero-lag during fast swipes
  _trackLandmark(key, rawX, rawY, now) {
    const prev = this.smoothedPoints.get(key);
    if (!prev || now - prev.lastSeen > 200) {
      const entry = {
        x: rawX,
        y: rawY,
        prevX: rawX,
        prevY: rawY,
        dxHat: 0,
        dyHat: 0,
        vx: 0,
        vy: 0,
        lastSeen: now,
      };
      this.smoothedPoints.set(key, entry);
      return entry;
    }

    const frameDt = Math.max(1 / 120, Math.min(0.08, (now - prev.lastSeen) / 1000));
    const rawDx = (rawX - prev.x) / frameDt;
    const rawDy = (rawY - prev.y) / frameDt;

    const dAlpha = lowPassAlpha(2.0, frameDt);
    const dxHat = prev.dxHat + (rawDx - prev.dxHat) * dAlpha;
    const dyHat = prev.dyHat + (rawDy - prev.dyHat) * dAlpha;

    const speed = Math.hypot(dxHat, dyHat);
    const preset =
      this.responsiveness === "realtime"
        ? { minCut: 2.8, beta: 0.065 }
        : this.responsiveness === "balanced"
        ? { minCut: 1.8, beta: 0.04 }
        : { minCut: 1.0, beta: 0.02 };

    const cutoff = preset.minCut + preset.beta * speed;
    const alpha = lowPassAlpha(cutoff, frameDt);

    const nx = prev.x + (rawX - prev.x) * alpha;
    const ny = prev.y + (rawY - prev.y) * alpha;

    const jumpDist = Math.hypot(nx - prev.x, ny - prev.y);
    prev.prevX = jumpDist > 140 ? nx : prev.x;
    prev.prevY = jumpDist > 140 ? ny : prev.y;

    const instVx = (nx - prev.x) / frameDt;
    const instVy = (ny - prev.y) / frameDt;
    const maxVel = 1450;
    prev.vx = Math.max(-maxVel, Math.min(maxVel, prev.vx * 0.25 + instVx * 0.75));
    prev.vy = Math.max(-maxVel, Math.min(maxVel, prev.vy * 0.25 + instVy * 0.75));
    prev.dxHat = dxHat;
    prev.dyHat = dyHat;
    prev.x = nx;
    prev.y = ny;
    prev.lastSeen = now;
    return prev;
  }

  _freezePrevPositions() {
    for (const seg of this.segments) {
      seg.prevX1 = seg.x1;
      seg.prevY1 = seg.y1;
      seg.prevX2 = seg.x2;
      seg.prevY2 = seg.y2;
    }
  }

  update(dt, stageW, stageH) {
    if (this.mode === "mouse") {
      this._updateMouse(dt);
      return;
    }

    if (!this.ready || !this.video || this.video.readyState < 2) {
      this.segments = [];
      this.joints = [];
      this.palmPolys = [];
      return;
    }

    const now = performance.now();
    if (this.video.currentTime === this.lastVideoTime) {
      this._freezePrevPositions();
      return;
    }
    this.lastVideoTime = this.video.currentTime;

    const t0 = performance.now();
    const drawRect = this.getVideoDrawRect(stageW, stageH);
    const mapPoint = (lm) => {
      const nx = this.mirror ? 1 - lm.x : lm.x;
      return {
        x: drawRect.x + nx * drawRect.w,
        y: drawRect.y + lm.y * drawRect.h,
      };
    };

    const newSegments = [];
    const newJoints = [];
    const newPalmPolys = [];
    const bounceMult = this.superBounce ? 1.22 : 1.0;
    const maxPoses = this.capacityMode === "group" ? 4 : 2;
    const maxHands = this.capacityMode === "group" ? 6 : 4;

    let peopleCount = 0;
    let handCount = 0;

    // 1) Arms via PoseLandmarker
    if (
      (this.trackingMode === "both" || this.trackingMode === "arms") &&
      this.poseLandmarker
    ) {
      const poseRes = this.poseLandmarker.detectForVideo(this.video, now);
      const poses = poseRes?.landmarks || [];
      peopleCount = poses.length;

      const poseCentroids = poses.map((pose) => {
        const ls = pose[11];
        const rs = pose[12];
        const ref = ls && rs ? { x: (ls.x + rs.x) * 0.5, y: (ls.y + rs.y) * 0.5 } : pose[0];
        return mapPoint(ref || { x: 0.5, y: 0.5 });
      });
      const poseSlots = this._matchToSlots(poseCentroids, this.poseSlotCentroids, maxPoses, now);

      poses.forEach((pose, idx) => {
        const slotId = poseSlots[idx];
        const color = PLAYER_COLORS[slotId % PLAYER_COLORS.length];
        const posePts = {};
        const neededIds = [11, 12, 13, 14, 15, 16, 17, 18, 19, 20];

        for (const id of neededIds) {
          const lm = pose[id];
          if (!lm || (lm.visibility !== undefined && lm.visibility < 0.35)) continue;
          const mapped = mapPoint(lm);
          const sm = this._trackLandmark(`pose_${slotId}_${id}`, mapped.x, mapped.y, now);
          posePts[id] = sm;
          if (id <= 16) {
            newJoints.push({ x: sm.x, y: sm.y, kind: "arm", color, r: 6.5 });
          }
        }

        for (const chain of ARM_CHAINS) {
          for (let i = 0; i < chain.length - 1; i++) {
            const a = posePts[chain[i]];
            const b = posePts[chain[i + 1]];
            if (!a || !b) continue;
            newSegments.push({
              groupId: `pose_${slotId}`,
              x1: a.x,
              y1: a.y,
              x2: b.x,
              y2: b.y,
              prevX1: a.prevX,
              prevY1: a.prevY,
              prevX2: b.prevX,
              prevY2: b.prevY,
              vx1: a.vx,
              vy1: a.vy,
              vx2: b.vx,
              vy2: b.vy,
              radius: this.lineRadius + 2,
              restitution: 0.94 * bounceMult,
              kind: "arm",
              color,
            });
          }
        }
      });
    }

    // 2) Hands & Fingers via HandLandmarker
    if (
      (this.trackingMode === "both" || this.trackingMode === "hands") &&
      this.handLandmarker
    ) {
      const handRes = this.handLandmarker.detectForVideo(this.video, now);
      const hands = handRes?.landmarks || [];
      handCount = hands.length;

      const handCentroids = hands.map((lms) => mapPoint(lms[9] || lms[0]));
      const handSlots = this._matchToSlots(handCentroids, this.handSlotCentroids, maxHands, now);

      hands.forEach((landmarks, idx) => {
        const slotId = handSlots[idx];
        let color = PLAYER_COLORS[slotId % PLAYER_COLORS.length];
        if (this.poseSlotCentroids.size > 0) {
          let bestD = Infinity;
          for (const [pSlot, pPos] of this.poseSlotCentroids.entries()) {
            const d = Math.hypot(handCentroids[idx].x - pPos.x, handCentroids[idx].y - pPos.y);
            if (d < bestD) {
              bestD = d;
              color = PLAYER_COLORS[pSlot % PLAYER_COLORS.length];
            }
          }
        }

        const pts = landmarks.map((lm, i) => {
          const mapped = mapPoint(lm);
          return this._trackLandmark(`hand_${slotId}_${i}`, mapped.x, mapped.y, now);
        });

        newPalmPolys.push({
          color,
          points: PALM_POLY_IDS.map((pid) => ({ x: pts[pid].x, y: pts[pid].y })),
        });

        for (const chain of HAND_FINGER_CHAINS) {
          for (let i = 0; i < chain.length - 1; i++) {
            const a = pts[chain[i]];
            const b = pts[chain[i + 1]];
            newSegments.push({
              groupId: `hand_${slotId}`,
              x1: a.x,
              y1: a.y,
              x2: b.x,
              y2: b.y,
              prevX1: a.prevX,
              prevY1: a.prevY,
              prevX2: b.prevX,
              prevY2: b.prevY,
              vx1: a.vx,
              vy1: a.vy,
              vx2: b.vx,
              vy2: b.vy,
              radius: Math.max(6, this.lineRadius - 1),
              restitution: 0.96 * bounceMult,
              kind: "hand",
              color,
            });
          }
        }

        for (const jIdx of [0, 4, 8, 12, 16, 20]) {
          newJoints.push({
            x: pts[jIdx].x,
            y: pts[jIdx].y,
            kind: "hand",
            color,
            r: jIdx === 0 ? 6 : 4.2,
          });
        }
      });
    }

    for (const [key, val] of this.smoothedPoints.entries()) {
      if (now - val.lastSeen > 600) {
        this.smoothedPoints.delete(key);
      }
    }

    this.lastInferenceMs = Math.round(performance.now() - t0);
    this.segments = newSegments;
    this.joints = newJoints;
    this.palmPolys = newPalmPolys;
    this.gestures = [];

    if (peopleCount > 0 || handCount > 0) {
      const parts = [];
      if (peopleCount > 0) parts.push(`${peopleCount} ${peopleCount === 1 ? "Person" : "People"}`);
      if (handCount > 0) parts.push(`${handCount} ${handCount === 1 ? "Hand" : "Hands"}`);
      this.primaryGestureLabel = parts.join(" • ");
    } else {
      this.primaryGestureLabel = "Show Arms & Hands";
    }
  }

  _updateMouse(dt) {
    const safeDt = Math.max(dt, 1 / 120);
    const rawVx = (this.pointer.x - this.pointer.prevX) / safeDt;
    const rawVy = (this.pointer.y - this.pointer.prevY) / safeDt;
    this.pointer.vx = Math.max(-1450, Math.min(1450, this.pointer.vx * 0.3 + rawVx * 0.7));
    this.pointer.vy = Math.max(-1450, Math.min(1450, this.pointer.vy * 0.3 + rawVy * 0.7));

    const autoTilt = Math.max(-0.35, Math.min(0.35, this.pointer.vx * 0.00025));
    const angle = this.pointer.angle + autoTilt;
    const halfLen = 110;
    const dx = Math.cos(angle) * halfLen;
    const dy = Math.sin(angle) * halfLen;

    const px = this.pointer.active ? this.pointer.x : 640;
    const py = this.pointer.active ? this.pointer.y : 520;
    const ppx = this.pointer.active ? this.pointer.prevX : 640;
    const ppy = this.pointer.active ? this.pointer.prevY : 520;

    this.pointer.prevX = this.pointer.x;
    this.pointer.prevY = this.pointer.y;

    const bounceMult = this.superBounce ? 1.22 : 1.0;

    this.segments = [
      {
        groupId: "mouse_0",
        x1: px - dx,
        y1: py - dy,
        x2: px + dx,
        y2: py + dy,
        prevX1: ppx - dx,
        prevY1: ppy - dy,
        prevX2: ppx + dx,
        prevY2: ppy + dy,
        vx1: this.pointer.vx,
        vy1: this.pointer.vy,
        vx2: this.pointer.vx,
        vy2: this.pointer.vy,
        radius: this.lineRadius,
        restitution: (this.pointer.downLeft ? 1.15 : 0.96) * bounceMult,
        kind: "hand",
        color: "#38f2ff",
      },
    ];
    this.joints = [
      { x: px - dx, y: py - dy, kind: "hand", color: "#38f2ff", r: 6 },
      { x: px + dx, y: py + dy, kind: "hand", color: "#38f2ff", r: 6 },
    ];
    this.palmPolys = [];
    this.gestures = [];
    this.primaryGestureLabel = "Mouse Line (Scroll to Tilt)";
  }
}
