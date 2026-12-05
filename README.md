# Kinetic Drop — Real-Time Webcam Pinch-Line Game

A real-time browser webcam physics arcade game where a ball drops from the top chute after a countdown timer, and you steer it past blocking and avoiding obstacles into the **center vortex hole** using your hands on camera.

## How It Works
- **1 Hand = 1 Line, 2 Hands = 2 Lines**: Show one hand for a single kinetic paddle line, or both hands for two independent lines.
- **Pinch to Move & Tilt**: Pinch your thumb and index finger together to grab and move a line in real time; tilt your hand to angle bank shots, and open your hand to lock the line in place.
- **Timed Top Drop**: Each round starts with a visible countdown timer in the top chute before the ball drops.
- **Obstacles Guarding the Center Hole**: Navigate angled deflectors, an intercepting goalie shield, orbiting center arcs, spinning blades, bumpers, and laser hazards across 6 levels (including Endless Vortex).
- **Mouse Practice Mode**: Includes a mouse/pointer paddle mode if you want to play without a webcam.

## Tech Stack
- Vanilla HTML5 Canvas, CSS3, and ES Modules (zero build step)
- [MediaPipe Tasks Vision](https://developers.google.com/mediapipe) (`HandLandmarker`) for low-latency real-time hand tracking
- Custom 10-substep swept 2D physics engine (`circle-vs-capsule` with linear/angular velocity transfer, cradling stability, rotating boxes, bumpers, and orbiting arcs)
- Procedural Web Audio API sound effects

## Running Locally
```bash
python -m http.server 5173 --bind 127.0.0.1
```
Open `http://127.0.0.1:5173` in Chrome/Edge and click **Start with Camera** (or **Practice with Mouse**).
