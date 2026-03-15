# Night Game — Cyberpunk Time-Slow Shooter

A mobile-first browser shooter built for short, fast survival runs.

## Features
- Mobile-first layout with large touch controls
- Left-thumb movement pad
- Hold-to-fire shooting button with nearest-target auto aim
- Hold-to-slow time mechanic with visible chrono meter
- Escalating enemy pressure and score chasing
- Start screen, game over screen, instant retry flow
- Responsive canvas for mobile and desktop play

## Run locally
Because this is a static web game, any simple local server works.

### Option 1: Python
```bash
python3 -m http.server 8000
```
Then open:
```text
http://localhost:8000
```

### Option 2: Node
```bash
npx serve .
```

## Controls
### Mobile
- **Move:** drag the left joystick
- **Fire:** hold the **FIRE** button
- **Time Slow:** hold the **SLOW** button to drain chrono and slow the action

### Desktop fallback
- **Move:** WASD or arrow keys
- **Fire:** Space or J
- **Time Slow:** Shift or K
- **Aim:** mouse / pointer on right side of screen

## Files
- `index.html` — app shell and UI overlays
- `styles.css` — cyberpunk presentation and mobile HUD/control styling
- `game.js` — gameplay loop, entities, spawning, controls, rendering, UI updates
- `PLAN.md` / `PROGRESS.md` — lightweight build state artifacts

## Deploy
Deploy as a static site on any host (Vercel, Netlify, GitHub Pages, Nginx, etc.).

## Notes
- Best score is stored in `localStorage`
- Designed mobile-first, but playable on desktop as well
