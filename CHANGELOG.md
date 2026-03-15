# CHANGELOG

## 2026-03-15 — Cyberpunk shooter upgrade

### Added audio system
- Added procedural Web Audio API sound system with graceful unlock on first interaction
- Added player gunshot sound effect
- Added enemy gunshot sound effect for sniper and boss projectiles
- Added hit confirmation sound when bullets land
- Added explosion sound for enemy deaths and boss arrival/destruction
- Added time-slow activation/deactivation sound effect
- Added looping procedural ambient cyberpunk music
- Added HUD mute/unmute toggle button

### Visual upgrades
- Redesigned player into a glowing animated cyberpunk silhouette with weapon glow and walk animation
- Added distinct enemy classes:
  - **Drone**: fast agile unit with orbiting movement
  - **Heavy**: slow armored enemy with high health
  - **Sniper**: keeps range and fires projectiles at the player
  - **Boss**: spawns every 5 waves with large HP pool and spread shots
- Added projectile visuals for enemy fire
- Added stronger hit flashes, trails, explosions, and combat feedback

### Background and atmosphere
- Added animated cyberpunk skyline with multi-layer parallax motion
- Added moving neon sign billboards
- Added denser rain with depth variation and drift
- Added atmospheric sky glow lighting
- Added perspective neon grid floor with reactive pulse effect
- Kept existing mobile-first controls and overall HUD structure

### Gameplay balance
- Updated wave progression to support mixed enemy variety
- Adjusted spawn pacing and score scaling for heavier late waves
- Preserved time-slow mechanic while improving combat pressure with ranged enemies and bosses

### Validation
- Ran `node --check game.js`
- Served locally with `python3 -m http.server 4173`
- Performed local HTTP smoke test with `curl`
- Browser automation was unavailable during validation, so visual verification was limited to code/static checks in this environment
