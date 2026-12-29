# Power Rescue

A 2D HTML5 Canvas action-platformer built with pure **HTML**, **CSS**, and **JavaScript** (no build step or external dependencies required).

## Overview
A citywide blackout has struck the industrial grid. Play as **VOLT-7**, collect **Energy Cells**, power up **Relay Terminals**, rescue all trapped **Survivors**, and reach the **Extraction Gate** across 4 escalating sectors.

## Controls
| Action | Keys |
| :--- | :--- |
| Move | `A` / `D` or `←` / `→` |
| Jump | `W`, `↑`, or `Space` |
| Arc Dash | `Shift`, `X`, or `K` (brief pass-through immunity against arcs/drones) |
| Pause / Resume | `P` or `Esc` |
| Restart Sector | `R` |
| Toggle Sound | `M` |

On touch/mobile devices, on-screen buttons appear automatically during gameplay.

## How to Run
Open `index.html` directly in any modern browser, or serve the folder locally:

```bash
npx serve .
```

## Project Structure
```text
power rescue/
├── index.html          # Main entry point, canvas container, overlay screens
├── css/
│   └── style.css       # Responsive industrial-electric UI styling & overlays
├── js/
│   ├── config.js       # Tuning constants, physics, scoring, palette, storage keys
│   ├── audio.js        # Procedural Web Audio synthesizer for SFX
│   ├── input.js        # Keyboard & touch input manager
│   ├── entities.js     # Player, Particle, EnergyBeam, and FloatingText classes
│   ├── levels.js       # 4 handcrafted sectors (platforms, relays, hazards, drones)
│   ├── renderer.js     # 2D Canvas renderer (parallax city, lighting, conduits, HUD)
│   ├── engine.js       # Fixed-clamp game loop, state machine, physics & collisions
│   └── main.js         # Bootstraps engine and connects UI controls
└── README.md
```

## Gameplay Features
- **Tight platforming feel**: coyote time, jump buffering, variable jump height, squash-and-stretch, dash afterimages, hit-stop, and screen shake.
- **Interactive grid restoration**: powering each Relay Terminal lights up connected conduit cables, illuminates distant skyline windows, and sets a respawn checkpoint.
- **Hazards & enemies**: telegraphed electric arc strips, timed laser gates, and patrolling Spark Drones (stomp from above to stun and bounce).
- **4 progressive sectors**: *Substation Alpha*, *Relay Bridge*, *Foundry Core*, and *Central Spire*.
- **Persistent progress**: best score, cleared sectors, and mute preference are saved in `localStorage`.
