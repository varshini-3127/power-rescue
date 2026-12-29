window.PowerRescue = window.PowerRescue || {};

(function (PR) {
  "use strict";

  class Renderer {
    constructor(canvas) {
      this.canvas = canvas;
      this.ctx = canvas.getContext("2d");
      this.rainDrops = [];
      for (let i = 0; i < 65; i++) {
        this.rainDrops.push({
          x: Math.random() * PR.CONFIG.VIEW_WIDTH,
          y: Math.random() * PR.CONFIG.VIEW_HEIGHT,
          len: 12 + Math.random() * 18,
          speed: 420 + Math.random() * 240,
          alpha: 0.08 + Math.random() * 0.12,
        });
      }

      // Deterministic skyline building data for parallax layers
      this.farBuildings = this._generateBuildings(22, 110, 260, 0.35);
      this.midBuildings = this._generateBuildings(18, 95, 220, 0.6);
    }

    _generateBuildings(count, minH, maxH, seedOffset) {
      const list = [];
      let x = -80;
      for (let i = 0; i < count; i++) {
        const w = 68 + ((i * 53 + Math.round(seedOffset * 100)) % 76);
        const h = minH + ((i * 97 + Math.round(seedOffset * 310)) % (maxH - minH));
        const hasAntenna = i % 3 === 0;
        const windows = [];
        const cols = Math.max(2, Math.floor((w - 16) / 18));
        const rows = Math.max(3, Math.floor((h - 30) / 24));
        for (let r = 0; r < rows; r++) {
          for (let c = 0; c < cols; c++) {
            const hash = Math.sin((i + 1) * 12.9898 + r * 78.233 + c * 31.41 + seedOffset * 17) * 43758.5453;
            const frac = hash - Math.floor(hash);
            if (frac > 0.32) {
              windows.push({
                ox: 10 + c * 18,
                oy: 18 + r * 24,
                threshold: frac, // Turns on as city power rises
                warm: frac > 0.72,
              });
            }
          }
        }
        list.push({ x, w, h, hasAntenna, windows });
        x += w + 8 + ((i * 29) % 24);
      }
      return list;
    }

    render(state) {
      const ctx = this.ctx;
      const W = PR.CONFIG.VIEW_WIDTH;
      const H = PR.CONFIG.VIEW_HEIGHT;
      const level = state.level;
      const theme = level.theme;
      const time = state.time;

      const totalRelays = Math.max(1, level.relays.length);
      const poweredRelays = level.relays.filter((r) => r.powered).length;
      const powerRatio = poweredRelays / totalRelays;

      ctx.save();
      ctx.clearRect(0, 0, W, H);

      // 1. Sky gradient + parallax city skyline
      this._drawBackground(ctx, W, H, state.camera, theme, time, powerRatio);

      // 2. Camera transform with screen shake
      const shakeX = state.shakeTimer > 0 ? (Math.random() * 2 - 1) * state.shakeMagnitude : 0;
      const shakeY = state.shakeTimer > 0 ? (Math.random() * 2 - 1) * state.shakeMagnitude : 0;

      ctx.save();
      ctx.translate(Math.round(-state.camera.x + shakeX), Math.round(-state.camera.y + shakeY));

      // 3. Conduits behind platforms
      this._drawConduits(ctx, level, time);

      // 4. Platforms
      this._drawPlatforms(ctx, level, theme);

      // 5. Jump pads
      this._drawJumpPads(ctx, level, time);

      // 6. Extraction gate
      this._drawExitGate(ctx, level, state.exitUnlocked, time);

      // 7. Relays
      this._drawRelays(ctx, level, time);

      // 8. Hazards
      this._drawHazards(ctx, level, time);

      // 9. Collectibles (Energy Cells & Bonus Orbs)
      this._drawCollectibles(ctx, level, time);

      // 10. Survivors
      this._drawSurvivors(ctx, level, time);

      // 11. Drones
      this._drawDrones(ctx, level, time);

      // 12. Player (VOLT-7)
      this._drawPlayer(ctx, state.player, time, state.dashReadyRatio);

      // 13. Energy beams & particles
      this._drawBeams(ctx, state.beams);
      this._drawParticles(ctx, state.particles);

      // 14. Floating score / status texts
      this._drawFloatingTexts(ctx, state.floatingTexts);

      ctx.restore();

      // 15. Subtle atmospheric rain + dynamic blackout vignette
      this._drawRain(ctx, W, H, time);
      this._drawLightingOverlay(ctx, W, H, theme, powerRatio, state.damageFlash);

      // 16. Off-screen objective indicators + sleek HUD during active play
      if (state.mode === "playing" || state.mode === "paused") {
        this._drawObjectivePointers(ctx, W, H, state);
        this._drawHUD(ctx, W, H, state, powerRatio);
      }

      ctx.restore();
    }

    _drawBackground(ctx, W, H, camera, theme, time, powerRatio) {
      const grad = ctx.createLinearGradient(0, 0, 0, H);
      grad.addColorStop(0, theme.skyTop);
      grad.addColorStop(0.55, theme.skyMid);
      grad.addColorStop(1, theme.skyBottom);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, W, H);

      // Subtle glowing horizon bloom that intensifies with restored power
      const horizonGlow = ctx.createRadialGradient(W * 0.5, H * 0.92, 60, W * 0.5, H * 0.92, W * 0.72);
      const glowAlpha = 0.08 + powerRatio * 0.2;
      horizonGlow.addColorStop(0, `rgba(56, 217, 255, ${glowAlpha.toFixed(3)})`);
      horizonGlow.addColorStop(1, "rgba(0, 0, 0, 0)");
      ctx.fillStyle = horizonGlow;
      ctx.fillRect(0, 0, W, H);

      // Distant moon / power ring silhouette
      const moonX = W * 0.78 - camera.x * 0.04;
      const moonY = 128;
      const moonGlow = ctx.createRadialGradient(moonX, moonY, 12, moonX, moonY, 110);
      moonGlow.addColorStop(0, "rgba(210, 242, 255, 0.22)");
      moonGlow.addColorStop(0.4, "rgba(56, 217, 255, 0.08)");
      moonGlow.addColorStop(1, "rgba(0, 0, 0, 0)");
      ctx.fillStyle = moonGlow;
      ctx.beginPath();
      ctx.arc(moonX, moonY, 110, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = "rgba(220, 245, 255, 0.18)";
      ctx.beginPath();
      ctx.arc(moonX, moonY, 34, 0, Math.PI * 2);
      ctx.fill();

      // Parallax city layers
      this._drawBuildingLayer(ctx, W, H, this.farBuildings, camera.x * 0.12, "#081426", powerRatio * 0.65, time);
      this._drawBuildingLayer(ctx, W, H, this.midBuildings, camera.x * 0.26, "#0b1a31", powerRatio, time);

      // Distant high-voltage transmission towers silhouette
      ctx.strokeStyle = "rgba(56, 217, 255, 0.1)";
      ctx.lineWidth = 2;
      const towerSpan = 420;
      const startIdx = Math.floor((camera.x * 0.35 - 200) / towerSpan);
      for (let i = startIdx; i < startIdx + 6; i++) {
        const tx = i * towerSpan - camera.x * 0.35;
        const baseY = H - 20;
        ctx.beginPath();
        ctx.moveTo(tx - 24, baseY);
        ctx.lineTo(tx, baseY - 210);
        ctx.lineTo(tx + 24, baseY);
        ctx.moveTo(tx - 34, baseY - 165);
        ctx.lineTo(tx + 34, baseY - 165);
        ctx.moveTo(tx - 22, baseY - 120);
        ctx.lineTo(tx + 22, baseY - 120);
        ctx.stroke();

        // Faint drooping power cable between towers
        ctx.beginPath();
        ctx.moveTo(tx + 34, baseY - 165);
        ctx.quadraticCurveTo(tx + towerSpan * 0.5, baseY - 115, tx + towerSpan - 34, baseY - 165);
        ctx.stroke();
      }
    }

    _drawBuildingLayer(ctx, W, H, buildings, scrollX, fillColor, powerLevel, time) {
      const wrapWidth = 2000;
      for (const b of buildings) {
        let bx = ((b.x - scrollX) % wrapWidth + wrapWidth) % wrapWidth - 160;
        if (bx > W + 120 || bx + b.w < -120) continue;
        const by = H - b.h;
        ctx.fillStyle = fillColor;
        ctx.fillRect(bx, by, b.w, b.h + 40);

        if (b.hasAntenna) {
          ctx.fillRect(bx + b.w * 0.5 - 1.5, by - 36, 3, 36);
          const blink = Math.sin(time * 2.8 + b.x) > 0.2;
          ctx.fillStyle = blink ? "rgba(255, 77, 109, 0.85)" : "rgba(255, 77, 109, 0.2)";
          ctx.beginPath();
          ctx.arc(bx + b.w * 0.5, by - 38, 2.8, 0, Math.PI * 2);
          ctx.fill();
        }

        // Windows light up as grid power is restored
        const litLimit = 0.82 - powerLevel * 0.5;
        for (const win of b.windows) {
          if (win.threshold >= litLimit) {
            ctx.fillStyle = win.warm ? "rgba(255, 200, 96, 0.55)" : "rgba(56, 217, 255, 0.42)";
          } else {
            ctx.fillStyle = "rgba(18, 36, 60, 0.35)";
          }
          ctx.fillRect(bx + win.ox, by + win.oy, 9, 12);
        }
      }
    }

    _drawConduits(ctx, level, time) {
      for (const conduit of level.conduits) {
        const relay = level.relays.find((r) => r.id === conduit.relayId);
        const powered = relay && relay.powered;
        const pts = conduit.points;
        if (!pts || pts.length < 2) continue;

        ctx.save();
        ctx.lineCap = "round";
        ctx.lineJoin = "round";

        // Outer casing
        ctx.strokeStyle = "#111f32";
        ctx.lineWidth = 10;
        ctx.beginPath();
        ctx.moveTo(pts[0][0], pts[0][1]);
        for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
        ctx.stroke();

        // Inner core line
        ctx.strokeStyle = powered ? "#38d9ff" : "#283e5a";
        ctx.lineWidth = powered ? 4 : 3;
        if (powered) {
          ctx.shadowColor = "#38d9ff";
          ctx.shadowBlur = 12;
        }
        ctx.stroke();

        // Traveling pulse dashes when powered
        if (powered) {
          ctx.strokeStyle = "#fff5b8";
          ctx.lineWidth = 3;
          ctx.setLineDash([16, 28]);
          ctx.lineDashOffset = -time * 130;
          ctx.stroke();
        }
        ctx.restore();
      }
    }

    _drawPlatforms(ctx, level, theme) {
      for (const p of level.platforms) {
        ctx.save();
        if (p.oneWay) {
          // Industrial grated one-way ledge
          ctx.fillStyle = "#1e344e";
          ctx.fillRect(p.x, p.y, p.w, p.h);

          // Top bright neon trim so player knows it's landable
          ctx.fillStyle = theme.accent;
          ctx.fillRect(p.x, p.y, p.w, 4);

          // Diagonal truss markings
          ctx.strokeStyle = "rgba(138, 190, 230, 0.25)";
          ctx.lineWidth = 2;
          ctx.beginPath();
          for (let gx = p.x + 8; gx < p.x + p.w - 8; gx += 22) {
            ctx.moveTo(gx, p.y + 6);
            ctx.lineTo(gx + 10, p.y + p.h - 2);
            ctx.lineTo(gx + 20, p.y + 6);
          }
          ctx.stroke();
        } else if (p.type === "moving") {
          // Moving magnetic lift platform
          ctx.shadowColor = "rgba(56, 217, 255, 0.35)";
          ctx.shadowBlur = 10;
          const grad = ctx.createLinearGradient(p.x, p.y, p.x, p.y + p.h);
          grad.addColorStop(0, "#355e82");
          grad.addColorStop(1, "#12243a");
          ctx.fillStyle = grad;
          ctx.fillRect(p.x, p.y, p.w, p.h);

          ctx.shadowBlur = 0;
          ctx.fillStyle = "#ffbe2e";
          ctx.fillRect(p.x, p.y, p.w, 4);

          // Thruster glow underneath
          ctx.fillStyle = "rgba(56, 217, 255, 0.6)";
          ctx.fillRect(p.x + 18, p.y + p.h, 22, 4);
          ctx.fillRect(p.x + p.w - 40, p.y + p.h, 22, 4);

          // Hazard chevrons
          ctx.fillStyle = "rgba(255, 190, 46, 0.45)";
          for (let sx = p.x + 12; sx < p.x + p.w - 16; sx += 24) {
            ctx.fillRect(sx, p.y + 9, 10, 6);
          }
        } else {
          // Solid steel structure block
          const grad = ctx.createLinearGradient(p.x, p.y, p.x, p.y + p.h);
          grad.addColorStop(0, "#243b55");
          grad.addColorStop(0.25, "#152538");
          grad.addColorStop(1, "#0b1420");
          ctx.fillStyle = grad;
          ctx.fillRect(p.x, p.y, p.w, p.h);

          // Top plate & subtle edge highlight
          ctx.fillStyle = "#3c5f82";
          ctx.fillRect(p.x, p.y, p.w, 8);
          ctx.fillStyle = "rgba(56, 217, 255, 0.55)";
          ctx.fillRect(p.x, p.y, p.w, 2);

          // Structural panel seams & rivets
          ctx.strokeStyle = "rgba(255, 255, 255, 0.05)";
          ctx.lineWidth = 1.5;
          for (let sx = p.x + 64; sx < p.x + p.w; sx += 64) {
            ctx.beginPath();
            ctx.moveTo(sx, p.y + 8);
            ctx.lineTo(sx, p.y + p.h);
            ctx.stroke();
          }

          ctx.fillStyle = "rgba(180, 215, 245, 0.18)";
          for (let rx = p.x + 14; rx < p.x + p.w - 10; rx += 48) {
            ctx.beginPath();
            ctx.arc(rx, p.y + 15, 2, 0, Math.PI * 2);
            ctx.fill();
          }
        }
        ctx.restore();
      }
    }

    _drawJumpPads(ctx, level, time) {
      for (const pad of level.jumpPads) {
        const stretch = pad.bounceAnim > 0 ? Math.sin(pad.bounceAnim * Math.PI) * 9 : 0;
        const glow = 0.6 + Math.sin(time * 6) * 0.25;

        ctx.save();
        // Base housing
        ctx.fillStyle = "#18283c";
        ctx.fillRect(pad.x, pad.y + 6, pad.w, pad.h - 6);

        // Glowing spring top
        ctx.shadowColor = "#38ef7d";
        ctx.shadowBlur = 12 * glow;
        ctx.fillStyle = "#38ef7d";
        ctx.fillRect(pad.x + 4, pad.y - stretch, pad.w - 8, 7);

        // Upward chevron indicator floating above
        ctx.strokeStyle = `rgba(56, 239, 125, ${(0.45 + Math.sin(time * 5) * 0.25).toFixed(2)})`;
        ctx.lineWidth = 2.5;
        const cy = pad.y - 12 - ((time * 28) % 14);
        ctx.beginPath();
        ctx.moveTo(pad.x + pad.w * 0.5 - 9, cy + 6);
        ctx.lineTo(pad.x + pad.w * 0.5, cy);
        ctx.lineTo(pad.x + pad.w * 0.5 + 9, cy + 6);
        ctx.stroke();
        ctx.restore();
      }
    }

    _drawExitGate(ctx, level, unlocked, time) {
      const ex = level.exit;
      const cx = ex.x + ex.w * 0.5;
      const cy = ex.y + ex.h * 0.5;

      ctx.save();
      // Frame arch
      ctx.fillStyle = "#142438";
      ctx.fillRect(ex.x - 8, ex.y - 12, ex.w + 16, ex.h + 12);

      // Door interior
      if (unlocked) {
        const pulse = 0.78 + Math.sin(time * 7) * 0.18;
        const portal = ctx.createRadialGradient(cx, cy, 6, cx, cy, ex.h * 0.75);
        portal.addColorStop(0, `rgba(235, 255, 245, ${pulse})`);
        portal.addColorStop(0.4, "rgba(56, 239, 125, 0.85)");
        portal.addColorStop(1, "rgba(0, 160, 120, 0.25)");
        ctx.shadowColor = "#38ef7d";
        ctx.shadowBlur = 24;
        ctx.fillStyle = portal;
        ctx.fillRect(ex.x + 6, ex.y + 4, ex.w - 12, ex.h - 4);
      } else {
        ctx.fillStyle = "#09131f";
        ctx.fillRect(ex.x + 6, ex.y + 4, ex.w - 12, ex.h - 4);
        // Locked diagonal bars
        ctx.strokeStyle = "rgba(255, 77, 109, 0.55)";
        ctx.lineWidth = 3;
        ctx.strokeRect(ex.x + 12, ex.y + 12, ex.w - 24, ex.h - 20);
        ctx.beginPath();
        ctx.moveTo(ex.x + 12, ex.y + 12);
        ctx.lineTo(ex.x + ex.w - 12, ex.y + ex.h - 8);
        ctx.moveTo(ex.x + ex.w - 12, ex.y + 12);
        ctx.lineTo(ex.x + 12, ex.y + ex.h - 8);
        ctx.stroke();
      }

      // Outer border
      ctx.shadowBlur = 0;
      ctx.strokeStyle = unlocked ? "#38ef7d" : "#ff4d6d";
      ctx.lineWidth = 3;
      ctx.strokeRect(ex.x - 4, ex.y - 8, ex.w + 8, ex.h + 8);

      // Sign above gate
      ctx.font = "bold 11px Segoe UI, sans-serif";
      ctx.textAlign = "center";
      ctx.fillStyle = unlocked ? "#38ef7d" : "#ff8da1";
      ctx.fillText(unlocked ? "EXTRACT!" : "LOCKED", cx, ex.y - 18);
      ctx.restore();
    }

    _drawRelays(ctx, level, time) {
      for (const r of level.relays) {
        const cx = r.x + r.w * 0.5;
        ctx.save();

        // Ambient glow
        if (r.powered) {
          const glow = ctx.createRadialGradient(cx, r.y + 30, 8, cx, r.y + 30, 85);
          glow.addColorStop(0, "rgba(56, 217, 255, 0.45)");
          glow.addColorStop(1, "rgba(56, 217, 255, 0)");
          ctx.fillStyle = glow;
          ctx.beginPath();
          ctx.arc(cx, r.y + 30, 85, 0, Math.PI * 2);
          ctx.fill();
        }

        // Terminal chassis
        ctx.fillStyle = "#16263b";
        ctx.fillRect(r.x, r.y, r.w, r.h);
        ctx.strokeStyle = r.powered ? "#38d9ff" : "#516e8f";
        ctx.lineWidth = 2.5;
        ctx.strokeRect(r.x, r.y, r.w, r.h);

        // Top antenna coils
        ctx.fillStyle = "#2b425d";
        ctx.fillRect(r.x + 8, r.y - 12, 8, 12);
        ctx.fillRect(r.x + r.w - 16, r.y - 12, 8, 12);

        const tipColor = r.powered ? "#38d9ff" : "#ffbe2e";
        ctx.shadowColor = tipColor;
        ctx.shadowBlur = r.powered ? 14 : 6;
        ctx.fillStyle = tipColor;
        ctx.beginPath();
        ctx.arc(r.x + 12, r.y - 14, 4.5, 0, Math.PI * 2);
        ctx.arc(r.x + r.w - 12, r.y - 14, 4.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.shadowBlur = 0;

        // Cell slot indicator lamps
        const count = r.requiredCells;
        const slotSpacing = (r.w - 14) / count;
        for (let i = 0; i < count; i++) {
          const filled = i < r.deposited;
          ctx.fillStyle = filled ? "#38ef7d" : "#0b1422";
          ctx.fillRect(r.x + 9 + i * slotSpacing, r.y + 18, Math.max(8, slotSpacing - 6), 24);
          ctx.strokeStyle = filled ? "#9effc6" : "#3a516c";
          ctx.lineWidth = 1.5;
          ctx.strokeRect(r.x + 9 + i * slotSpacing, r.y + 18, Math.max(8, slotSpacing - 6), 24);
        }

        // Electric arc between coils when powered
        if (r.powered) {
          ctx.strokeStyle = "#d9faff";
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(r.x + 12, r.y - 14);
          for (let i = 1; i <= 4; i++) {
            const tx = r.x + 12 + ((r.w - 24) * i) / 5;
            const ty = r.y - 14 + Math.sin(time * 28 + i * 2.1 + r.x) * 6;
            ctx.lineTo(tx, ty);
          }
          ctx.lineTo(r.x + r.w - 12, r.y - 14);
          ctx.stroke();
        }

        // Label above relay
        ctx.font = "bold 11px Segoe UI, sans-serif";
        ctx.textAlign = "center";
        ctx.fillStyle = r.powered ? "#38ef7d" : "#ffbe2e";
        ctx.fillText(
          r.powered ? `${r.label} ON` : `${r.label} ${r.deposited}/${r.requiredCells}`,
          cx,
          r.y - 26
        );
        ctx.restore();
      }
    }

    _drawHazards(ctx, level, time) {
      for (const h of level.hazards) {
        ctx.save();
        if (h.w > h.h) {
          // Horizontal energized arc strip
          ctx.fillStyle = "#1b2636";
          ctx.fillRect(h.x, h.y + 8, h.w, h.h - 8);
          ctx.fillStyle = "#344861";
          ctx.fillRect(h.x, h.y + 3, 10, h.h - 3);
          ctx.fillRect(h.x + h.w - 10, h.y + 3, 10, h.h - 3);

          if (h.state === "warn") {
            const flicker = Math.sin(time * 42) > 0;
            ctx.strokeStyle = flicker ? "rgba(255, 190, 46, 0.9)" : "rgba(255, 100, 50, 0.35)";
            ctx.lineWidth = 2;
            ctx.setLineDash([8, 6]);
            ctx.beginPath();
            ctx.moveTo(h.x + 10, h.y + 6);
            ctx.lineTo(h.x + h.w - 10, h.y + 6);
            ctx.stroke();
          } else if (h.state === "active") {
            ctx.shadowColor = "#ff4d6d";
            ctx.shadowBlur = 16;
            ctx.fillStyle = "rgba(255, 77, 109, 0.3)";
            ctx.fillRect(h.x + 8, h.y - 6, h.w - 16, h.h + 2);

            ctx.strokeStyle = "#fff1f5";
            ctx.lineWidth = 3;
            ctx.beginPath();
            ctx.moveTo(h.x + 10, h.y + 5);
            const steps = Math.max(5, Math.floor(h.w / 18));
            for (let i = 1; i < steps; i++) {
              const px = h.x + 10 + ((h.w - 20) * i) / steps;
              const py = h.y + 3 + Math.sin(time * 55 + i * 3.1 + h.x) * 8;
              ctx.lineTo(px, py);
            }
            ctx.lineTo(h.x + h.w - 10, h.y + 5);
            ctx.stroke();
          }
        } else {
          // Vertical laser gate
          ctx.fillStyle = "#2b3e55";
          ctx.fillRect(h.x, h.y, h.w, 10);
          ctx.fillRect(h.x, h.y + h.h - 10, h.w, 10);

          const mx = h.x + h.w * 0.5;
          if (h.state === "warn") {
            ctx.strokeStyle = Math.sin(time * 40) > 0 ? "#ffbe2e" : "rgba(255, 190, 46, 0.25)";
            ctx.lineWidth = 2;
            ctx.setLineDash([6, 6]);
            ctx.beginPath();
            ctx.moveTo(mx, h.y + 10);
            ctx.lineTo(mx, h.y + h.h - 10);
            ctx.stroke();
          } else if (h.state === "active") {
            ctx.shadowColor = "#ff4d6d";
            ctx.shadowBlur = 18;
            ctx.strokeStyle = "#ff4d6d";
            ctx.lineWidth = 8;
            ctx.beginPath();
            ctx.moveTo(mx, h.y + 10);
            ctx.lineTo(mx, h.y + h.h - 10);
            ctx.stroke();

            ctx.strokeStyle = "#ffffff";
            ctx.lineWidth = 2.5;
            ctx.stroke();
          }
        }
        ctx.restore();
      }
    }

    _drawCollectibles(ctx, level, time) {
      // Energy Cells
      for (const c of level.cells) {
        if (c.collected) continue;
        const bob = Math.sin(time * 4 + c.bobPhase) * 5;
        const x = c.x;
        const y = c.y + bob;
        const cx = x + c.w * 0.5;
        const cy = y + c.h * 0.5;

        ctx.save();
        const glow = ctx.createRadialGradient(cx, cy, 3, cx, cy, 34);
        glow.addColorStop(0, "rgba(56, 217, 255, 0.45)");
        glow.addColorStop(1, "rgba(56, 217, 255, 0)");
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(cx, cy, 34, 0, Math.PI * 2);
        ctx.fill();

        // Battery terminal cap
        ctx.fillStyle = "#b8e6ff";
        ctx.fillRect(cx - 6, y - 4, 12, 5);

        // Battery shell
        ctx.fillStyle = "#0e2238";
        ctx.fillRect(x, y, c.w, c.h);
        ctx.strokeStyle = "#38d9ff";
        ctx.lineWidth = 2;
        ctx.strokeRect(x, y, c.w, c.h);

        // Inner glowing charge bars
        ctx.fillStyle = "#38d9ff";
        ctx.fillRect(x + 4, y + 6, c.w - 8, 6);
        ctx.fillStyle = "#ffbe2e";
        ctx.fillRect(x + 4, y + 14, c.w - 8, 6);
        ctx.fillStyle = "#38ef7d";
        ctx.fillRect(x + 4, y + 22, c.w - 8, 6);
        ctx.restore();
      }

      // Bonus Surge Orbs
      for (const o of level.orbs) {
        if (o.collected) continue;
        const bob = Math.sin(time * 4.8 + o.bobPhase) * 6;
        const y = o.y + bob;

        ctx.save();
        ctx.shadowColor = "#ffbe2e";
        ctx.shadowBlur = 16;
        ctx.fillStyle = "#ffbe2e";
        ctx.beginPath();
        ctx.arc(o.x, y, o.r, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = "#fff9db";
        ctx.beginPath();
        ctx.arc(o.x - 3, y - 3, o.r * 0.45, 0, Math.PI * 2);
        ctx.fill();

        // Orbiting ring
        ctx.shadowBlur = 0;
        ctx.strokeStyle = "rgba(255, 224, 120, 0.75)";
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.ellipse(o.x, y, o.r + 5, o.r * 0.45, time * 2.5 + o.bobPhase, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
    }

    _drawSurvivors(ctx, level, time) {
      for (const s of level.survivors) {
        if (s.rescued) continue;
        const cx = s.x + s.w * 0.5;
        const wave = Math.sin(time * 7 + s.wavePhase);

        ctx.save();
        // Warm amber distress beacon aura
        const pulse = 0.25 + Math.sin(time * 4.5 + s.wavePhase) * 0.14;
        const aura = ctx.createRadialGradient(cx, s.y + 22, 6, cx, s.y + 22, 54);
        aura.addColorStop(0, `rgba(255, 165, 50, ${pulse})`);
        aura.addColorStop(1, "rgba(255, 165, 50, 0)");
        ctx.fillStyle = aura;
        ctx.beginPath();
        ctx.arc(cx, s.y + 22, 54, 0, Math.PI * 2);
        ctx.fill();

        // Body jacket (safety orange)
        ctx.fillStyle = "#ff8c2b";
        ctx.fillRect(s.x + 6, s.y + 16, 16, 18);
        // Reflective vest stripe
        ctx.fillStyle = "#fff1b8";
        ctx.fillRect(s.x + 6, s.y + 24, 16, 3);
        // Legs
        ctx.fillStyle = "#22344d";
        ctx.fillRect(s.x + 7, s.y + 34, 6, 10);
        ctx.fillRect(s.x + 15, s.y + 34, 6, 10);
        // Waving arm
        ctx.strokeStyle = "#ff8c2b";
        ctx.lineWidth = 4;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(s.x + 21, s.y + 19);
        ctx.lineTo(s.x + 28, s.y + 8 + wave * 6);
        ctx.stroke();

        // Head + hard hat
        ctx.fillStyle = "#f2c6a0";
        ctx.beginPath();
        ctx.arc(cx, s.y + 10, 7, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#ffbe2e";
        ctx.beginPath();
        ctx.arc(cx, s.y + 8, 8, Math.PI, 0);
        ctx.fill();
        ctx.fillRect(cx - 9, s.y + 7, 18, 2.5);

        // Floating SOS marker
        const labelY = s.y - 12 + Math.sin(time * 5 + s.wavePhase) * 3;
        ctx.font = "bold 11px Segoe UI, sans-serif";
        ctx.textAlign = "center";
        ctx.fillStyle = "#ffbe2e";
        ctx.fillText("HELP!", cx, labelY);
        ctx.restore();
      }
    }

    _drawDrones(ctx, level, time) {
      for (const d of level.drones) {
        const cx = d.x + d.w * 0.5;
        const cy = d.y + d.h * 0.5;
        const stunned = d.stunTimer > 0;

        ctx.save();
        // Shadow/glow under drone
        ctx.fillStyle = stunned ? "rgba(56, 217, 255, 0.25)" : "rgba(255, 77, 109, 0.28)";
        ctx.beginPath();
        ctx.ellipse(cx, cy + 16, 18, 5, 0, 0, Math.PI * 2);
        ctx.fill();

        // Rotor blades
        const rotorW = 14 + Math.sin(time * 48) * 5;
        ctx.strokeStyle = stunned ? "#6d98b5" : "#d0e7ff";
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(cx - 16 - rotorW * 0.5, d.y - 2);
        ctx.lineTo(cx - 16 + rotorW * 0.5, d.y - 2);
        ctx.moveTo(cx + 16 - rotorW * 0.5, d.y - 2);
        ctx.lineTo(cx + 16 + rotorW * 0.5, d.y - 2);
        ctx.stroke();

        // Drone chassis
        ctx.fillStyle = stunned ? "#2c3f57" : "#3a1e30";
        ctx.beginPath();
        ctx.roundRect(d.x, d.y + 3, d.w, d.h - 4, 8);
        ctx.fill();
        ctx.strokeStyle = stunned ? "#38d9ff" : "#ff4d6d";
        ctx.lineWidth = 2;
        ctx.stroke();

        // Eye visor
        const eyeX = cx + d.dir * 8;
        ctx.shadowColor = stunned ? "#38d9ff" : "#ff4d6d";
        ctx.shadowBlur = 10;
        ctx.fillStyle = stunned ? "#38d9ff" : "#ff4d6d";
        ctx.beginPath();
        ctx.arc(eyeX, cy + 2, 5, 0, Math.PI * 2);
        ctx.fill();

        // Stun spark label
        if (stunned) {
          ctx.shadowBlur = 0;
          ctx.font = "bold 10px Segoe UI, sans-serif";
          ctx.textAlign = "center";
          ctx.fillStyle = "#8beeff";
          ctx.fillText("STUN", cx, d.y - 8);
        }
        ctx.restore();
      }
    }

    _drawPlayer(ctx, player, time, dashReadyRatio) {
      // Dash afterimages
      for (const img of player.afterimages) {
        ctx.save();
        ctx.globalAlpha = img.alpha * 0.48;
        ctx.fillStyle = "#38d9ff";
        ctx.beginPath();
        ctx.roundRect(img.x, img.y, player.w, player.h, 8);
        ctx.fill();
        ctx.restore();
      }

      // Invulnerability flicker
      if (player.invulnTimer > 0 && Math.floor(time * 18) % 2 === 0) {
        return;
      }

      const cx = player.cx;
      const bottomY = player.y + player.h;

      ctx.save();
      // Dynamic cyan scarf ribbon
      if (player.scarfTrail.length > 1) {
        ctx.strokeStyle = player.dashTimer > 0 ? "#fff5b8" : "#38d9ff";
        ctx.lineWidth = 5;
        ctx.lineCap = "round";
        ctx.lineJoin = "round";
        ctx.beginPath();
        ctx.moveTo(player.scarfTrail[0].x, player.scarfTrail[0].y);
        for (let i = 1; i < player.scarfTrail.length; i++) {
          ctx.lineTo(player.scarfTrail[i].x, player.scarfTrail[i].y + i * 0.9);
        }
        ctx.stroke();
      }

      ctx.translate(cx, bottomY);
      ctx.scale(player.squashX * player.facing, player.squashY);

      // Feet / run stride
      const moving = Math.abs(player.vx) > 20 && player.grounded;
      const stride = moving ? Math.sin(player.animTime * 16) * 6 : 0;

      // Legs
      ctx.fillStyle = "#172a42";
      ctx.fillRect(-10 + stride * 0.6, -14, 7, 14);
      ctx.fillRect(3 - stride * 0.6, -14, 7, 14);
      // Boots with cyan sole
      ctx.fillStyle = "#38d9ff";
      ctx.fillRect(-11 + stride * 0.6, -3, 9, 3);
      ctx.fillRect(2 - stride * 0.6, -3, 9, 3);

      // Power backpack
      ctx.fillStyle = "#263f5d";
      ctx.fillRect(-18, -32, 9, 17);
      ctx.fillStyle = dashReadyRatio >= 1 ? "#38d9ff" : "#ffbe2e";
      ctx.fillRect(-16, -29, 5, 11 * Math.max(0.2, dashReadyRatio));

      // Torso armor
      ctx.fillStyle = player.dashTimer > 0 ? "#8beeff" : "#e5f4ff";
      ctx.beginPath();
      ctx.roundRect(-12, -33, 24, 21, 5);
      ctx.fill();
      ctx.fillStyle = "#ffbe2e";
      ctx.fillRect(-7, -28, 14, 5);

      // Head / rescue helmet
      ctx.fillStyle = "#182c45";
      ctx.beginPath();
      ctx.roundRect(-12, -46, 24, 17, 7);
      ctx.fill();
      // Visor glow
      ctx.shadowColor = "#38d9ff";
      ctx.shadowBlur = 10;
      ctx.fillStyle = "#38d9ff";
      ctx.beginPath();
      ctx.roundRect(-3, -42, 13, 8, 3);
      ctx.fill();
      ctx.shadowBlur = 0;

      // Helmet crest light
      ctx.fillStyle = "#ffbe2e";
      ctx.fillRect(-4, -49, 8, 4);

      ctx.restore();
    }

    _drawBeams(ctx, beams) {
      for (const b of beams) {
        const a = Math.max(0, b.life / b.maxLife);
        ctx.save();
        ctx.globalAlpha = a;
        ctx.strokeStyle = b.color;
        ctx.shadowColor = b.color;
        ctx.shadowBlur = 18;
        ctx.lineWidth = 6 * a + 2;
        ctx.beginPath();
        ctx.moveTo(b.fromX, b.fromY);
        ctx.lineTo(b.toX, b.toY);
        ctx.stroke();
        ctx.restore();
      }
    }

    _drawParticles(ctx, particles) {
      for (const pt of particles) {
        const a = Math.max(0, pt.life / pt.maxLife);
        ctx.save();
        ctx.globalAlpha = a;
        ctx.fillStyle = pt.color;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, pt.size * (0.4 + 0.6 * a), 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }

    _drawFloatingTexts(ctx, texts) {
      ctx.save();
      ctx.font = "800 15px Segoe UI, sans-serif";
      ctx.textAlign = "center";
      for (const t of texts) {
        const a = Math.max(0, Math.min(1, (t.life / t.maxLife) * 1.4));
        ctx.globalAlpha = a;
        ctx.fillStyle = "#040a14";
        ctx.fillText(t.text, t.x + 1, t.y + 1);
        ctx.fillStyle = t.color;
        ctx.fillText(t.text, t.x, t.y);
      }
      ctx.restore();
    }

    _drawRain(ctx, W, H, time) {
      ctx.save();
      ctx.strokeStyle = "rgba(180, 225, 255, 0.12)";
      ctx.lineWidth = 1;
      for (const drop of this.rainDrops) {
        const y = (drop.y + time * drop.speed) % (H + 40) - 20;
        const x = (drop.x - time * 95 + W * 4) % W;
        ctx.globalAlpha = drop.alpha;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x - 4, y + drop.len);
        ctx.stroke();
      }
      ctx.restore();
    }

    _drawLightingOverlay(ctx, W, H, theme, powerRatio, damageFlash) {
      // Soft blackout vignette that lifts as relays are powered
      const darkAlpha = Math.max(0.08, theme.ambientDarkness * (1 - powerRatio * 0.72));
      const vignette = ctx.createRadialGradient(W * 0.5, H * 0.5, H * 0.25, W * 0.5, H * 0.5, W * 0.72);
      vignette.addColorStop(0, "rgba(0, 0, 0, 0)");
      vignette.addColorStop(1, `rgba(2, 6, 14, ${darkAlpha.toFixed(3)})`);
      ctx.fillStyle = vignette;
      ctx.fillRect(0, 0, W, H);

      if (damageFlash > 0) {
        ctx.fillStyle = `rgba(255, 50, 85, ${(damageFlash * 0.35).toFixed(3)})`;
        ctx.fillRect(0, 0, W, H);
      }
    }

    _drawObjectivePointers(ctx, W, H, state) {
      const cam = state.camera;
      const targets = [];

      for (const r of state.level.relays) {
        if (!r.powered) targets.push({ x: r.x + r.w * 0.5, y: r.y + r.h * 0.5, color: "#38d9ff", label: "RELAY" });
      }
      for (const s of state.level.survivors) {
        if (!s.rescued) targets.push({ x: s.x + s.w * 0.5, y: s.y + s.h * 0.5, color: "#ffbe2e", label: "SOS" });
      }
      if (state.exitUnlocked) {
        const ex = state.level.exit;
        targets.push({ x: ex.x + ex.w * 0.5, y: ex.y + ex.h * 0.5, color: "#38ef7d", label: "EXIT" });
      }

      // Draw up to 2 subtle edge arrows for off-screen targets
      let drawn = 0;
      for (const t of targets) {
        if (drawn >= 2) break;
        const sx = t.x - cam.x;
        const sy = t.y - cam.y;
        if (sx >= 30 && sx <= W - 30 && sy >= 75 && sy <= H - 30) continue;

        const clampedX = Math.max(38, Math.min(W - 38, sx));
        const clampedY = Math.max(92, Math.min(H - 36, sy));
        const angle = Math.atan2(sy - H * 0.5, sx - W * 0.5);

        ctx.save();
        ctx.translate(clampedX, clampedY);
        ctx.fillStyle = "rgba(8, 17, 31, 0.78)";
        ctx.strokeStyle = t.color;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.roundRect(-24, -12, 48, 24, 12);
        ctx.fill();
        ctx.stroke();

        ctx.font = "bold 9px Segoe UI, sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillStyle = t.color;
        ctx.fillText(t.label, 0, 0.5);

        // Tiny direction tip
        ctx.rotate(angle);
        ctx.fillStyle = t.color;
        ctx.beginPath();
        ctx.moveTo(28, 0);
        ctx.lineTo(22, -4);
        ctx.lineTo(22, 4);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
        drawn++;
      }
    }

    _drawHUD(ctx, W, H, state, powerRatio) {
      const level = state.level;
      const powered = level.relays.filter((r) => r.powered).length;
      const rescued = level.survivors.filter((s) => s.rescued).length;

      ctx.save();
      // Left status pill
      ctx.fillStyle = "rgba(6, 15, 29, 0.76)";
      ctx.strokeStyle = "rgba(56, 217, 255, 0.32)";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.roundRect(16, 14, 344, 58, 12);
      ctx.fill();
      ctx.stroke();

      // Health shield pips
      for (let i = 0; i < state.player.maxHealth; i++) {
        const px = 30 + i * 24;
        const py = 27;
        const alive = i < state.player.health;
        ctx.fillStyle = alive ? "#38ef7d" : "rgba(255, 255, 255, 0.14)";
        ctx.beginPath();
        ctx.roundRect(px, py, 18, 12, 4);
        ctx.fill();
      }

      // Dash meter under HP
      const dashPct = Math.max(0, Math.min(1, state.dashReadyRatio));
      ctx.fillStyle = "rgba(255, 255, 255, 0.12)";
      ctx.fillRect(30, 48, 66, 6);
      ctx.fillStyle = dashPct >= 1 ? "#38d9ff" : "#ffbe2e";
      ctx.fillRect(30, 48, 66 * dashPct, 6);
      ctx.font = "700 9px Segoe UI, sans-serif";
      ctx.fillStyle = "#8ea9c4";
      ctx.textAlign = "left";
      ctx.fillText("ARC", 102, 54);

      // Objective counters inside left pill
      const drawCounter = (x, label, value, color) => {
        ctx.font = "700 10px Segoe UI, sans-serif";
        ctx.fillStyle = "#8ea9c4";
        ctx.fillText(label, x, 31);
        ctx.font = "800 16px Segoe UI, sans-serif";
        ctx.fillStyle = color;
        ctx.fillText(value, x, 52);
      };

      drawCounter(142, "CELLS", `${state.cellsCarried}`, "#38d9ff");
      drawCounter(202, "RELAYS", `${powered}/${level.relays.length}`, powered === level.relays.length ? "#38ef7d" : "#ffbe2e");
      drawCounter(274, "RESCUE", `${rescued}/${level.survivors.length}`, rescued === level.survivors.length ? "#38ef7d" : "#ff9a36");

      // Center sector pill + grid progress bar
      ctx.fillStyle = "rgba(6, 15, 29, 0.72)";
      ctx.strokeStyle = "rgba(255, 255, 255, 0.16)";
      ctx.beginPath();
      ctx.roundRect(W * 0.5 - 120, 14, 240, 48, 12);
      ctx.fill();
      ctx.stroke();

      ctx.font = "800 12px Segoe UI, sans-serif";
      ctx.textAlign = "center";
      ctx.fillStyle = state.exitUnlocked ? "#38ef7d" : "#e9f5ff";
      ctx.fillText(`${level.code} · ${level.name.toUpperCase()}`, W * 0.5, 33);

      // Progress bar
      ctx.fillStyle = "rgba(255, 255, 255, 0.14)";
      ctx.fillRect(W * 0.5 - 88, 44, 176, 5);
      ctx.fillStyle = state.exitUnlocked ? "#38ef7d" : "#38d9ff";
      ctx.fillRect(W * 0.5 - 88, 44, 176 * powerRatio, 5);

      // Score & timer pill (shifted left of quick icon buttons)
      ctx.fillStyle = "rgba(6, 15, 29, 0.76)";
      ctx.strokeStyle = "rgba(255, 190, 46, 0.3)";
      ctx.beginPath();
      ctx.roundRect(W - 322, 14, 168, 48, 12);
      ctx.fill();
      ctx.stroke();

      ctx.textAlign = "left";
      ctx.font = "700 10px Segoe UI, sans-serif";
      ctx.fillStyle = "#8ea9c4";
      ctx.fillText("SCORE", W - 306, 30);
      ctx.fillText("TIME", W - 216, 30);

      ctx.font = "800 16px Segoe UI, sans-serif";
      ctx.fillStyle = "#ffbe2e";
      ctx.fillText(`${state.score}`, W - 306, 49);
      ctx.fillStyle = "#e9f5ff";
      ctx.fillText(this._formatTime(state.elapsed), W - 216, 49);

      // Brief hint banner at sector start or when exit unlocks
      if (state.bannerTimer > 0 && state.bannerText) {
        const a = Math.min(1, state.bannerTimer * 1.4);
        ctx.globalAlpha = a;
        ctx.fillStyle = "rgba(6, 15, 29, 0.82)";
        ctx.strokeStyle = state.exitUnlocked ? "#38ef7d" : "#38d9ff";
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.roundRect(W * 0.5 - 240, H - 64, 480, 38, 19);
        ctx.fill();
        ctx.stroke();

        ctx.font = "700 13px Segoe UI, sans-serif";
        ctx.textAlign = "center";
        ctx.fillStyle = "#f0f8ff";
        ctx.fillText(state.bannerText, W * 0.5, H - 40);
      }

      ctx.restore();
    }

    _formatTime(sec) {
      const s = Math.max(0, Math.floor(sec));
      const m = Math.floor(s / 60);
      const r = s % 60;
      return `${m}:${r < 10 ? "0" : ""}${r}`;
    }
  }

  PR.Renderer = Renderer;
})(window.PowerRescue);
