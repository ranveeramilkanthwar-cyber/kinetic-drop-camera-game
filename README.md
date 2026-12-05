# Kinetic Drop — Multi-Person Webcam Physics Arcade

A real-time browser webcam physics arcade game where a ball drops randomly from any side at the top after a countdown timer, and one or multiple players use their **full arms, hands, and fingers** on camera to bounce and steer the ball past obstacles into the **center vortex hole**.

## Features
- **Full Arm, Hand & Finger Physics**: Tracks shoulders, elbows, wrists, palms, and all 5 fingers as fast swept kinetic lines.
- **Multi-Person Support**: Tracks up to 4 people (`PoseLandmarker`) and up to 6 hands (`HandLandmarker`) simultaneously, each highlighted in distinct neon colors.
- **Random Side Top Drops**: Each ball drops from a random X position across the full top rail (`100` to `1180`) with a live trajectory guide and countdown ring.
- **Center Vortex & Blocking Obstacles**: 6 levels featuring deflectors, an intercepting goalie shield, orbiting center arcs, spinners, pinball bumpers, and laser hazards.
- **Stars, Power-Ups & 2x Golden Balls**: Collect `+50 ★` bonus stars and `SUPER BOUNCE`, `MEGA HOLE`, and `SLOW MO` power-up orbs, plus local best-score persistence.
- **Mouse Practice Mode**: Playable with mouse/pointer controls when a webcam isn't available.

## Running Locally
```bash
python -m http.server 5173 --bind 127.0.0.1
```
Open `http://127.0.0.1:5173` in Chrome/Edge and click **Start with Camera** (or **Practice with Mouse**).
