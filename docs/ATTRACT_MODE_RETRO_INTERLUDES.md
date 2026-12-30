# Retro interludes (2026-12-30)

Three original passive 16-bit-inspired animations added to the rotation, each 12 seconds:
- Neon Highway after Legends Hub: raster sunset, parallax mountains, perspective road dashes and original rear-view sports car.
- Arcade Cabinet Parade after Seasonal Trophy Hunters: neon arcade cabinets with animated abstract CRTs and actual game names drawn from the existing validated active Arcade fun-facts catalog (no logo downloads). Six new cabinet positions per visit; neutral “ARCADE” cabinets if the catalog is unavailable.
- Pinball Frenzy after Duel results: original neon playfield, scripted ball trajectories, bumper light/sparks, flippers and escalating multiball. Demo labels/ball count, no invented player scores.

All artwork is drawn at 384×216 with a capped ~24 fps single animation loop, started only for the active slide. The loop is canceled on stage changes, exit, hidden tab and pagehide. Reduced motion renders a stationary illustration. No music, additional network requests, real game code, score mutations, achievement changes, or push notifications. Existing facts validation is shared, so inactive/non-Arcade titles are not used. Cache version v94.

Regression covers the full rotation, the three visible raster scenes, mobile/tablet/landscape bounds, actual active cabinet titles, reduced-motion freeze/resume, no continued rendering after exit, and preservation of all earlier Attract stages.
