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
      this.farBuildings = this._generateBuildings(22, 130, 290, 0.35);
      this.midBuildings = this._generateBuildings(18, 95, 220, 0.6);

      // Deterministic moving road vehicles (ambulances, fire/utility trucks, cars)
      this.bgVehicles = [
        { type: "ambulance", lane: 0, offset: 80, speed: 68 },
        { type: "car", lane: 0, offset: 490, speed: 84 },
        { type: "fire", lane: 0, offset: 910, speed: 60 },
        { type: "car", lane: 0, offset: 1320, speed: 78 },
        { type: "ambulance", lane: 1, offset: 260, speed: -72 },
        { type: "car", lane: 1, offset: 690, speed: -90 },
        { type: "utility", lane: 1, offset: 1120, speed: -64 },
        { type: "car", lane: 1, offset: 1520, speed: -82 },
      ];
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

      const sourceOnline = !level.powerSource || level.powerSource.online;
      const totalRelays = level.relays.length;
      const poweredRelays = level.relays.filter((r) => r.powered).length;
      const totalWeight = 1 + totalRelays * 2;
      const activeWeight = (sourceOnline ? 1 : 0) + poweredRelays * 2;
      const powerRatio = activeWeight / totalWeight;

      ctx.save();
      ctx.clearRect(0, 0, W, H);

      // 1. Sky gradient + parallax city skyline
      this._drawBackground(ctx, W, H, state.camera, theme, time, powerRatio);

      // 2. Camera transform with screen shake
      const shakeX = state.shakeTimer > 0 ? (Math.random() * 2 - 1) * state.shakeMagnitude : 0;
      const shakeY = state.shakeTimer > 0 ? (Math.random() * 2 - 1) * state.shakeMagnitude : 0;

      ctx.save();
      ctx.translate(Math.round(-state.camera.x + shakeX), Math.round(-state.camera.y + shakeY));

      // 2.5. City, Power Station, Substation & Critical Facility landmarks (behind playfield)
      this._drawLandmarks(ctx, level, time, powerRatio);

      // 3. Conduits behind platforms
      this._drawConduits(ctx, level, time);

      // 3.5. Interactive Cable Junctions
      if (level.junctions) {
        this._drawJunctions(ctx, level.junctions, time);
      }

      // 4. Platforms
      this._drawPlatforms(ctx, level, theme);

      // 4.5. Static Obstacles & Temporary Surge-Lock Barriers
      if (level.blockers) {
        this._drawBlockers(ctx, level.blockers);
      }
      if (level.tempBlockers) {
        this._drawTempBlockers(ctx, level.tempBlockers, time);
      }

      // 5. Jump pads
      this._drawJumpPads(ctx, level, time);

      // 6. Extraction gate
      this._drawExitGate(ctx, level, state.exitUnlocked, time);

      // 6.5. Interactive Main Power Station generator / root electricity source
      if (level.powerSource) {
        this._drawPowerSource(ctx, level.powerSource, time);
      }

      // 7. Relays
      this._drawRelays(ctx, level, time);

      // 8. Hazards & Moving Electrical Arcs
      this._drawHazards(ctx, level, time);
      if (level.movingArcs) {
        this._drawMovingArcs(ctx, level.movingArcs, time);
      }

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

      // 13.5. Selection / hover reticle on electrical connection points
      if (state.selectedNode && state.selectedNode.item) {
        this._drawSelectionReticle(ctx, state.selectedNode.item, state.selectedInRange, time);
      }

      // 14. Floating score / status texts
      this._drawFloatingTexts(ctx, state.floatingTexts);

      ctx.restore();

      // 15. Subtle atmospheric rain + dynamic blackout vignette
      this._drawRain(ctx, W, H, time);
      this._drawLightingOverlay(ctx, W, H, theme, powerRatio, state.damageFlash);

      // 16. Off-screen objective indicators + toast banner (HUD is crisp HTML/CSS overlay)
      if (state.mode === "playing" || state.mode === "paused") {
        this._drawObjectivePointers(ctx, W, H, state);
        this._drawBanner(ctx, W, H, state);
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

      // Parallax far skyline (distant tall towers)
      this._drawBuildingLayer(ctx, W, H, this.farBuildings, camera.x * 0.1, "#071324", powerRatio * 0.6, time);

      // Midground city skyline anchored above the city road deck
      const roadTopY = H - 84;
      this._drawBuildingLayer(ctx, W, H - 84, this.midBuildings, camera.x * 0.18, "#0b192e", powerRatio * 0.85, time);

      // Signature background city districts: Power Stations, Hospitals & Emergency Centres
      this._drawBgCityDistrict(ctx, W, roadTopY, camera.x * 0.22, time, powerRatio);

      // Distant storm lightning glow during low-power blackout
      if (powerRatio < 1) {
        const flashPhase = Math.sin(time * 0.7) * Math.sin(time * 3.1) * Math.sin(time * 7.9);
        if (flashPhase > 0.92) {
          ctx.fillStyle = `rgba(180, 225, 255, ${(0.09 * (1 - powerRatio)).toFixed(3)})`;
          ctx.fillRect(0, 0, W, H * 0.65);
        }
      }

      // Multi-tier lattice electrical transmission towers & energized catenary lines
      this._drawTransmissionLines(ctx, W, roadTopY, camera.x * 0.34, time, powerRatio);

      // Elevated city highway/road with streetlights & moving emergency vehicles
      this._drawCityRoad(ctx, W, H, roadTopY, camera.x * 0.42, time, powerRatio);
    }

    _drawBgCityDistrict(ctx, W, baseY, scrollX, time, powerRatio) {
      const span = 1800;
      const items = [
        { kind: "power_station", ox: 60, w: 300, h: 240, label: "POWER STATION" },
        { kind: "hospital", ox: 540, w: 230, h: 255, label: "HOSPITAL" },
        { kind: "emergency", ox: 940, w: 210, h: 175, label: "EMERGENCY CTR" },
        { kind: "hospital", ox: 1320, w: 210, h: 215, label: "MEDICAL CTR" },
        { kind: "power_station", ox: 1565, w: 215, h: 195, label: "PLANT WEST" },
      ];

      // Repeat across visible viewport width
      const startLoop = Math.floor((scrollX - 400) / span);
      for (let loop = startLoop; loop <= startLoop + 2; loop++) {
        for (const item of items) {
          const sx = loop * span + item.ox - scrollX;
          if (sx > W + 120 || sx + item.w < -120) continue;

          ctx.save();
          if (item.kind === "power_station") {
            this._drawBgPowerStation(ctx, sx, baseY, item.w, item.h, time, powerRatio, item.label);
          } else if (item.kind === "hospital") {
            this._drawBgHospital(ctx, sx, baseY, item.w, item.h, time, powerRatio, item.label);
          } else if (item.kind === "emergency") {
            this._drawBgEmergencyCentre(ctx, sx, baseY, item.w, item.h, time, powerRatio, item.label);
          }
          ctx.restore();
        }
      }
    }

    _drawBgPowerStation(ctx, x, baseY, w, h, time, powerRatio, label) {
      const powered = powerRatio > 0.35;

      // Tall industrial smokestack behind turbine hall
      const stackX = x + w * 0.82;
      const stackH = h * 1.12;
      ctx.fillStyle = "#101e31";
      ctx.beginPath();
      ctx.moveTo(stackX - 16, baseY);
      ctx.lineTo(stackX - 9, baseY - stackH);
      ctx.lineTo(stackX + 9, baseY - stackH);
      ctx.lineTo(stackX + 16, baseY);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = "rgba(255, 77, 109, 0.5)";
      ctx.fillRect(stackX - 10, baseY - stackH + 10, 20, 7);
      ctx.fillRect(stackX - 11, baseY - stackH + 26, 22, 6);
      const beacon = Math.sin(time * 3.4 + x) > 0;
      ctx.fillStyle = beacon ? "#ff4d6d" : "rgba(255, 77, 109, 0.2)";
      ctx.beginPath();
      ctx.arc(stackX, baseY - stackH - 4, 3.5, 0, Math.PI * 2);
      ctx.fill();

      // Twin hyperbolic cooling towers
      for (let i = 0; i < 2; i++) {
        const tx = x + w * (0.22 + i * 0.32);
        const tw = w * 0.26;
        const th = h * 0.9;
        ctx.fillStyle = "#132338";
        ctx.beginPath();
        ctx.moveTo(tx - tw * 0.58, baseY);
        ctx.quadraticCurveTo(tx - tw * 0.32, baseY - th * 0.55, tx - tw * 0.36, baseY - th);
        ctx.lineTo(tx + tw * 0.36, baseY - th);
        ctx.quadraticCurveTo(tx + tw * 0.32, baseY - th * 0.55, tx + tw * 0.58, baseY);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = "rgba(120, 170, 215, 0.14)";
        ctx.lineWidth = 1.2;
        ctx.stroke();

        // Top warning rim
        ctx.fillStyle = powered ? "rgba(56, 217, 255, 0.45)" : "rgba(255, 190, 46, 0.35)";
        ctx.fillRect(tx - tw * 0.35, baseY - th + 8, tw * 0.7, 5);

        // Multi-puff rising steam
        const puffs = powered ? 4 : 2;
        for (let p = 0; p < puffs; p++) {
          const prog = (time * 0.22 + p / puffs + i * 0.3) % 1;
          ctx.fillStyle = `rgba(195, 222, 245, ${((powered ? 0.15 : 0.08) * (1 - prog)).toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(tx + prog * 34 + Math.sin(prog * 6) * 5, baseY - th - 12 - prog * 54, 14 + prog * 24, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Main turbine hall
      const hallH = h * 0.44;
      const hallY = baseY - hallH;
      ctx.fillStyle = "#0f1e31";
      ctx.fillRect(x, hallY, w * 0.9, hallH);
      ctx.fillStyle = "#223b59";
      ctx.fillRect(x, hallY, w * 0.9, 6);

      // Lit industrial windows inside turbine hall
      const winColor = powered ? "rgba(56, 217, 255, 0.5)" : "rgba(255, 175, 65, 0.28)";
      for (let wx = x + 14; wx < x + w * 0.84; wx += 26) {
        ctx.fillStyle = winColor;
        ctx.fillRect(wx, hallY + 18, 16, 24);
      }

      // High-voltage roof busbar rack
      ctx.strokeStyle = "rgba(130, 180, 225, 0.28)";
      ctx.lineWidth = 1.6;
      ctx.strokeRect(x + w * 0.06, hallY - 22, w * 0.32, 22);

      // Subtle architectural sign
      ctx.font = "700 9px Segoe UI, sans-serif";
      ctx.textAlign = "center";
      ctx.fillStyle = powered ? "rgba(120, 232, 255, 0.8)" : "rgba(255, 190, 80, 0.62)";
      ctx.fillText(label, x + w * 0.45, hallY - 6);
    }

    _drawBgHospital(ctx, x, baseY, w, h, time, powerRatio, label) {
      const powered = powerRatio > 0.2;
      const wingW = w * 0.24;
      const sideH = h * 0.62;
      const centerX = x + wingW;
      const centerW = w - wingW * 2;
      const topY = baseY - h;

      // Side wings
      ctx.fillStyle = "#0e1d30";
      ctx.fillRect(x, baseY - sideH, wingW + 2, sideH);
      ctx.fillRect(x + w - wingW - 2, baseY - sideH, wingW + 2, sideH);

      // Central medical tower
      ctx.fillStyle = powered ? "#172d47" : "#102034";
      ctx.fillRect(centerX, topY, centerW, h);
      ctx.strokeStyle = powered ? "rgba(210, 240, 255, 0.26)" : "rgba(140, 170, 200, 0.14)";
      ctx.lineWidth = 1.5;
      ctx.strokeRect(centerX, topY, centerW, h);

      // Rooftop Helipad deck + blinking corner beacons
      ctx.fillStyle = "#1f3652";
      ctx.fillRect(centerX + 10, topY - 8, centerW - 20, 8);
      ctx.font = "800 9px Segoe UI, sans-serif";
      ctx.textAlign = "center";
      ctx.fillStyle = powered ? "#ffbe2e" : "rgba(255, 190, 46, 0.45)";
      ctx.fillText("H", centerX + centerW * 0.5, topY - 12);
      const padBlink = Math.sin(time * 5 + x) > 0;
      ctx.fillStyle = padBlink ? "#38ef7d" : "rgba(56, 239, 125, 0.2)";
      ctx.beginPath();
      ctx.arc(centerX + 12, topY - 10, 2.5, 0, Math.PI * 2);
      ctx.arc(centerX + centerW - 12, topY - 10, 2.5, 0, Math.PI * 2);
      ctx.fill();

      // Prominent red/white Emergency Medical Cross emblem
      const crossX = centerX + centerW * 0.5;
      const crossY = topY + 38;
      const pulse = Math.sin(time * 4.2 + x) > -0.15;
      ctx.save();
      ctx.fillStyle = powered ? "rgba(245, 252, 255, 0.92)" : "rgba(220, 235, 245, 0.34)";
      ctx.beginPath();
      ctx.arc(crossX, crossY, 19, 0, Math.PI * 2);
      ctx.fill();

      ctx.shadowColor = "#ff3b5c";
      ctx.shadowBlur = powered ? 14 : pulse ? 8 : 0;
      ctx.fillStyle = powered || pulse ? "#ff3b5c" : "#6c1f2e";
      ctx.fillRect(crossX - 4.5, crossY - 12, 9, 24);
      ctx.fillRect(crossX - 12, crossY - 4.5, 24, 9);
      ctx.restore();

      // Central ward windows
      const cols = Math.max(3, Math.floor((centerW - 22) / 22));
      const rows = Math.max(4, Math.floor((h - 90) / 24));
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const wx = centerX + 13 + c * 22;
          const wy = topY + 72 + r * 24;
          if (powered) {
            ctx.fillStyle = (r + c) % 3 === 0 ? "rgba(255, 232, 165, 0.65)" : "rgba(170, 235, 255, 0.55)";
          } else {
            ctx.fillStyle = r % 2 === 0 && c === 1 ? "rgba(255, 92, 118, 0.35)" : "rgba(15, 28, 45, 0.5)";
          }
          ctx.fillRect(wx, wy, 13, 13);
        }
      }

      // Wing windows
      for (const sideX of [x + 10, x + w - wingW + 10]) {
        for (let r = 0; r < 4; r++) {
          ctx.fillStyle = powered ? "rgba(190, 238, 255, 0.44)" : "rgba(20, 36, 56, 0.48)";
          ctx.fillRect(sideX, baseY - sideH + 18 + r * 26, wingW - 20, 12);
        }
      }

      // Ground-level Emergency Ambulance Bay awning
      ctx.fillStyle = powered ? "rgba(56, 239, 125, 0.6)" : "rgba(255, 65, 95, 0.55)";
      ctx.fillRect(centerX + 8, baseY - 22, centerW - 16, 4);

      ctx.font = "800 9px Segoe UI, sans-serif";
      ctx.textAlign = "center";
      ctx.fillStyle = powered ? "rgba(255, 130, 152, 0.9)" : "rgba(255, 115, 135, 0.6)";
      ctx.fillText(label, crossX, topY - 22);
    }

    _drawBgEmergencyCentre(ctx, x, baseY, w, h, time, powerRatio, label) {
      const powered = powerRatio > 0.2;
      const topY = baseY - h;
      const cx = x + w * 0.5;

      // Dispatch antenna mast
      ctx.strokeStyle = "rgba(140, 190, 235, 0.32)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(cx - 14, topY);
      ctx.lineTo(cx, topY - 58);
      ctx.lineTo(cx + 14, topY);
      ctx.stroke();

      // Radio signal pulses
      if (powered) {
        for (let r = 0; r < 2; r++) {
          const prog = (time * 0.8 + r * 0.5) % 1;
          ctx.strokeStyle = `rgba(56, 217, 255, ${(0.45 * (1 - prog)).toFixed(3)})`;
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.arc(cx, topY - 58, 8 + prog * 34, 0, Math.PI * 2);
          ctx.stroke();
        }
      }

      // Main command headquarters block
      ctx.fillStyle = powered ? "#17253d" : "#10192b";
      ctx.fillRect(x, topY, w, h);
      ctx.strokeStyle = powered ? "rgba(255, 190, 46, 0.35)" : "rgba(140, 165, 200, 0.14)";
      ctx.lineWidth = 1.5;
      ctx.strokeRect(x, topY, w, h);

      // Alternating red & blue emergency light bar on roofline
      const swap = Math.sin(time * 8 + x) > 0;
      ctx.fillStyle = swap ? "#ff3b5c" : "#38aaff";
      ctx.fillRect(cx - 32, topY - 8, 28, 7);
      ctx.fillStyle = swap ? "#38aaff" : "#ff3b5c";
      ctx.fillRect(cx + 4, topY - 8, 28, 7);

      // Hazard accent band
      ctx.fillStyle = powered ? "rgba(255, 77, 109, 0.72)" : "rgba(255, 77, 109, 0.32)";
      ctx.fillRect(x, topY + 18, w, 7);

      // Command floor observation windows
      for (let wx = x + 16; wx < x + w - 24; wx += 30) {
        ctx.fillStyle = powered ? "rgba(56, 217, 255, 0.5)" : "rgba(255, 183, 3, 0.2)";
        ctx.fillRect(wx, topY + 38, 20, 18);
      }

      // Triple rescue vehicle garage bays
      const bayCount = 3;
      const bayW = (w - 36) / bayCount;
      for (let i = 0; i < bayCount; i++) {
        const bx = x + 12 + i * (bayW + 6);
        const by = baseY - 58;
        ctx.fillStyle = "#0a1322";
        ctx.fillRect(bx, by, bayW, 58);
        ctx.strokeStyle = "rgba(255, 190, 46, 0.35)";
        ctx.lineWidth = 1.2;
        ctx.strokeRect(bx, by, bayW, 58);
        // Subtle shutter slats
        ctx.fillStyle = "rgba(155, 185, 215, 0.12)";
        for (let sy = by + 10; sy < baseY; sy += 12) {
          ctx.fillRect(bx + 3, sy, bayW - 6, 2);
        }
      }

      ctx.font = "800 9px Segoe UI, sans-serif";
      ctx.textAlign = "center";
      ctx.fillStyle = powered ? "rgba(255, 210, 96, 0.88)" : "rgba(255, 185, 75, 0.58)";
      ctx.fillText(label, cx, topY - 14);
    }

    _drawTransmissionLines(ctx, W, baseY, scrollX, time, powerRatio) {
      const span = 390;
      const startIdx = Math.floor((scrollX - 180) / span);
      const endIdx = startIdx + Math.ceil(W / span) + 3;
      const towerH = 265;
      const armOffsets = [
        { dy: -towerH + 34, halfW: 34, sag: 34 },
        { dy: -towerH + 86, halfW: 48, sag: 40 },
        { dy: -towerH + 138, halfW: 40, sag: 32 },
      ];

      ctx.save();

      // 1. Draw continuous sagging catenary power lines between towers
      for (let i = startIdx; i < endIdx; i++) {
        const x1 = i * span - scrollX;
        const x2 = (i + 1) * span - scrollX;

        for (const arm of armOffsets) {
          for (const side of [-1, 1]) {
            const px1 = x1 + side * arm.halfW;
            const py1 = baseY + arm.dy + 12;
            const px2 = x2 + side * arm.halfW;
            const py2 = baseY + arm.dy + 12;
            const midX = (px1 + px2) * 0.5;
            const midY = (py1 + py2) * 0.5 + arm.sag;

            // Main wire
            ctx.strokeStyle = powerRatio > 0
              ? `rgba(72, 205, 255, ${(0.22 + powerRatio * 0.34).toFixed(2)})`
              : "rgba(110, 148, 186, 0.24)";
            ctx.lineWidth = powerRatio > 0 ? 1.8 : 1.3;
            ctx.beginPath();
            ctx.moveTo(px1, py1);
            ctx.quadraticCurveTo(midX, midY, px2, py2);
            ctx.stroke();

            // Traveling energy pulses along wires once power begins restoring
            if (powerRatio > 0) {
              const pulseT = (time * (0.42 + powerRatio * 0.38) + i * 0.27 + (side > 0 ? 0.5 : 0)) % 1;
              const inv = 1 - pulseT;
              const qx = inv * inv * px1 + 2 * inv * pulseT * midX + pulseT * pulseT * px2;
              const qy = inv * inv * py1 + 2 * inv * pulseT * midY + pulseT * pulseT * py2;
              ctx.fillStyle = "rgba(180, 248, 255, 0.85)";
              ctx.beginPath();
              ctx.arc(qx, qy, 2.6, 0, Math.PI * 2);
              ctx.fill();
            }
          }
        }
      }

      // 2. Draw steel lattice transmission pylons
      for (let i = startIdx; i <= endIdx; i++) {
        const tx = i * span - scrollX;
        const topY = baseY - towerH;

        ctx.strokeStyle = "rgba(95, 140, 186, 0.34)";
        ctx.lineWidth = 2;

        // Outer tapered legs
        ctx.beginPath();
        ctx.moveTo(tx - 30, baseY);
        ctx.lineTo(tx - 9, topY + 24);
        ctx.lineTo(tx, topY);
        ctx.lineTo(tx + 9, topY + 24);
        ctx.lineTo(tx + 30, baseY);
        ctx.stroke();

        // Horizontal struts & diagonal X-bracing
        ctx.lineWidth = 1.2;
        const levels = 6;
        for (let lv = 0; lv < levels; lv++) {
          const t0 = lv / levels;
          const t1 = (lv + 1) / levels;
          const y0 = baseY - t0 * (towerH - 24);
          const y1 = baseY - t1 * (towerH - 24);
          const hw0 = 30 - t0 * 21;
          const hw1 = 30 - t1 * 21;
          ctx.beginPath();
          ctx.moveTo(tx - hw0, y0);
          ctx.lineTo(tx + hw0, y0);
          ctx.moveTo(tx - hw0, y0);
          ctx.lineTo(tx + hw1, y1);
          ctx.moveTo(tx + hw0, y0);
          ctx.lineTo(tx - hw1, y1);
          ctx.stroke();
        }

        // Cross-arms + hanging ceramic insulators
        for (const arm of armOffsets) {
          const ay = baseY + arm.dy;
          ctx.strokeStyle = "rgba(110, 160, 206, 0.38)";
          ctx.lineWidth = 2.2;
          ctx.beginPath();
          ctx.moveTo(tx - arm.halfW, ay);
          ctx.lineTo(tx + arm.halfW, ay);
          ctx.stroke();

          for (const side of [-1, 1]) {
            const ix = tx + side * arm.halfW;
            ctx.fillStyle = powerRatio > 0 ? "#8ef4ff" : "#5e7f9e";
            ctx.fillRect(ix - 2, ay, 4, 12);
          }
        }
      }
      ctx.restore();
    }

    _drawCityRoad(ctx, W, H, roadTopY, scrollX, time, powerRatio) {
      const roadH = 44;
      const deckBottom = roadTopY + roadH;

      ctx.save();
      // Viaduct concrete pillars supporting the elevated city road
      const pillarSpan = 160;
      const startP = Math.floor((scrollX - 60) / pillarSpan);
      ctx.fillStyle = "#0d1a2c";
      for (let i = startP; i < startP + Math.ceil(W / pillarSpan) + 2; i++) {
        const px = i * pillarSpan - scrollX;
        ctx.fillRect(px, deckBottom, 22, H - deckBottom);
      }

      // Highway dark asphalt surface
      const roadGrad = ctx.createLinearGradient(0, roadTopY, 0, deckBottom);
      roadGrad.addColorStop(0, "#1d2939");
      roadGrad.addColorStop(0.5, "#111a26");
      roadGrad.addColorStop(1, "#0b121c");
      ctx.fillStyle = roadGrad;
      ctx.fillRect(0, roadTopY, W, roadH);

      // Guardrail curb top & bottom trim
      ctx.fillStyle = "#364c66";
      ctx.fillRect(0, roadTopY, W, 3);
      ctx.fillRect(0, deckBottom - 4, W, 5);

      // Dashed amber center lane markings
      const dashSpan = 64;
      const dashOffset = ((scrollX % dashSpan) + dashSpan) % dashSpan;
      ctx.fillStyle = powerRatio > 0.25 ? "rgba(255, 200, 72, 0.65)" : "rgba(255, 190, 70, 0.36)";
      for (let dx = -dashOffset; dx < W + dashSpan; dx += dashSpan) {
        ctx.fillRect(dx, roadTopY + roadH * 0.5 - 1.5, 32, 3);
      }

      // Highway streetlamps along top guardrail
      const lampSpan = 220;
      const startL = Math.floor((scrollX - 80) / lampSpan);
      for (let i = startL; i < startL + Math.ceil(W / lampSpan) + 2; i++) {
        const lx = i * lampSpan - scrollX;
        const lit = powerRatio > 0.1 || Math.sin(time * 12 + i * 2.1) > 0.65;
        ctx.strokeStyle = "#344e6e";
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(lx, roadTopY);
        ctx.lineTo(lx, roadTopY - 34);
        ctx.lineTo(lx + 12, roadTopY - 34);
        ctx.stroke();

        ctx.fillStyle = lit ? "#ffe89e" : "#3a5068";
        ctx.fillRect(lx + 9, roadTopY - 35, 8, 3);

        if (lit) {
          const cone = ctx.createLinearGradient(lx + 13, roadTopY - 32, lx + 13, deckBottom);
          cone.addColorStop(0, powerRatio > 0.25 ? "rgba(255, 224, 130, 0.25)" : "rgba(255, 210, 120, 0.12)");
          cone.addColorStop(1, "rgba(255, 224, 130, 0)");
          ctx.fillStyle = cone;
          ctx.beginPath();
          ctx.moveTo(lx + 8, roadTopY - 32);
          ctx.lineTo(lx + 18, roadTopY - 32);
          ctx.lineTo(lx + 38, roadTopY + roadH * 0.7);
          ctx.lineTo(lx - 12, roadTopY + roadH * 0.7);
          ctx.closePath();
          ctx.fill();
        }
      }

      // Animated traffic & emergency vehicles (ambulances, fire trucks, utility vans, cars)
      const wrapW = W + 520;
      for (const v of this.bgVehicles) {
        const rawX = v.offset + time * v.speed - scrollX * 0.35;
        const vx = ((rawX % wrapW) + wrapW) % wrapW - 220;
        const dir = v.speed >= 0 ? 1 : -1;
        const vy = v.lane === 0 ? roadTopY + 12 : roadTopY + 25;

        ctx.save();
        ctx.translate(vx, vy);
        if (dir < 0) ctx.scale(-1, 1);

        if (v.type === "ambulance") {
          ctx.fillStyle = "#e8f2fc";
          ctx.fillRect(-16, -9, 32, 12);
          ctx.fillStyle = "#ff3b5c";
          ctx.fillRect(-16, -3, 32, 3);
          const strobe = Math.sin(time * 14 + v.offset) > 0;
          ctx.fillStyle = strobe ? "#ff3b5c" : "#38d9ff";
          ctx.fillRect(-2, -12, 7, 3);
        } else if (v.type === "fire") {
          ctx.fillStyle = "#d93654";
          ctx.fillRect(-20, -10, 40, 13);
          ctx.fillStyle = "#ffbe2e";
          ctx.fillRect(-18, -5, 36, 2);
          const strobe = Math.sin(time * 13 + v.offset) > 0;
          ctx.fillStyle = strobe ? "#ff3b5c" : "#38aaff";
          ctx.fillRect(6, -13, 8, 3);
        } else if (v.type === "utility") {
          ctx.fillStyle = "#f4b429";
          ctx.fillRect(-16, -9, 32, 12);
          ctx.fillStyle = "#22344c";
          ctx.fillRect(4, -7, 9, 5);
          ctx.fillStyle = Math.sin(time * 10 + v.offset) > 0 ? "#ffe066" : "#805500";
          ctx.fillRect(-4, -12, 6, 3);
        } else {
          ctx.fillStyle = "#2c4666";
          ctx.fillRect(-11, -6, 22, 8);
          ctx.fillRect(-6, -10, 12, 5);
        }

        // Headlight cone & red taillight
        const frontX = v.type === "fire" ? 20 : v.type === "car" ? 11 : 16;
        const backX = -frontX;
        const beam = ctx.createLinearGradient(frontX, -1, frontX + 42, -1);
        beam.addColorStop(0, "rgba(255, 240, 185, 0.42)");
        beam.addColorStop(1, "rgba(255, 240, 185, 0)");
        ctx.fillStyle = beam;
        ctx.beginPath();
        ctx.moveTo(frontX, -4);
        ctx.lineTo(frontX + 42, -9);
        ctx.lineTo(frontX + 42, 5);
        ctx.lineTo(frontX, 2);
        ctx.closePath();
        ctx.fill();

        ctx.fillStyle = "#ff4d6d";
        ctx.fillRect(backX - 2, -4, 3, 4);
        ctx.restore();
      }
      ctx.restore();
    }

    _drawLandmarks(ctx, level, time, powerRatio) {
      if (!level.landmarks) return;
      const sourceOnline = !level.powerSource || level.powerSource.online;
      for (const lm of level.landmarks) {
        if (typeof lm.energized === "boolean") {
          var powered = lm.energized;
        } else {
          const relay = lm.relayId ? level.relays.find((r) => r.id === lm.relayId) : null;
          var powered =
            lm.kind === "power_station" && level.powerSource
              ? sourceOnline
              : relay
              ? sourceOnline && relay.powered
              : sourceOnline && powerRatio > 0.2;
        }

        ctx.save();
        switch (lm.kind) {
          case "power_station":
            this._drawPowerStation(ctx, lm, time, powered);
            break;
          case "substation":
            this._drawSubstation(ctx, lm, time, powered);
            break;
          case "hospital":
            this._drawHospital(ctx, lm, time, powered);
            break;
          case "water_plant":
            this._drawWaterPlant(ctx, lm, time, powered);
            break;
          case "comms_tower":
            this._drawCommsTower(ctx, lm, time, powered);
            break;
          case "fire_station":
            this._drawFireStation(ctx, lm, time, powered);
            break;
          case "metro_hub":
            this._drawMetroHub(ctx, lm, time, powered);
            break;
          case "streetlamp":
            this._drawStreetlamp(ctx, lm, time, powered);
            break;
        }
        ctx.restore();
      }
    }

    _drawJunctions(ctx, junctions, time) {
      for (const j of junctions) {
        const cx = j.x + j.w * 0.5;
        const cy = j.y + j.h * 0.5;
        const linked = j.connected;

        ctx.save();
        // Switchbox housing
        ctx.fillStyle = "#122134";
        ctx.beginPath();
        ctx.roundRect(j.x, j.y, j.w, j.h, 8);
        ctx.fill();
        ctx.strokeStyle = linked ? "#38ef7d" : "#ffbe2e";
        ctx.lineWidth = 2;
        ctx.stroke();

        // Left & right copper cable terminals
        ctx.fillStyle = "#ff9a36";
        ctx.fillRect(j.x + 6, cy - 5, 10, 10);
        ctx.fillRect(j.x + j.w - 16, cy - 5, 10, 10);

        if (linked) {
          // Solid glowing arc bridge
          ctx.shadowColor = "#38ef7d";
          ctx.shadowBlur = 12;
          ctx.strokeStyle = "#8beeff";
          ctx.lineWidth = 3.5;
          ctx.beginPath();
          ctx.moveTo(j.x + 15, cy);
          ctx.lineTo(j.x + j.w - 15, cy);
          ctx.stroke();
          ctx.shadowBlur = 0;
        } else {
          // Open gap with sparking amber arc
          const spark = Math.sin(time * 24 + j.x) * 3;
          ctx.strokeStyle = "#ffbe2e";
          ctx.lineWidth = 2;
          ctx.setLineDash([4, 4]);
          ctx.beginPath();
          ctx.moveTo(j.x + 16, cy);
          ctx.lineTo(cx, cy + spark);
          ctx.lineTo(j.x + j.w - 16, cy);
          ctx.stroke();
          ctx.setLineDash([]);
        }

        // Floating label
        const labelText = linked ? `${j.label} OK` : `LINK ${j.label}`;
        const labelY = j.y - 10 + (linked ? 0 : Math.sin(time * 5.5 + j.x) * 2.5);
        ctx.font = "800 9.5px Segoe UI, sans-serif";
        ctx.textAlign = "center";
        ctx.fillStyle = linked ? "#38ef7d" : "#ffbe2e";
        ctx.fillText(labelText, cx, labelY);
        ctx.restore();
      }
    }

    _drawFacilitySign(ctx, x, y, text, color, powered) {
      const fullText = `${powered ? "⚡ " : ""}${text} · ${powered ? "POWERED" : "NO POWER"}`;
      ctx.save();
      ctx.font = "800 9.5px Segoe UI, sans-serif";
      const tw = ctx.measureText(fullText).width + 16;
      ctx.fillStyle = "rgba(6, 13, 24, 0.86)";
      ctx.strokeStyle = powered ? color : "rgba(255, 77, 109, 0.65)";
      if (powered) {
        ctx.shadowColor = color;
        ctx.shadowBlur = 10;
      }
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.roundRect(x - tw * 0.5, y - 10, tw, 18, 4);
      ctx.fill();
      ctx.stroke();

      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillStyle = powered ? color : "#ff8da1";
      ctx.fillText(fullText, x, y - 0.5);
      ctx.restore();
    }

    _drawPowerStation(ctx, lm, time, powered) {
      const { x, y, w, h, label } = lm;
      const base = y + h;

      // Dual cooling towers
      const towerOffsets = [x + w * 0.22, x + w * 0.54];
      for (let i = 0; i < towerOffsets.length; i++) {
        const tx = towerOffsets[i];
        const tw = w * 0.24;
        const th = h * 0.88;
        ctx.fillStyle = "#162436";
        ctx.beginPath();
        ctx.moveTo(tx - tw * 0.62, base);
        ctx.quadraticCurveTo(tx - tw * 0.34, base - th * 0.55, tx - tw * 0.38, base - th);
        ctx.lineTo(tx + tw * 0.38, base - th);
        ctx.quadraticCurveTo(tx + tw * 0.34, base - th * 0.55, tx + tw * 0.62, base);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = "rgba(130, 175, 220, 0.16)";
        ctx.lineWidth = 1.5;
        ctx.stroke();

        // Hazard band near top of cooling tower
        ctx.fillStyle = powered ? "rgba(56, 217, 255, 0.45)" : "rgba(255, 183, 3, 0.42)";
        ctx.fillRect(tx - tw * 0.36, base - th + 12, tw * 0.72, 6);

        // Rising steam plumes
        const plumeCount = powered ? 4 : 2;
        for (let s = 0; s < plumeCount; s++) {
          const p = (time * (powered ? 0.32 : 0.18) + s / plumeCount + i * 0.25) % 1;
          ctx.fillStyle = `rgba(210, 232, 250, ${((powered ? 0.16 : 0.08) * (1 - p)).toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(tx + Math.sin(p * 5 + i) * 10 + p * 22, base - th - 10 - p * 46, 12 + p * 20, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Main turbine hall building
      const hallW = w * 0.92;
      const hallH = h * 0.46;
      const hx = x + w * 0.04;
      const hy = base - hallH;
      ctx.fillStyle = "#122133";
      ctx.fillRect(hx, hy, hallW, hallH);
      ctx.fillStyle = "#263f5b";
      ctx.fillRect(hx, hy, hallW, 8);

      // Turbine core glow strip
      const glowPulse = powered ? 0.65 + Math.sin(time * 6) * 0.2 : 0.22 + (Math.sin(time * 12) > 0 ? 0.18 : 0);
      ctx.fillStyle = powered
        ? `rgba(56, 217, 255, ${glowPulse.toFixed(2)})`
        : `rgba(255, 140, 43, ${glowPulse.toFixed(2)})`;
      ctx.fillRect(hx + 18, hy + 26, hallW - 36, 18);

      // High-voltage gantry bars on roof
      ctx.strokeStyle = "rgba(130, 175, 220, 0.28)";
      ctx.lineWidth = 2;
      ctx.strokeRect(hx + hallW - 58, hy - 28, 42, 28);

      // Hazard diagonal base bar
      ctx.fillStyle = "#ffb703";
      for (let bx = hx + 8; bx < hx + hallW - 14; bx += 22) {
        ctx.fillRect(bx, base - 10, 10, 5);
      }

      if (label) this._drawFacilitySign(ctx, x + w * 0.5, hy - 14, label, "#38d9ff", powered);
    }

    _drawSubstation(ctx, lm, time, powered) {
      const { x, y, w, h, label } = lm;
      const base = y + h;

      // Overhead steel gantry frame
      ctx.strokeStyle = "rgba(120, 170, 215, 0.35)";
      ctx.lineWidth = 3;
      ctx.strokeRect(x + 14, y + 18, w - 28, h - 18);
      ctx.beginPath();
      ctx.moveTo(x + 14, y + 48);
      ctx.lineTo(x + w - 14, y + 48);
      ctx.stroke();

      // Insulator bushings hanging from gantry
      for (let ix = x + 42; ix < x + w - 38; ix += 44) {
        ctx.fillStyle = powered ? "#7ef4ff" : "#5e7691";
        ctx.fillRect(ix - 3, y + 18, 6, 20);
        ctx.fillRect(ix - 7, y + 24, 14, 3);
        ctx.fillRect(ix - 7, y + 31, 14, 3);
      }

      // Twin ribbed transformer tanks
      for (const tx of [x + 34, x + w * 0.52]) {
        const tw = w * 0.28;
        const th = h * 0.48;
        const ty = base - th;
        ctx.fillStyle = "#16283d";
        ctx.fillRect(tx, ty, tw, th);
        ctx.strokeStyle = powered ? "rgba(56, 217, 255, 0.55)" : "rgba(255, 183, 3, 0.3)";
        ctx.lineWidth = 1.5;
        ctx.strokeRect(tx, ty, tw, th);

        // Cooling fins
        ctx.fillStyle = "#223b57";
        for (let fx = tx + 6; fx < tx + tw - 8; fx += 10) {
          ctx.fillRect(fx, ty + 10, 4, th - 18);
        }

        // Ceramic bushings on top
        ctx.fillStyle = "#b7d6f0";
        ctx.fillRect(tx + 10, ty - 14, 6, 14);
        ctx.fillRect(tx + tw - 16, ty - 14, 6, 14);

        // Electric hum glow when energized
        if (powered) {
          ctx.strokeStyle = `rgba(130, 240, 255, ${(0.45 + Math.sin(time * 22 + tx) * 0.28).toFixed(2)})`;
          ctx.lineWidth = 1.8;
          ctx.beginPath();
          ctx.moveTo(tx + 13, ty - 14);
          ctx.lineTo(tx + tw * 0.5, ty - 20 + Math.sin(time * 36) * 4);
          ctx.lineTo(tx + tw - 13, ty - 14);
          ctx.stroke();
        }
      }

      // Low perimeter chain-link yard fence
      ctx.strokeStyle = "rgba(170, 205, 235, 0.2)";
      ctx.lineWidth = 1;
      const fenceTop = base - 34;
      ctx.strokeRect(x + 4, fenceTop, w - 8, 34);
      for (let fx = x + 16; fx < x + w - 8; fx += 16) {
        ctx.beginPath();
        ctx.moveTo(fx, fenceTop);
        ctx.lineTo(fx, base);
        ctx.stroke();
      }

      if (label) this._drawFacilitySign(ctx, x + w * 0.5, y + 6, label, "#38d9ff", powered);
    }

    _drawHospital(ctx, lm, time, powered) {
      const { x, y, w, h, label } = lm;
      const base = y + h;

      // Clean multi-story medical facade
      ctx.fillStyle = powered ? "#1c334c" : "#111f31";
      ctx.fillRect(x, y + 26, w, h - 26);
      ctx.strokeStyle = powered ? "rgba(255, 255, 255, 0.35)" : "rgba(150, 175, 200, 0.16)";
      ctx.lineWidth = 2;
      ctx.strokeRect(x, y + 26, w, h - 26);

      // Rooftop mechanical unit + beacon
      ctx.fillStyle = "#1d314a";
      ctx.fillRect(x + w * 0.32, y + 6, w * 0.36, 20);

      // Iconic emergency red/white medical cross (flickers dim red during blackout!)
      const crossX = x + w * 0.5;
      const crossY = y + 62;
      const blink = Math.sin(time * 4.5) > 0;
      ctx.save();
      ctx.fillStyle = powered ? "#ffffff" : "rgba(255, 255, 255, 0.28)";
      ctx.beginPath();
      ctx.arc(crossX, crossY, 24, 0, Math.PI * 2);
      ctx.fill();

      ctx.shadowColor = "#ff3b5c";
      ctx.shadowBlur = powered ? 16 : blink ? 10 : 2;
      ctx.fillStyle = powered || blink ? "#ff3b5c" : "#6e1b2a";
      ctx.fillRect(crossX - 6, crossY - 15, 12, 30);
      ctx.fillRect(crossX - 15, crossY - 6, 30, 12);
      ctx.restore();

      // Hospital ward windows
      const cols = Math.max(4, Math.floor((w - 36) / 34));
      for (let r = 0; r < 3; r++) {
        for (let c = 0; c < cols; c++) {
          const wx = x + 22 + c * 34;
          const wy = y + 104 + r * 32;
          if (powered) {
            ctx.fillStyle = (r + c) % 3 === 0 ? "rgba(255, 238, 175, 0.72)" : "rgba(180, 240, 255, 0.62)";
          } else {
            // Only sparse emergency backup lights on
            ctx.fillStyle = (r === 2 && c % 2 === 0) ? "rgba(255, 90, 110, 0.36)" : "rgba(12, 24, 38, 0.65)";
          }
          ctx.fillRect(wx, wy, 20, 18);
        }
      }

      // Ambulance bay awning at ground level
      ctx.fillStyle = "#182c44";
      ctx.fillRect(x + w * 0.26, base - 38, w * 0.48, 38);
      ctx.fillStyle = powered ? "#38ef7d" : blink ? "#ff3b5c" : "#4f212b";
      ctx.fillRect(x + w * 0.26, base - 42, w * 0.48, 5);

      if (label) this._drawFacilitySign(ctx, crossX, y - 4, label, "#ff6b85", powered);
    }

    _drawWaterPlant(ctx, lm, time, powered) {
      const { x, y, w, h, label } = lm;
      const base = y + h;

      // Elevated water tower on steel legs
      const tx = x + w * 0.28;
      ctx.strokeStyle = "rgba(140, 185, 225, 0.3)";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(tx - 30, base);
      ctx.lineTo(tx - 16, y + 72);
      ctx.moveTo(tx + 30, base);
      ctx.lineTo(tx + 16, y + 72);
      ctx.moveTo(tx, base);
      ctx.lineTo(tx, y + 72);
      ctx.stroke();

      // Tower tank
      ctx.fillStyle = "#1b334f";
      ctx.beginPath();
      ctx.roundRect(tx - 44, y + 18, 88, 60, 12);
      ctx.fill();
      ctx.strokeStyle = powered ? "#38d9ff" : "rgba(120, 165, 205, 0.3)";
      ctx.lineWidth = 2;
      ctx.stroke();

      // Water level strip inside tank
      ctx.fillStyle = powered ? "rgba(56, 217, 255, 0.65)" : "rgba(56, 130, 175, 0.28)";
      ctx.fillRect(tx - 34, y + 42 + Math.sin(time * 2.5) * 2, 68, 26);

      // Filtration pump building
      const px = x + w * 0.48;
      const pw = w * 0.46;
      const ph = h * 0.48;
      ctx.fillStyle = "#13263d";
      ctx.fillRect(px, base - ph, pw, ph);
      ctx.fillStyle = powered ? "#38d9ff" : "#506880";
      ctx.fillRect(px + 12, base - ph + 16, pw - 24, 8);

      // Connecting pressurized pipe
      ctx.strokeStyle = powered ? "#38d9ff" : "#2f4e6b";
      ctx.lineWidth = 8;
      ctx.beginPath();
      ctx.moveTo(tx + 36, y + 60);
      ctx.lineTo(px + 18, y + 60);
      ctx.lineTo(px + 18, base - ph + 10);
      ctx.stroke();

      if (label) this._drawFacilitySign(ctx, x + w * 0.5, y + 4, label, "#38d9ff", powered);
    }

    _drawCommsTower(ctx, lm, time, powered) {
      const { x, y, w, h, label } = lm;
      const base = y + h;
      const cx = x + w * 0.5;

      // Server bay base building
      const bw = w * 0.72;
      const bh = h * 0.34;
      ctx.fillStyle = "#112036";
      ctx.fillRect(cx - bw * 0.5, base - bh, bw, bh);
      ctx.strokeStyle = powered ? "rgba(56, 217, 255, 0.5)" : "rgba(130, 160, 195, 0.22)";
      ctx.lineWidth = 1.5;
      ctx.strokeRect(cx - bw * 0.5, base - bh, bw, bh);

      // Blinking server rack LEDs
      for (let i = 0; i < 6; i++) {
        const lx = cx - bw * 0.38 + i * 24;
        const on = powered && Math.sin(time * 8 + i * 1.9) > -0.2;
        ctx.fillStyle = on ? "#38ef7d" : "rgba(255, 183, 3, 0.32)";
        ctx.fillRect(lx, base - bh + 20, 12, 5);
        ctx.fillRect(lx, base - bh + 32, 12, 5);
      }

      // Lattice radio tower rising from base
      const topY = y + 18;
      ctx.strokeStyle = "rgba(155, 200, 235, 0.35)";
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(cx - 28, base - bh);
      ctx.lineTo(cx, topY);
      ctx.lineTo(cx + 28, base - bh);
      ctx.moveTo(cx - 20, base - bh - 45);
      ctx.lineTo(cx + 20, base - bh - 45);
      ctx.moveTo(cx - 12, base - bh - 95);
      ctx.lineTo(cx + 12, base - bh - 95);
      ctx.stroke();

      // Signal rings expanding when powered
      if (powered) {
        for (let r = 0; r < 3; r++) {
          const prog = (time * 0.75 + r * 0.33) % 1;
          ctx.strokeStyle = `rgba(56, 217, 255, ${(0.55 * (1 - prog)).toFixed(3)})`;
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(cx, topY, 12 + prog * 48, 0, Math.PI * 2);
          ctx.stroke();
        }
      }

      // Top beacon light
      const beaconOn = powered || Math.sin(time * 4) > 0;
      ctx.fillStyle = powered ? "#38d9ff" : beaconOn ? "#ff3b5c" : "#5e1a28";
      ctx.beginPath();
      ctx.arc(cx, topY, 6, 0, Math.PI * 2);
      ctx.fill();

      // Satellite dish on roof edge
      ctx.strokeStyle = powered ? "#bfefff" : "#7088a1";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(cx + bw * 0.28, base - bh - 12, 16, Math.PI * 0.85, Math.PI * 1.85);
      ctx.stroke();

      if (label) this._drawFacilitySign(ctx, cx, base - bh - 12, label, "#38d9ff", powered);
    }

    _drawFireStation(ctx, lm, time, powered) {
      const { x, y, w, h, label } = lm;
      const base = y + h;

      ctx.fillStyle = powered ? "#262335" : "#181726";
      ctx.fillRect(x, y + 26, w, h - 26);
      ctx.strokeStyle = powered ? "rgba(255, 183, 3, 0.5)" : "rgba(180, 120, 120, 0.2)";
      ctx.lineWidth = 2;
      ctx.strokeRect(x, y + 26, w, h - 26);

      // Emergency stripe band
      ctx.fillStyle = powered ? "#ff4d6d" : "rgba(255, 77, 109, 0.42)";
      ctx.fillRect(x, y + 44, w, 10);

      // Dual rescue bay shutter doors
      const bayW = (w - 48) * 0.46;
      for (const bx of [x + 18, x + w - 18 - bayW]) {
        ctx.fillStyle = "#101827";
        ctx.fillRect(bx, base - 76, bayW, 76);
        ctx.strokeStyle = "rgba(255, 183, 3, 0.45)";
        ctx.lineWidth = 1.5;
        ctx.strokeRect(bx, base - 76, bayW, 76);
        for (let sy = base - 64; sy < base; sy += 14) {
          ctx.fillStyle = "rgba(140, 165, 195, 0.14)";
          ctx.fillRect(bx + 4, sy, bayW - 8, 2);
        }
      }

      // Flashing rooftop emergency light bar
      const leftFlash = Math.sin(time * 9) > 0;
      ctx.fillStyle = leftFlash ? "#ff3b5c" : "#38d9ff";
      ctx.fillRect(x + w * 0.5 - 24, y + 18, 20, 8);
      ctx.fillStyle = leftFlash ? "#38d9ff" : "#ff3b5c";
      ctx.fillRect(x + w * 0.5 + 4, y + 18, 20, 8);

      if (label) this._drawFacilitySign(ctx, x + w * 0.5, y + 2, label, "#ffbe2e", powered);
    }

    _drawMetroHub(ctx, lm, time, powered) {
      const { x, y, w, h, label } = lm;
      const base = y + h;

      // Arched glass transit canopy
      ctx.fillStyle = powered ? "rgba(28, 56, 86, 0.85)" : "rgba(15, 29, 46, 0.82)";
      ctx.beginPath();
      ctx.moveTo(x, base);
      ctx.lineTo(x, y + 66);
      ctx.quadraticCurveTo(x + w * 0.5, y - 6, x + w, y + 66);
      ctx.lineTo(x + w, base);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = powered ? "rgba(56, 217, 255, 0.55)" : "rgba(140, 175, 210, 0.2)";
      ctx.lineWidth = 2;
      ctx.stroke();

      // Glowing route status strip
      ctx.fillStyle = powered ? "#38ef7d" : "rgba(255, 183, 3, 0.4)";
      ctx.fillRect(x + 22, y + 76, w - 44, 6);

      // Transit clock circle
      const cx = x + w * 0.5;
      const cy = y + 52;
      ctx.fillStyle = powered ? "#e8f8ff" : "#243b55";
      ctx.beginPath();
      ctx.arc(cx, cy, 13, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "#0a1524";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx, cy - 8);
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx + Math.cos(time * 0.5) * 6, cy + Math.sin(time * 0.5) * 6);
      ctx.stroke();

      if (label) this._drawFacilitySign(ctx, cx, y + 6, label, "#38ef7d", powered);
    }

    _drawStreetlamp(ctx, lm, time, powered) {
      const { x, y, h } = lm;
      const base = y + h;

      // Pole
      ctx.strokeStyle = "#344e6b";
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(x + 6, base);
      ctx.lineTo(x + 6, y + 6);
      ctx.lineTo(x + 22, y + 6);
      ctx.stroke();

      // Bulb housing
      const flicker = !powered && Math.sin(time * 17 + x) > 0.72;
      const lit = powered || flicker;
      ctx.fillStyle = lit ? "#ffe694" : "#3a4f66";
      ctx.fillRect(x + 17, y + 6, 12, 5);

      // Warm golden street light cone once powered
      if (lit) {
        const cone = ctx.createLinearGradient(x + 23, y + 10, x + 23, base);
        cone.addColorStop(0, powered ? "rgba(255, 224, 130, 0.28)" : "rgba(255, 200, 100, 0.14)");
        cone.addColorStop(1, "rgba(255, 224, 130, 0)");
        ctx.fillStyle = cone;
        ctx.beginPath();
        ctx.moveTo(x + 16, y + 10);
        ctx.lineTo(x + 30, y + 10);
        ctx.lineTo(x + 56, base);
        ctx.lineTo(x - 10, base);
        ctx.closePath();
        ctx.fill();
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
      const sourceOnline = !level.powerSource || level.powerSource.online;
      for (const conduit of level.conduits) {
        const isTrunk = conduit.type === "trunk";
        const relay = level.relays.find((r) => r.id === conduit.relayId);
        const junction = conduit.junctionId && level.junctions
          ? level.junctions.find((j) => j.id === conduit.junctionId)
          : null;
        const junctionOk = !junction || junction.connected;
        const powered = typeof conduit.energized === "boolean"
          ? conduit.energized
          : isTrunk
          ? sourceOnline
          : sourceOnline && relay && relay.powered && junctionOk;
        const pts = conduit.points;
        if (!pts || pts.length < 2) continue;

        ctx.save();
        ctx.lineCap = "round";
        ctx.lineJoin = "round";

        // Soft outer neon halo when energized
        if (powered) {
          ctx.save();
          ctx.strokeStyle = isTrunk ? "rgba(255, 190, 46, 0.28)" : "rgba(56, 217, 255, 0.28)";
          ctx.lineWidth = isTrunk ? 18 : 15;
          ctx.shadowColor = isTrunk ? "#ffbe2e" : "#38d9ff";
          ctx.shadowBlur = 18;
          ctx.beginPath();
          ctx.moveTo(pts[0][0], pts[0][1]);
          for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
          ctx.stroke();
          ctx.restore();
        }

        // Outer casing
        ctx.strokeStyle = "#111f32";
        ctx.lineWidth = isTrunk ? 12 : 10;
        ctx.beginPath();
        ctx.moveTo(pts[0][0], pts[0][1]);
        for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
        ctx.stroke();

        // Inner core line
        ctx.strokeStyle = powered ? (isTrunk ? "#ffbe2e" : "#38d9ff") : "#283e5a";
        ctx.lineWidth = powered ? (isTrunk ? 5 : 4) : 3;
        if (powered) {
          ctx.shadowColor = isTrunk ? "#ffbe2e" : "#38d9ff";
          ctx.shadowBlur = isTrunk ? 14 : 12;
        }
        ctx.stroke();

        // Traveling pulse dashes when powered, subtle guide dashes when offline
        if (powered) {
          ctx.strokeStyle = isTrunk ? "#ffffff" : "#fff5b8";
          ctx.lineWidth = 3;
          ctx.setLineDash([16, 26]);
          ctx.lineDashOffset = -time * (isTrunk ? 155 : 130);
          ctx.stroke();
        } else {
          ctx.strokeStyle = isTrunk ? "rgba(255, 77, 109, 0.55)" : "rgba(255, 190, 46, 0.42)";
          ctx.lineWidth = 2;
          ctx.setLineDash([8, 14]);
          ctx.lineDashOffset = -time * 28;
          ctx.stroke();
        }

        // Electrical junction box nodes at each bend / terminal point
        ctx.setLineDash([]);
        ctx.shadowBlur = powered ? 8 : 0;
        for (const [jx, jy] of pts) {
          ctx.fillStyle = "#102033";
          ctx.beginPath();
          ctx.arc(jx, jy, isTrunk ? 7 : 6, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = powered ? (isTrunk ? "#ffbe2e" : "#38ef7d") : "#ff4d6d";
          ctx.lineWidth = 2;
          ctx.stroke();
          ctx.fillStyle = powered ? "#ffffff" : "rgba(255, 190, 46, 0.7)";
          ctx.beginPath();
          ctx.arc(jx, jy, 2.2, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }
    }

    _drawJunctions(ctx, junctions, time) {
      for (const j of junctions) {
        const cx = j.x + j.w * 0.5;
        const cy = j.y + j.h * 0.5;
        const linked = j.connected;

        ctx.save();
        // Switchbox housing
        ctx.fillStyle = "#122134";
        ctx.beginPath();
        ctx.roundRect(j.x, j.y, j.w, j.h, 8);
        ctx.fill();
        ctx.strokeStyle = linked ? "#38ef7d" : "#ffbe2e";
        ctx.lineWidth = 2;
        ctx.stroke();

        // Left & right copper cable terminals
        ctx.fillStyle = "#ff9a36";
        ctx.fillRect(j.x + 6, cy - 5, 10, 10);
        ctx.fillRect(j.x + j.w - 16, cy - 5, 10, 10);

        if (linked) {
          // Solid glowing arc bridge
          ctx.shadowColor = "#38ef7d";
          ctx.shadowBlur = 12;
          ctx.strokeStyle = "#8beeff";
          ctx.lineWidth = 3.5;
          ctx.beginPath();
          ctx.moveTo(j.x + 15, cy);
          ctx.lineTo(j.x + j.w - 15, cy);
          ctx.stroke();
          ctx.shadowBlur = 0;
        } else {
          // Open gap with sparking amber arc
          const spark = Math.sin(time * 24 + j.x) * 3;
          ctx.strokeStyle = "#ffbe2e";
          ctx.lineWidth = 2;
          ctx.setLineDash([4, 4]);
          ctx.beginPath();
          ctx.moveTo(j.x + 16, cy);
          ctx.lineTo(cx, cy + spark);
          ctx.lineTo(j.x + j.w - 16, cy);
          ctx.stroke();
          ctx.setLineDash([]);
        }

        // Floating label
        const labelText = linked ? `${j.label} OK` : `LINK ${j.label}`;
        const labelY = j.y - 10 + (linked ? 0 : Math.sin(time * 5.5 + j.x) * 2.5);
        ctx.font = "800 9.5px Segoe UI, sans-serif";
        ctx.textAlign = "center";
        ctx.fillStyle = linked ? "#38ef7d" : "#ffbe2e";
        ctx.fillText(labelText, cx, labelY);
        ctx.restore();
      }
    }

    _drawPowerSource(ctx, ps, time) {
      const { x, y, w, h, online, label, voltage } = ps;
      const cx = x + w * 0.5;
      const turbineX = x + w * 0.42;
      const turbineY = y + h * 0.54;

      ctx.save();
      // Ambient energy aura around the main generator
      if (online) {
        const aura = ctx.createRadialGradient(cx, turbineY, 10, cx, turbineY, 110);
        aura.addColorStop(0, "rgba(255, 200, 70, 0.42)");
        aura.addColorStop(0.5, "rgba(56, 217, 255, 0.2)");
        aura.addColorStop(1, "rgba(0, 0, 0, 0)");
        ctx.fillStyle = aura;
        ctx.beginPath();
        ctx.arc(cx, turbineY, 110, 0, Math.PI * 2);
        ctx.fill();
      } else {
        const pulse = 0.2 + Math.sin(time * 5.2) * 0.14;
        const warnAura = ctx.createRadialGradient(cx, turbineY, 8, cx, turbineY, 72);
        warnAura.addColorStop(0, `rgba(255, 160, 40, ${pulse})`);
        warnAura.addColorStop(1, "rgba(255, 160, 40, 0)");
        ctx.fillStyle = warnAura;
        ctx.beginPath();
        ctx.arc(cx, turbineY, 72, 0, Math.PI * 2);
        ctx.fill();
      }

      // Main heavy generator chassis
      ctx.fillStyle = "#16263a";
      ctx.fillRect(x, y, w, h);
      ctx.strokeStyle = online ? "#ffbe2e" : "#ff4d6d";
      ctx.lineWidth = 2.5;
      ctx.strokeRect(x, y, w, h);

      // Top hazard stripe header
      ctx.fillStyle = "#ffbe2e";
      for (let hx = x + 4; hx < x + w - 10; hx += 16) {
        ctx.fillRect(hx, y + 4, 8, 5);
      }

      // Top high-voltage output insulator bushings
      for (const bx of [x + 18, x + w - 26]) {
        ctx.fillStyle = "#b9dbf7";
        ctx.fillRect(bx, y - 16, 8, 16);
        ctx.fillRect(bx - 4, y - 12, 16, 3);
        ctx.fillRect(bx - 4, y - 6, 16, 3);

        ctx.shadowColor = online ? "#ffbe2e" : "#ff4d6d";
        ctx.shadowBlur = online ? 14 : 6;
        ctx.fillStyle = online ? "#fff5b8" : "#ff4d6d";
        ctx.beginPath();
        ctx.arc(bx + 4, y - 18, 5, 0, Math.PI * 2);
        ctx.fill();
        ctx.shadowBlur = 0;
      }

      // High-voltage arc between bushings when source is LIVE
      if (online) {
        ctx.strokeStyle = "#fff9db";
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.moveTo(x + 22, y - 18);
        for (let i = 1; i <= 4; i++) {
          const ax = x + 22 + ((w - 44) * i) / 5;
          const ay = y - 18 + Math.sin(time * 32 + i * 2.4) * 6;
          ctx.lineTo(ax, ay);
        }
        ctx.lineTo(x + w - 22, y - 18);
        ctx.stroke();
      }

      // Armored circular turbine viewport
      ctx.fillStyle = "#08121f";
      ctx.beginPath();
      ctx.arc(turbineX, turbineY, 22, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = online ? "#38d9ff" : "#4b627d";
      ctx.lineWidth = 2.5;
      ctx.stroke();

      // Spinning turbine blades
      const spin = online ? time * 11 : time * 0.45;
      ctx.save();
      ctx.translate(turbineX, turbineY);
      ctx.rotate(spin);
      ctx.fillStyle = online ? "#38d9ff" : "#6c4842";
      for (let b = 0; b < 4; b++) {
        ctx.rotate(Math.PI * 0.5);
        ctx.beginPath();
        ctx.moveTo(0, -3);
        ctx.lineTo(17, -6);
        ctx.lineTo(18, 2);
        ctx.lineTo(0, 3);
        ctx.closePath();
        ctx.fill();
      }
      ctx.fillStyle = online ? "#ffffff" : "#ff8c2b";
      ctx.beginPath();
      ctx.arc(0, 0, 5.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // Physical Main Breaker Lever on right side of console
      const leverX = x + w - 16;
      const leverBaseY = y + h * 0.52;
      ctx.fillStyle = "#0b1523";
      ctx.fillRect(leverX - 6, leverBaseY - 18, 12, 36);
      ctx.strokeStyle = online ? "#38ef7d" : "#ff4d6d";
      ctx.lineWidth = 4;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(leverX, leverBaseY);
      ctx.lineTo(leverX + (online ? 10 : 10), leverBaseY + (online ? -16 : 16));
      ctx.stroke();
      ctx.fillStyle = online ? "#38ef7d" : "#ff4d6d";
      ctx.beginPath();
      ctx.arc(leverX + 10, leverBaseY + (online ? -16 : 16), 4.5, 0, Math.PI * 2);
      ctx.fill();

      // Output voltage readout strip
      ctx.font = "800 9px Segoe UI, sans-serif";
      ctx.textAlign = "center";
      ctx.fillStyle = online ? "#38ef7d" : "#ff7b93";
      ctx.fillText(online ? `${voltage} LIVE` : "0 kV · OFF", cx, y + h - 8);

      // Pulsing top callout sign
      const signText = online ? `${label} LIVE` : "START PLANT!";
      const signY = y - 34 + (online ? 0 : Math.sin(time * 6) * 3);
      ctx.font = "800 11px Segoe UI, sans-serif";
      const tw = ctx.measureText(signText).width + 16;
      ctx.fillStyle = "rgba(6, 13, 24, 0.88)";
      ctx.strokeStyle = online ? "#38ef7d" : "#ffbe2e";
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.roundRect(cx - tw * 0.5, signY - 10, tw, 20, 6);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = online ? "#38ef7d" : "#ffbe2e";
      ctx.textBaseline = "middle";
      ctx.fillText(signText, cx, signY + 0.5);
      ctx.restore();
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

    _drawJunctions(ctx, junctions, time) {
      for (const j of junctions) {
        const cx = j.x + j.w * 0.5;
        const cy = j.y + j.h * 0.5;
        const linked = j.connected;

        ctx.save();
        // Switchbox housing
        ctx.fillStyle = "#122134";
        ctx.beginPath();
        ctx.roundRect(j.x, j.y, j.w, j.h, 8);
        ctx.fill();
        ctx.strokeStyle = linked ? "#38ef7d" : "#ffbe2e";
        ctx.lineWidth = 2;
        ctx.stroke();

        // Left & right copper cable terminals
        ctx.fillStyle = "#ff9a36";
        ctx.fillRect(j.x + 6, cy - 5, 10, 10);
        ctx.fillRect(j.x + j.w - 16, cy - 5, 10, 10);

        if (linked) {
          // Solid glowing arc bridge
          ctx.shadowColor = "#38ef7d";
          ctx.shadowBlur = 12;
          ctx.strokeStyle = "#8beeff";
          ctx.lineWidth = 3.5;
          ctx.beginPath();
          ctx.moveTo(j.x + 15, cy);
          ctx.lineTo(j.x + j.w - 15, cy);
          ctx.stroke();
          ctx.shadowBlur = 0;
        } else {
          // Open gap with sparking amber arc
          const spark = Math.sin(time * 24 + j.x) * 3;
          ctx.strokeStyle = "#ffbe2e";
          ctx.lineWidth = 2;
          ctx.setLineDash([4, 4]);
          ctx.beginPath();
          ctx.moveTo(j.x + 16, cy);
          ctx.lineTo(cx, cy + spark);
          ctx.lineTo(j.x + j.w - 16, cy);
          ctx.stroke();
          ctx.setLineDash([]);
        }

        // Floating label
        const labelText = linked ? `${j.label} OK` : `LINK ${j.label}`;
        const labelY = j.y - 10 + (linked ? 0 : Math.sin(time * 5.5 + j.x) * 2.5);
        ctx.font = "800 9.5px Segoe UI, sans-serif";
        ctx.textAlign = "center";
        ctx.fillStyle = linked ? "#38ef7d" : "#ffbe2e";
        ctx.fillText(labelText, cx, labelY);
        ctx.restore();
      }
    }

    _drawBlockers(ctx, blockers) {
      for (const b of blockers) {
        ctx.save();
        // Heavy insulated concrete/steel barrier
        ctx.fillStyle = "#192231";
        ctx.fillRect(b.x, b.y, b.w, b.h);
        ctx.strokeStyle = "#ff4d6d";
        ctx.lineWidth = 2;
        ctx.strokeRect(b.x, b.y, b.w, b.h);

        // Diagonal yellow/black hazard stripes
        ctx.fillStyle = "#ffbe2e";
        for (let sy = b.y + 8; sy < b.y + b.h - 10; sy += 16) {
          ctx.fillRect(b.x + 4, sy, b.w - 8, 6);
        }

        // Severed cable stub on both sides to show blocked route
        const midY = b.y + b.h * 0.55;
        ctx.strokeStyle = "#3a4f66";
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.moveTo(b.x - 14, midY);
        ctx.lineTo(b.x, midY);
        ctx.moveTo(b.x + b.w, midY);
        ctx.lineTo(b.x + b.w + 14, midY);
        ctx.stroke();

        // Warning label
        ctx.font = "800 8.5px Segoe UI, sans-serif";
        ctx.textAlign = "center";
        ctx.fillStyle = "#ff7b93";
        ctx.fillText(b.label, b.x + b.w * 0.5, b.y - 6);
        ctx.restore();
      }
    }

    _drawTempBlockers(ctx, tempBlockers, time) {
      for (const tb of tempBlockers) {
        ctx.save();
        const isOpen = tb.state === "open";
        const isWarn = tb.state === "warn";

        if (isOpen) {
          ctx.strokeStyle = "rgba(56, 239, 125, 0.35)";
          ctx.lineWidth = 1.5;
          ctx.setLineDash([5, 5]);
          ctx.strokeRect(tb.x, tb.y, tb.w, tb.h);
          ctx.setLineDash([]);
        } else {
          ctx.fillStyle = isWarn ? "rgba(255, 190, 46, 0.25)" : "rgba(255, 77, 109, 0.28)";
          ctx.fillRect(tb.x, tb.y, tb.w, tb.h);
          ctx.strokeStyle = isWarn && Math.sin(time * 30) > 0 ? "#ffbe2e" : "#ff4d6d";
          ctx.lineWidth = 2.5;
          ctx.strokeRect(tb.x, tb.y, tb.w, tb.h);
        }

        ctx.font = "800 8.5px Segoe UI, sans-serif";
        ctx.textAlign = "center";
        ctx.fillStyle = isOpen ? "#38ef7d" : isWarn ? "#ffbe2e" : "#ff7b93";
        ctx.fillText(isOpen ? "OPEN" : tb.label, tb.x + tb.w * 0.5, tb.y - 6);
        ctx.restore();
      }
    }

    _drawMovingArcs(ctx, movingArcs, time) {
      for (const ma of movingArcs) {
        ctx.save();
        const cy = ma.y + ma.h * 0.5;
        ctx.shadowColor = "#ff4d6d";
        ctx.shadowBlur = 14;
        ctx.fillStyle = "rgba(255, 77, 109, 0.28)";
        ctx.fillRect(ma.x, ma.y, ma.w, ma.h);

        ctx.strokeStyle = "#fff1f5";
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(ma.x + 4, cy);
        for (let i = 1; i <= 4; i++) {
          const px = ma.x + 4 + ((ma.w - 8) * i) / 5;
          const py = cy + Math.sin(time * 48 + i * 2.5 + ma.x) * 6;
          ctx.lineTo(px, py);
        }
        ctx.lineTo(ma.x + ma.w - 4, cy);
        ctx.stroke();

        ctx.fillStyle = "#ffbe2e";
        ctx.beginPath();
        ctx.arc(ma.x + 4, cy, 4, 0, Math.PI * 2);
        ctx.arc(ma.x + ma.w - 4, cy, 4, 0, Math.PI * 2);
        ctx.fill();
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

    _drawJunctions(ctx, junctions, time) {
      for (const j of junctions) {
        const cx = j.x + j.w * 0.5;
        const cy = j.y + j.h * 0.5;
        const linked = j.connected;

        ctx.save();
        // Switchbox housing
        ctx.fillStyle = "#122134";
        ctx.beginPath();
        ctx.roundRect(j.x, j.y, j.w, j.h, 8);
        ctx.fill();
        ctx.strokeStyle = linked ? "#38ef7d" : "#ffbe2e";
        ctx.lineWidth = 2;
        ctx.stroke();

        // Left & right copper cable terminals
        ctx.fillStyle = "#ff9a36";
        ctx.fillRect(j.x + 6, cy - 5, 10, 10);
        ctx.fillRect(j.x + j.w - 16, cy - 5, 10, 10);

        if (linked) {
          // Solid glowing arc bridge
          ctx.shadowColor = "#38ef7d";
          ctx.shadowBlur = 12;
          ctx.strokeStyle = "#8beeff";
          ctx.lineWidth = 3.5;
          ctx.beginPath();
          ctx.moveTo(j.x + 15, cy);
          ctx.lineTo(j.x + j.w - 15, cy);
          ctx.stroke();
          ctx.shadowBlur = 0;
        } else {
          // Open gap with sparking amber arc
          const spark = Math.sin(time * 24 + j.x) * 3;
          ctx.strokeStyle = "#ffbe2e";
          ctx.lineWidth = 2;
          ctx.setLineDash([4, 4]);
          ctx.beginPath();
          ctx.moveTo(j.x + 16, cy);
          ctx.lineTo(cx, cy + spark);
          ctx.lineTo(j.x + j.w - 16, cy);
          ctx.stroke();
          ctx.setLineDash([]);
        }

        // Floating label
        const labelText = linked ? `${j.label} OK` : `LINK ${j.label}`;
        const labelY = j.y - 10 + (linked ? 0 : Math.sin(time * 5.5 + j.x) * 2.5);
        ctx.font = "800 9.5px Segoe UI, sans-serif";
        ctx.textAlign = "center";
        ctx.fillStyle = linked ? "#38ef7d" : "#ffbe2e";
        ctx.fillText(labelText, cx, labelY);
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

      // Rescue helicopter searchlight sweeping when gate unlocked
      if (unlocked) {
        const beamAngle = Math.sin(time * 1.4) * 0.35;
        ctx.save();
        ctx.translate(cx, ex.y);
        ctx.rotate(beamAngle);
        const searchlight = ctx.createLinearGradient(0, 0, 0, -240);
        searchlight.addColorStop(0, "rgba(180, 255, 220, 0.28)");
        searchlight.addColorStop(1, "rgba(56, 239, 125, 0)");
        ctx.fillStyle = searchlight;
        ctx.beginPath();
        ctx.moveTo(-18, 0);
        ctx.lineTo(18, 0);
        ctx.lineTo(68, -240);
        ctx.lineTo(-68, -240);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }

      // Sign above gate
      ctx.font = "bold 11px Segoe UI, sans-serif";
      ctx.textAlign = "center";
      ctx.fillStyle = unlocked ? "#38ef7d" : "#ff8da1";
      ctx.fillText(unlocked ? "RESCUE HUB OPEN" : "LOCKED", cx, ex.y - 18);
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

    _drawJunctions(ctx, junctions, time) {
      for (const j of junctions) {
        const cx = j.x + j.w * 0.5;
        const cy = j.y + j.h * 0.5;
        const linked = j.connected;

        ctx.save();
        // Switchbox housing
        ctx.fillStyle = "#122134";
        ctx.beginPath();
        ctx.roundRect(j.x, j.y, j.w, j.h, 8);
        ctx.fill();
        ctx.strokeStyle = linked ? "#38ef7d" : "#ffbe2e";
        ctx.lineWidth = 2;
        ctx.stroke();

        // Left & right copper cable terminals
        ctx.fillStyle = "#ff9a36";
        ctx.fillRect(j.x + 6, cy - 5, 10, 10);
        ctx.fillRect(j.x + j.w - 16, cy - 5, 10, 10);

        if (linked) {
          // Solid glowing arc bridge
          ctx.shadowColor = "#38ef7d";
          ctx.shadowBlur = 12;
          ctx.strokeStyle = "#8beeff";
          ctx.lineWidth = 3.5;
          ctx.beginPath();
          ctx.moveTo(j.x + 15, cy);
          ctx.lineTo(j.x + j.w - 15, cy);
          ctx.stroke();
          ctx.shadowBlur = 0;
        } else {
          // Open gap with sparking amber arc
          const spark = Math.sin(time * 24 + j.x) * 3;
          ctx.strokeStyle = "#ffbe2e";
          ctx.lineWidth = 2;
          ctx.setLineDash([4, 4]);
          ctx.beginPath();
          ctx.moveTo(j.x + 16, cy);
          ctx.lineTo(cx, cy + spark);
          ctx.lineTo(j.x + j.w - 16, cy);
          ctx.stroke();
          ctx.setLineDash([]);
        }

        // Floating label
        const labelText = linked ? `${j.label} OK` : `LINK ${j.label}`;
        const labelY = j.y - 10 + (linked ? 0 : Math.sin(time * 5.5 + j.x) * 2.5);
        ctx.font = "800 9.5px Segoe UI, sans-serif";
        ctx.textAlign = "center";
        ctx.fillStyle = linked ? "#38ef7d" : "#ffbe2e";
        ctx.fillText(labelText, cx, labelY);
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

    _drawJunctions(ctx, junctions, time) {
      for (const j of junctions) {
        const cx = j.x + j.w * 0.5;
        const cy = j.y + j.h * 0.5;
        const linked = j.connected;

        ctx.save();
        // Switchbox housing
        ctx.fillStyle = "#122134";
        ctx.beginPath();
        ctx.roundRect(j.x, j.y, j.w, j.h, 8);
        ctx.fill();
        ctx.strokeStyle = linked ? "#38ef7d" : "#ffbe2e";
        ctx.lineWidth = 2;
        ctx.stroke();

        // Left & right copper cable terminals
        ctx.fillStyle = "#ff9a36";
        ctx.fillRect(j.x + 6, cy - 5, 10, 10);
        ctx.fillRect(j.x + j.w - 16, cy - 5, 10, 10);

        if (linked) {
          // Solid glowing arc bridge
          ctx.shadowColor = "#38ef7d";
          ctx.shadowBlur = 12;
          ctx.strokeStyle = "#8beeff";
          ctx.lineWidth = 3.5;
          ctx.beginPath();
          ctx.moveTo(j.x + 15, cy);
          ctx.lineTo(j.x + j.w - 15, cy);
          ctx.stroke();
          ctx.shadowBlur = 0;
        } else {
          // Open gap with sparking amber arc
          const spark = Math.sin(time * 24 + j.x) * 3;
          ctx.strokeStyle = "#ffbe2e";
          ctx.lineWidth = 2;
          ctx.setLineDash([4, 4]);
          ctx.beginPath();
          ctx.moveTo(j.x + 16, cy);
          ctx.lineTo(cx, cy + spark);
          ctx.lineTo(j.x + j.w - 16, cy);
          ctx.stroke();
          ctx.setLineDash([]);
        }

        // Floating label
        const labelText = linked ? `${j.label} OK` : `LINK ${j.label}`;
        const labelY = j.y - 10 + (linked ? 0 : Math.sin(time * 5.5 + j.x) * 2.5);
        ctx.font = "800 9.5px Segoe UI, sans-serif";
        ctx.textAlign = "center";
        ctx.fillStyle = linked ? "#38ef7d" : "#ffbe2e";
        ctx.fillText(labelText, cx, labelY);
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

    _drawJunctions(ctx, junctions, time) {
      for (const j of junctions) {
        const cx = j.x + j.w * 0.5;
        const cy = j.y + j.h * 0.5;
        const linked = j.connected;

        ctx.save();
        // Switchbox housing
        ctx.fillStyle = "#122134";
        ctx.beginPath();
        ctx.roundRect(j.x, j.y, j.w, j.h, 8);
        ctx.fill();
        ctx.strokeStyle = linked ? "#38ef7d" : "#ffbe2e";
        ctx.lineWidth = 2;
        ctx.stroke();

        // Left & right copper cable terminals
        ctx.fillStyle = "#ff9a36";
        ctx.fillRect(j.x + 6, cy - 5, 10, 10);
        ctx.fillRect(j.x + j.w - 16, cy - 5, 10, 10);

        if (linked) {
          // Solid glowing arc bridge
          ctx.shadowColor = "#38ef7d";
          ctx.shadowBlur = 12;
          ctx.strokeStyle = "#8beeff";
          ctx.lineWidth = 3.5;
          ctx.beginPath();
          ctx.moveTo(j.x + 15, cy);
          ctx.lineTo(j.x + j.w - 15, cy);
          ctx.stroke();
          ctx.shadowBlur = 0;
        } else {
          // Open gap with sparking amber arc
          const spark = Math.sin(time * 24 + j.x) * 3;
          ctx.strokeStyle = "#ffbe2e";
          ctx.lineWidth = 2;
          ctx.setLineDash([4, 4]);
          ctx.beginPath();
          ctx.moveTo(j.x + 16, cy);
          ctx.lineTo(cx, cy + spark);
          ctx.lineTo(j.x + j.w - 16, cy);
          ctx.stroke();
          ctx.setLineDash([]);
        }

        // Floating label
        const labelText = linked ? `${j.label} OK` : `LINK ${j.label}`;
        const labelY = j.y - 10 + (linked ? 0 : Math.sin(time * 5.5 + j.x) * 2.5);
        ctx.font = "800 9.5px Segoe UI, sans-serif";
        ctx.textAlign = "center";
        ctx.fillStyle = linked ? "#38ef7d" : "#ffbe2e";
        ctx.fillText(labelText, cx, labelY);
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

    _drawJunctions(ctx, junctions, time) {
      for (const j of junctions) {
        const cx = j.x + j.w * 0.5;
        const cy = j.y + j.h * 0.5;
        const linked = j.connected;

        ctx.save();
        // Switchbox housing
        ctx.fillStyle = "#122134";
        ctx.beginPath();
        ctx.roundRect(j.x, j.y, j.w, j.h, 8);
        ctx.fill();
        ctx.strokeStyle = linked ? "#38ef7d" : "#ffbe2e";
        ctx.lineWidth = 2;
        ctx.stroke();

        // Left & right copper cable terminals
        ctx.fillStyle = "#ff9a36";
        ctx.fillRect(j.x + 6, cy - 5, 10, 10);
        ctx.fillRect(j.x + j.w - 16, cy - 5, 10, 10);

        if (linked) {
          // Solid glowing arc bridge
          ctx.shadowColor = "#38ef7d";
          ctx.shadowBlur = 12;
          ctx.strokeStyle = "#8beeff";
          ctx.lineWidth = 3.5;
          ctx.beginPath();
          ctx.moveTo(j.x + 15, cy);
          ctx.lineTo(j.x + j.w - 15, cy);
          ctx.stroke();
          ctx.shadowBlur = 0;
        } else {
          // Open gap with sparking amber arc
          const spark = Math.sin(time * 24 + j.x) * 3;
          ctx.strokeStyle = "#ffbe2e";
          ctx.lineWidth = 2;
          ctx.setLineDash([4, 4]);
          ctx.beginPath();
          ctx.moveTo(j.x + 16, cy);
          ctx.lineTo(cx, cy + spark);
          ctx.lineTo(j.x + j.w - 16, cy);
          ctx.stroke();
          ctx.setLineDash([]);
        }

        // Floating label
        const labelText = linked ? `${j.label} OK` : `LINK ${j.label}`;
        const labelY = j.y - 10 + (linked ? 0 : Math.sin(time * 5.5 + j.x) * 2.5);
        ctx.font = "800 9.5px Segoe UI, sans-serif";
        ctx.textAlign = "center";
        ctx.fillStyle = linked ? "#38ef7d" : "#ffbe2e";
        ctx.fillText(labelText, cx, labelY);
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

    _drawJunctions(ctx, junctions, time) {
      for (const j of junctions) {
        const cx = j.x + j.w * 0.5;
        const cy = j.y + j.h * 0.5;
        const linked = j.connected;

        ctx.save();
        // Switchbox housing
        ctx.fillStyle = "#122134";
        ctx.beginPath();
        ctx.roundRect(j.x, j.y, j.w, j.h, 8);
        ctx.fill();
        ctx.strokeStyle = linked ? "#38ef7d" : "#ffbe2e";
        ctx.lineWidth = 2;
        ctx.stroke();

        // Left & right copper cable terminals
        ctx.fillStyle = "#ff9a36";
        ctx.fillRect(j.x + 6, cy - 5, 10, 10);
        ctx.fillRect(j.x + j.w - 16, cy - 5, 10, 10);

        if (linked) {
          // Solid glowing arc bridge
          ctx.shadowColor = "#38ef7d";
          ctx.shadowBlur = 12;
          ctx.strokeStyle = "#8beeff";
          ctx.lineWidth = 3.5;
          ctx.beginPath();
          ctx.moveTo(j.x + 15, cy);
          ctx.lineTo(j.x + j.w - 15, cy);
          ctx.stroke();
          ctx.shadowBlur = 0;
        } else {
          // Open gap with sparking amber arc
          const spark = Math.sin(time * 24 + j.x) * 3;
          ctx.strokeStyle = "#ffbe2e";
          ctx.lineWidth = 2;
          ctx.setLineDash([4, 4]);
          ctx.beginPath();
          ctx.moveTo(j.x + 16, cy);
          ctx.lineTo(cx, cy + spark);
          ctx.lineTo(j.x + j.w - 16, cy);
          ctx.stroke();
          ctx.setLineDash([]);
        }

        // Floating label
        const labelText = linked ? `${j.label} OK` : `LINK ${j.label}`;
        const labelY = j.y - 10 + (linked ? 0 : Math.sin(time * 5.5 + j.x) * 2.5);
        ctx.font = "800 9.5px Segoe UI, sans-serif";
        ctx.textAlign = "center";
        ctx.fillStyle = linked ? "#38ef7d" : "#ffbe2e";
        ctx.fillText(labelText, cx, labelY);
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

    _drawJunctions(ctx, junctions, time) {
      for (const j of junctions) {
        const cx = j.x + j.w * 0.5;
        const cy = j.y + j.h * 0.5;
        const linked = j.connected;

        ctx.save();
        // Switchbox housing
        ctx.fillStyle = "#122134";
        ctx.beginPath();
        ctx.roundRect(j.x, j.y, j.w, j.h, 8);
        ctx.fill();
        ctx.strokeStyle = linked ? "#38ef7d" : "#ffbe2e";
        ctx.lineWidth = 2;
        ctx.stroke();

        // Left & right copper cable terminals
        ctx.fillStyle = "#ff9a36";
        ctx.fillRect(j.x + 6, cy - 5, 10, 10);
        ctx.fillRect(j.x + j.w - 16, cy - 5, 10, 10);

        if (linked) {
          // Solid glowing arc bridge
          ctx.shadowColor = "#38ef7d";
          ctx.shadowBlur = 12;
          ctx.strokeStyle = "#8beeff";
          ctx.lineWidth = 3.5;
          ctx.beginPath();
          ctx.moveTo(j.x + 15, cy);
          ctx.lineTo(j.x + j.w - 15, cy);
          ctx.stroke();
          ctx.shadowBlur = 0;
        } else {
          // Open gap with sparking amber arc
          const spark = Math.sin(time * 24 + j.x) * 3;
          ctx.strokeStyle = "#ffbe2e";
          ctx.lineWidth = 2;
          ctx.setLineDash([4, 4]);
          ctx.beginPath();
          ctx.moveTo(j.x + 16, cy);
          ctx.lineTo(cx, cy + spark);
          ctx.lineTo(j.x + j.w - 16, cy);
          ctx.stroke();
          ctx.setLineDash([]);
        }

        // Floating label
        const labelText = linked ? `${j.label} OK` : `LINK ${j.label}`;
        const labelY = j.y - 10 + (linked ? 0 : Math.sin(time * 5.5 + j.x) * 2.5);
        ctx.font = "800 9.5px Segoe UI, sans-serif";
        ctx.textAlign = "center";
        ctx.fillStyle = linked ? "#38ef7d" : "#ffbe2e";
        ctx.fillText(labelText, cx, labelY);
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

    _drawJunctions(ctx, junctions, time) {
      for (const j of junctions) {
        const cx = j.x + j.w * 0.5;
        const cy = j.y + j.h * 0.5;
        const linked = j.connected;

        ctx.save();
        // Switchbox housing
        ctx.fillStyle = "#122134";
        ctx.beginPath();
        ctx.roundRect(j.x, j.y, j.w, j.h, 8);
        ctx.fill();
        ctx.strokeStyle = linked ? "#38ef7d" : "#ffbe2e";
        ctx.lineWidth = 2;
        ctx.stroke();

        // Left & right copper cable terminals
        ctx.fillStyle = "#ff9a36";
        ctx.fillRect(j.x + 6, cy - 5, 10, 10);
        ctx.fillRect(j.x + j.w - 16, cy - 5, 10, 10);

        if (linked) {
          // Solid glowing arc bridge
          ctx.shadowColor = "#38ef7d";
          ctx.shadowBlur = 12;
          ctx.strokeStyle = "#8beeff";
          ctx.lineWidth = 3.5;
          ctx.beginPath();
          ctx.moveTo(j.x + 15, cy);
          ctx.lineTo(j.x + j.w - 15, cy);
          ctx.stroke();
          ctx.shadowBlur = 0;
        } else {
          // Open gap with sparking amber arc
          const spark = Math.sin(time * 24 + j.x) * 3;
          ctx.strokeStyle = "#ffbe2e";
          ctx.lineWidth = 2;
          ctx.setLineDash([4, 4]);
          ctx.beginPath();
          ctx.moveTo(j.x + 16, cy);
          ctx.lineTo(cx, cy + spark);
          ctx.lineTo(j.x + j.w - 16, cy);
          ctx.stroke();
          ctx.setLineDash([]);
        }

        // Floating label
        const labelText = linked ? `${j.label} OK` : `LINK ${j.label}`;
        const labelY = j.y - 10 + (linked ? 0 : Math.sin(time * 5.5 + j.x) * 2.5);
        ctx.font = "800 9.5px Segoe UI, sans-serif";
        ctx.textAlign = "center";
        ctx.fillStyle = linked ? "#38ef7d" : "#ffbe2e";
        ctx.fillText(labelText, cx, labelY);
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

      if (state.level.powerSource && !state.level.powerSource.online) {
        const ps = state.level.powerSource;
        targets.push({ x: ps.x + ps.w * 0.5, y: ps.y + ps.h * 0.5, color: "#ffbe2e", label: "PLANT" });
      }
      if (state.level.junctions) {
        for (const j of state.level.junctions) {
          if (!j.connected) targets.push({ x: j.x + j.w * 0.5, y: j.y + j.h * 0.5, color: "#ffbe2e", label: "CABLE" });
        }
      }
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

    _drawSelectionReticle(ctx, item, inRange, time) {
      const pad = 10 + Math.sin(time * 7) * 2;
      const x = item.x - pad;
      const y = item.y - pad;
      const w = item.w + pad * 2;
      const h = item.h + pad * 2;
      const corner = 12;
      const color = inRange ? "#38ef7d" : "#38d9ff";

      ctx.save();
      ctx.strokeStyle = color;
      ctx.shadowColor = color;
      ctx.shadowBlur = inRange ? 14 : 8;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      // Top-left
      ctx.moveTo(x, y + corner);
      ctx.lineTo(x, y);
      ctx.lineTo(x + corner, y);
      // Top-right
      ctx.moveTo(x + w - corner, y);
      ctx.lineTo(x + w, y);
      ctx.lineTo(x + w, y + corner);
      // Bottom-right
      ctx.moveTo(x + w, y + h - corner);
      ctx.lineTo(x + w, y + h);
      ctx.lineTo(x + w - corner, y + h);
      // Bottom-left
      ctx.moveTo(x + corner, y + h);
      ctx.lineTo(x, y + h);
      ctx.lineTo(x, y + h - corner);
      ctx.stroke();

      // Action prompt pill below/above reticle
      const prompt = inRange ? "[E] / CLICK TO LINK" : "SELECTED · MOVE CLOSER";
      ctx.shadowBlur = 0;
      ctx.font = "800 9.5px Segoe UI, sans-serif";
      const tw = ctx.measureText(prompt).width + 14;
      const px = x + w * 0.5;
      const py = y + h + 14;
      ctx.fillStyle = "rgba(6, 14, 26, 0.88)";
      ctx.strokeStyle = color;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.roundRect(px - tw * 0.5, py - 9, tw, 18, 5);
      ctx.fill();
      ctx.stroke();
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillStyle = color;
      ctx.fillText(prompt, px, py + 0.5);
      ctx.restore();
    }

    _drawBanner(ctx, W, H, state) {
      if (!(state.bannerTimer > 0 && state.bannerText)) return;
      ctx.save();
      const a = Math.min(1, state.bannerTimer * 1.4);
      ctx.globalAlpha = a;
      ctx.font = "700 13px Segoe UI, sans-serif";
      const tw = Math.min(W - 80, Math.max(380, ctx.measureText(state.bannerText).width + 44));
      ctx.fillStyle = "rgba(6, 15, 29, 0.86)";
      ctx.strokeStyle = state.exitUnlocked ? "#38ef7d" : "#38d9ff";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.roundRect(W * 0.5 - tw * 0.5, H - 84, tw, 36, 18);
      ctx.fill();
      ctx.stroke();

      ctx.textAlign = "center";
      ctx.fillStyle = "#f0f8ff";
      ctx.fillText(state.bannerText, W * 0.5, H - 62);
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
