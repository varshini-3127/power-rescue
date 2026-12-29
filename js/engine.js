window.PowerRescue = window.PowerRescue || {};

(function (PR) {
  "use strict";

  function cloneLevel(template) {
    return JSON.parse(JSON.stringify(template));
  }

  function rectsOverlap(a, b) {
    return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
  }

  class GameEngine {
    constructor(canvas, uiCallbacks) {
      this.canvas = canvas;
      this.ui = uiCallbacks;
      this.renderer = new PR.Renderer(canvas);
      this.sound = new PR.SoundManager();
      this.input = new PR.InputManager();
      this.input.attachCanvas(canvas);

      this.rafId = null;
      this.lastTimestamp = 0;

      this.mode = "menu"; // menu | playing | paused | complete | gameover | victory
      this.currentLevelIndex = 0;
      this.level = cloneLevel(PR.LEVEL_TEMPLATES[0]);
      this.player = new PR.Player(this.level.spawn.x, this.level.spawn.y);
      this.checkpoint = { x: this.level.spawn.x, y: this.level.spawn.y };

      this.camera = { x: 0, y: 0 };
      this.time = 0;
      this.elapsed = 0;
      this.hitstopTimer = 0;

      this.score = 0;
      this.runScore = 0;
      this.cellsCarried = 0;
      this.exitUnlocked = false;
      this.bannerText = "";
      this.bannerTimer = 0;

      this.shakeTimer = 0;
      this.shakeMagnitude = 0;
      this.damageFlash = 0;

      this.particles = [];
      this.beams = [];
      this.floatingTexts = [];
      this.selectedNode = null;

      this.bestScore = this._loadBestScore();
      this.clearedSectors = this._loadClearedSectors();

      this._loop = this._loop.bind(this);
    }

    _loadBestScore() {
      try {
        return parseInt(localStorage.getItem(PR.CONFIG.STORAGE_KEYS.BEST_SCORE) || "0", 10) || 0;
      } catch (_) {
        return 0;
      }
    }

    _saveBestScore(val) {
      if (val > this.bestScore) {
        this.bestScore = val;
        try {
          localStorage.setItem(PR.CONFIG.STORAGE_KEYS.BEST_SCORE, String(this.bestScore));
        } catch (_) {}
      }
    }

    _loadClearedSectors() {
      try {
        const raw = localStorage.getItem(PR.CONFIG.STORAGE_KEYS.CLEARED_SECTORS);
        const parsed = raw ? JSON.parse(raw) : [];
        return Array.isArray(parsed) ? parsed : [];
      } catch (_) {
        return [];
      }
    }

    _markSectorCleared(id) {
      if (!this.clearedSectors.includes(id)) {
        this.clearedSectors.push(id);
        try {
          localStorage.setItem(PR.CONFIG.STORAGE_KEYS.CLEARED_SECTORS, JSON.stringify(this.clearedSectors));
        } catch (_) {}
      }
    }

    start() {
      this.lastTimestamp = performance.now();
      this.ui.onMenuDataChange(this.bestScore, this.clearedSectors, this.sound.muted);
      this.ui.onStateChange(this.mode);
      this.rafId = requestAnimationFrame(this._loop);
    }

    startSector(index, keepRunScore = false) {
      this.sound.unlock();
      this.currentLevelIndex = Math.max(0, Math.min(PR.LEVEL_TEMPLATES.length - 1, index));
      this.level = cloneLevel(PR.LEVEL_TEMPLATES[this.currentLevelIndex]);
      this.player = new PR.Player(this.level.spawn.x, this.level.spawn.y);
      this.checkpoint = { x: this.level.spawn.x, y: this.level.spawn.y };

      this.elapsed = 0;
      this.hitstopTimer = 0;
      if (!keepRunScore) {
        this.runScore = 0;
      }
      this.score = this.runScore;
      this.cellsCarried = 0;
      this.exitUnlocked = false;
      this.bannerText = this.level.subtitle;
      this.bannerTimer = 4.2;
      this.winDelayTimer = 0;

      this.particles.length = 0;
      this.beams.length = 0;
      this.floatingTexts.length = 0;
      this.selectedNode = null;
      this.shakeTimer = 0;
      this.damageFlash = 0;

      this._snapCamera();
      this._propagateElectricity();
      this.mode = "playing";
      this.ui.onStateChange(this.mode, { level: this.level });
    }

    restartSector() {
      this.startSector(this.currentLevelIndex, true);
    }

    nextSector() {
      if (this.currentLevelIndex + 1 < PR.LEVEL_TEMPLATES.length) {
        this.startSector(this.currentLevelIndex + 1, true);
      } else {
        this.startSector(0, false);
      }
    }

    pause() {
      if (this.mode !== "playing") return;
      this.mode = "paused";
      this.ui.onStateChange(this.mode, { level: this.level });
    }

    resume() {
      if (this.mode !== "paused") return;
      this.sound.unlock();
      this.mode = "playing";
      this.ui.onStateChange(this.mode, { level: this.level });
    }

    togglePause() {
      if (this.mode === "playing") this.pause();
      else if (this.mode === "paused") this.resume();
    }

    returnToMenu() {
      this.mode = "menu";
      this.level = cloneLevel(PR.LEVEL_TEMPLATES[0]);
      this.player = new PR.Player(this.level.spawn.x, this.level.spawn.y);
      this.particles.length = 0;
      this.beams.length = 0;
      this.floatingTexts.length = 0;
      this.exitUnlocked = false;
      this.ui.onMenuDataChange(this.bestScore, this.clearedSectors, this.sound.muted);
      this.ui.onStateChange(this.mode);
    }

    toggleMute() {
      this.sound.unlock();
      const muted = this.sound.toggleMute();
      this.ui.onMenuDataChange(this.bestScore, this.clearedSectors, muted);
      return muted;
    }

    _loop(timestamp) {
      const rawDt = (timestamp - this.lastTimestamp) / 1000;
      this.lastTimestamp = timestamp;
      const dt = Math.min(PR.CONFIG.FIXED_DT_MAX, Math.max(0.001, rawDt));

      this._handleGlobalKeys();

      if (this.mode === "playing") {
        this._updatePlaying(dt);
      } else if (this.mode === "menu") {
        this._updateMenuShowcase(dt);
      }

      this.renderer.render({
        level: this.level,
        player: this.player,
        camera: this.camera,
        time: this.time,
        elapsed: this.elapsed,
        score: this.score,
        cellsCarried: this.cellsCarried,
        exitUnlocked: this.exitUnlocked,
        bannerText: this.bannerText,
        bannerTimer: this.bannerTimer,
        shakeTimer: this.shakeTimer,
        shakeMagnitude: this.shakeMagnitude,
        damageFlash: this.damageFlash,
        particles: this.particles,
        beams: this.beams,
        floatingTexts: this.floatingTexts,
        selectedNode: this.selectedNode,
        selectedInRange: this.selectedNode ? this._isNodeInRange(this.selectedNode) : false,
        dashReadyRatio: 1 - this.player.dashCooldown / PR.CONFIG.PLAYER.DASH_COOLDOWN,
        mode: this.mode,
      });

      if (this.ui.onHudUpdate && (this.mode === "playing" || this.mode === "paused")) {
        const sourceOnline = !this.level.powerSource || this.level.powerSource.online;
        const poweredRelays = this.level.relays.filter((r) => r.powered).length;
        const totalRelays = this.level.relays.length;
        const rescuedSurvivors = this.level.survivors.filter((s) => s.rescued).length;
        const totalSurvivors = this.level.survivors.length;
        this.ui.onHudUpdate({
          levelCode: this.level.code,
          levelName: this.level.name,
          health: this.player.health,
          maxHealth: this.player.maxHealth,
          dashReadyRatio: 1 - this.player.dashCooldown / PR.CONFIG.PLAYER.DASH_COOLDOWN,
          cellsCarried: this.cellsCarried,
          sourceOnline,
          poweredRelays,
          totalRelays,
          rescuedSurvivors,
          totalSurvivors,
          exitUnlocked: this.exitUnlocked,
          score: this.score,
          elapsed: this.elapsed,
        });
      }

      this.input.endFrame();
      this.rafId = requestAnimationFrame(this._loop);
    }

    _handleGlobalKeys() {
      if (this.input.mutePressed()) {
        this.toggleMute();
      }
      if (this.input.pausePressed()) {
        if (this.mode === "playing" || this.mode === "paused") {
          this.togglePause();
        }
      }
      if (this.input.restartPressed()) {
        if (this.mode === "playing" || this.mode === "paused" || this.mode === "gameover") {
          this.restartSector();
        }
      }
    }

    _updateMenuShowcase(dt) {
      this.time += dt;
      this._updateMovingPlatforms(dt);
      this._updateHazards(dt);
      this._updateDrones(dt);

      const maxCamX = Math.max(0, this.level.width - PR.CONFIG.VIEW_WIDTH);
      if (this.level.singleScreen || maxCamX === 0) {
        this.camera.x = 0;
        this.camera.y = 0;
      } else {
        this.camera.x = (Math.sin(this.time * 0.16) * 0.5 + 0.5) * maxCamX;
        this.camera.y = 0;
      }
    }

    _updatePlaying(dt) {
      this.time += dt;

      if (this.shakeTimer > 0) this.shakeTimer = Math.max(0, this.shakeTimer - dt);
      if (this.damageFlash > 0) this.damageFlash = Math.max(0, this.damageFlash - dt * 2.4);
      if (this.bannerTimer > 0) this.bannerTimer = Math.max(0, this.bannerTimer - dt);
      if (this.winDelayTimer > 0) {
        this.winDelayTimer = Math.max(0, this.winDelayTimer - dt);
        if (this.winDelayTimer === 0) {
          this._completeSector();
          return;
        }
      }

      if (this.hitstopTimer > 0) {
        this.hitstopTimer = Math.max(0, this.hitstopTimer - dt);
        this._updateEffects(dt);
        return;
      }

      this.elapsed += dt;
      this._updateMovingPlatforms(dt);
      this._updateJumpPads(dt);
      this._updateHazards(dt);
      this._updateTempBlockers(dt);
      this._updateMovingArcs(dt);
      this._updateDrones(dt);
      this._updatePlayer(dt);
      this._updateNodeSelection();
      this._checkInteractions();
      this._updateEffects(dt);
      this._updateCamera(dt);
    }

    _updateMovingPlatforms(dt) {
      for (const p of this.level.platforms) {
        if (p.type !== "moving") continue;
        p.prevX = p.x;
        p.prevY = p.y;
        const wave = Math.sin(this.time * p.speed + p.phase);
        p.x = p.startX + wave * p.ax;
        p.y = p.startY + wave * p.ay;
        p.dx = p.x - p.prevX;
        p.dy = p.y - p.prevY;
      }
    }

    _updateJumpPads(dt) {
      for (const pad of this.level.jumpPads) {
        if (pad.bounceAnim > 0) {
          pad.bounceAnim = Math.max(0, pad.bounceAnim - dt * 3.8);
        }
      }
    }

    _updateHazards(dt) {
      for (const h of this.level.hazards) {
        const t = (this.time + h.phase) % h.period;
        const warnStart = h.period - h.activeDur - 0.55;
        if (t < warnStart) {
          h.state = "idle";
        } else if (t < h.period - h.activeDur) {
          h.state = "warn";
        } else {
          h.state = "active";
        }
      }
    }

    _updateTempBlockers(dt) {
      if (!this.level.tempBlockers) return;
      for (const tb of this.level.tempBlockers) {
        const t = (this.time + tb.phase) % tb.period;
        if (t < tb.openDur - 0.45) {
          tb.state = "open";
        } else if (t < tb.openDur) {
          tb.state = "warn";
        } else {
          tb.state = "locked";
        }
      }
    }

    _updateMovingArcs(dt) {
      if (!this.level.movingArcs) return;
      for (const ma of this.level.movingArcs) {
        ma.x += ma.dir * ma.speed * dt;
        if (ma.x <= ma.minX) {
          ma.x = ma.minX;
          ma.dir = 1;
        } else if (ma.x + ma.w >= ma.maxX) {
          ma.x = ma.maxX - ma.w;
          ma.dir = -1;
        }
      }
    }

    _updateDrones(dt) {
      for (const d of this.level.drones) {
        if (d.stunTimer > 0) {
          d.stunTimer = Math.max(0, d.stunTimer - dt);
          continue;
        }
        d.x += d.dir * d.speed * dt;
        if (d.x <= d.minX) {
          d.x = d.minX;
          d.dir = 1;
        } else if (d.x + d.w >= d.maxX) {
          d.x = d.maxX - d.w;
          d.dir = -1;
        }
        d.y = d.baseY + Math.sin(this.time * 4.5 + d.phase) * 7;
      }
    }

    _updatePlayer(dt) {
      const cfg = PR.CONFIG.PLAYER;
      const p = this.player;
      p.updateTimers(dt);

      // Carry player with moving platform they're standing on
      if (p.grounded && p.onPlatform && p.onPlatform.type === "moving") {
        p.x += p.onPlatform.dx;
        p.y += p.onPlatform.dy;
      }

      const moveAxis = this.input.getMoveAxis();
      if (moveAxis !== 0 && p.dashTimer <= 0) {
        p.facing = moveAxis;
      }

      // Buffer jump presses for crisp responsiveness
      if (this.input.jumpPressed()) {
        p.jumpBufferTimer = cfg.JUMP_BUFFER;
      }

      // Trigger Arc Dash
      if (this.input.dashPressed() && p.dashCooldown <= 0 && p.dashTimer <= 0) {
        this.sound.unlock();
        p.dashTimer = cfg.DASH_DURATION;
        p.dashCooldown = cfg.DASH_COOLDOWN;
        p.dashDir = moveAxis !== 0 ? moveAxis : p.facing;
        p.facing = p.dashDir;
        p.vx = p.dashDir * cfg.DASH_SPEED;
        p.vy = 0;
        p.squashX = 1.28;
        p.squashY = 0.78;
        this.sound.playDash();
        this._spawnBurst(p.cx, p.cy, "#38d9ff", 14, 230, 80);
        this._addShake(0.1, 3.5);
      }

      if (p.dashTimer > 0) {
        p.dashTimer = Math.max(0, p.dashTimer - dt);
        p.vx = p.dashDir * cfg.DASH_SPEED;
        p.vy = 0;
        if (Math.random() < 0.75) {
          p.afterimages.push({ x: p.x, y: p.y, alpha: 0.9 });
        }
        if (Math.random() < 0.65) {
          this.particles.push(new PR.Particle(p.cx, p.cy, -p.dashDir * 60, (Math.random() - 0.5) * 80, "#8beeff", 3.5, 0.25));
        }
      } else {
        // Standard horizontal acceleration
        const accel = p.grounded ? cfg.GROUND_ACCEL : cfg.AIR_ACCEL;
        const decel = p.grounded ? cfg.GROUND_DECEL : cfg.AIR_DECEL;
        if (moveAxis !== 0) {
          p.vx += moveAxis * accel * dt;
          if (Math.abs(p.vx) > cfg.MOVE_SPEED) {
            p.vx = Math.sign(p.vx) * cfg.MOVE_SPEED;
          }
        } else {
          const drop = decel * dt;
          if (Math.abs(p.vx) <= drop) p.vx = 0;
          else p.vx -= Math.sign(p.vx) * drop;
        }

        // Execute jump if buffered and within coyote time
        if (p.jumpBufferTimer > 0 && p.coyoteTimer > 0) {
          this.sound.unlock();
          p.vy = cfg.JUMP_VELOCITY;
          p.grounded = false;
          p.onPlatform = null;
          p.coyoteTimer = 0;
          p.jumpBufferTimer = 0;
          p.squashX = 0.8;
          p.squashY = 1.24;
          this.sound.playJump();
          this._spawnBurst(p.cx, p.y + p.h, "#c4e6ff", 7, 130, 120);
        }

        // Variable jump height cut when releasing jump early
        if (!this.input.jumpHeld() && p.vy < -220) {
          p.vy *= Math.pow(cfg.JUMP_CUT_MULTIPLIER, dt * 10);
        }

        // Apply gravity
        p.vy = Math.min(PR.CONFIG.MAX_FALL_SPEED, p.vy + PR.CONFIG.GRAVITY * dt);
      }

      // Move X and resolve solid horizontal collisions
      p.x += p.vx * dt;
      if (p.x < 0) {
        p.x = 0;
        p.vx = 0;
      }
      if (p.x + p.w > this.level.width) {
        p.x = this.level.width - p.w;
        p.vx = 0;
      }

      for (const plat of this.level.platforms) {
        if (plat.oneWay) continue;
        if (rectsOverlap(p, plat)) {
          if (p.vx > 0) {
            p.x = plat.x - p.w;
          } else if (p.vx < 0) {
            p.x = plat.x + plat.w;
          }
          p.vx = 0;
        }
      }

      if (this.level.blockers) {
        for (const blk of this.level.blockers) {
          if (rectsOverlap(p, blk)) {
            if (p.vx > 0) {
              p.x = blk.x - p.w;
            } else if (p.vx < 0) {
              p.x = blk.x + blk.w;
            }
            p.vx = 0;
          }
        }
      }

      if (this.level.tempBlockers) {
        for (const tb of this.level.tempBlockers) {
          if (tb.state === "open") continue;
          if (rectsOverlap(p, tb)) {
            if (p.vx > 0) p.x = tb.x - p.w;
            else if (p.vx < 0) p.x = tb.x + tb.w;
            p.vx = 0;
          }
        }
      }

      // Move Y and resolve vertical collisions
      const wasGrounded = p.grounded;
      const prevBottom = p.y + p.h;
      p.y += p.vy * dt;
      p.grounded = false;
      p.onPlatform = null;

      for (const plat of this.level.platforms) {
        if (!rectsOverlap(p, plat)) continue;

        if (plat.oneWay) {
          if (p.vy >= 0 && prevBottom <= plat.y + 12) {
            p.y = plat.y - p.h;
            p.vy = 0;
            p.grounded = true;
            p.onPlatform = plat;
          }
        } else {
          if (p.vy >= 0 && prevBottom <= plat.y + 18) {
            p.y = plat.y - p.h;
            p.vy = 0;
            p.grounded = true;
            p.onPlatform = plat;
          } else if (p.vy < 0) {
            p.y = plat.y + plat.h;
            p.vy = 0;
          }
        }
      }

      if (this.level.blockers) {
        for (const blk of this.level.blockers) {
          if (!rectsOverlap(p, blk)) continue;
          if (p.vy >= 0 && prevBottom <= blk.y + 18) {
            p.y = blk.y - p.h;
            p.vy = 0;
            p.grounded = true;
            p.onPlatform = blk;
          } else if (p.vy < 0) {
            p.y = blk.y + blk.h;
            p.vy = 0;
          }
        }
      }

      if (p.grounded) {
        p.coyoteTimer = cfg.COYOTE_TIME;
        if (!wasGrounded) {
          p.squashX = 1.22;
          p.squashY = 0.8;
          this.sound.playLand();
          this._spawnBurst(p.cx, p.y + p.h, "#8ea9c4", 5, 95, 160);
        }
      }

      // Fall off world recovery
      if (p.y > this.level.height + 120) {
        this._damagePlayer(1, "Fell into blackout chasm.", true);
      }
    }

    _getConnectionNodes() {
      const nodes = [];
      if (this.level.powerSource && !this.level.powerSource.online) {
        nodes.push({ kind: "powerSource", item: this.level.powerSource });
      }
      if (this.level.junctions) {
        for (const j of this.level.junctions) {
          if (!j.connected) nodes.push({ kind: "junction", item: j });
        }
      }
      for (const r of this.level.relays) {
        if (!r.powered) nodes.push({ kind: "relay", item: r });
      }
      return nodes;
    }

    _isNodeInRange(node) {
      if (!node || !node.item) return false;
      const it = node.item;
      const cx = it.x + it.w * 0.5;
      const cy = it.y + it.h * 0.5;
      const dx = this.player.cx - cx;
      const dy = this.player.cy - cy;
      return Math.hypot(dx, dy) <= 135;
    }

    _updateNodeSelection() {
      const nodes = this._getConnectionNodes();
      if (nodes.length === 0) {
        this.selectedNode = null;
        return;
      }

      // Keep selection valid if current node was completed
      if (this.selectedNode) {
        const stillValid = nodes.find((n) => n.item === this.selectedNode.item);
        if (!stillValid) this.selectedNode = null;
      }

      // 1. Mouse hover / click selection
      const worldMouseX = this.input.mouseX + this.camera.x;
      const worldMouseY = this.input.mouseY + this.camera.y;
      let hovered = null;
      for (const n of nodes) {
        const it = n.item;
        const pad = 16;
        if (
          worldMouseX >= it.x - pad &&
          worldMouseX <= it.x + it.w + pad &&
          worldMouseY >= it.y - pad &&
          worldMouseY <= it.y + it.h + pad
        ) {
          hovered = n;
          break;
        }
      }

      if (hovered && (this.input.mouseMoved || this.input.mouseClicked)) {
        this.selectedNode = hovered;
      }

      // 2. Keyboard cycling (Tab / Q)
      if (this.input.selectNextPressed()) {
        this.sound.unlock();
        this.sound.playClick();
        if (!this.selectedNode) {
          this.selectedNode = nodes[0];
        } else {
          const idx = nodes.findIndex((n) => n.item === this.selectedNode.item);
          this.selectedNode = nodes[(idx + 1) % nodes.length];
        }
      }

      // 3. Mouse click or Keyboard E / Enter to connect & activate
      const clickedHovered = this.input.mouseClicked && hovered;
      const keyActivate = this.input.activatePressed();

      if (clickedHovered || keyActivate) {
        this.sound.unlock();
        let target = clickedHovered ? hovered : this.selectedNode;
        if (!target || !this._isNodeInRange(target)) {
          // Fall back to nearest in-range node if pressing E/Enter
          const inRange = nodes.find((n) => this._isNodeInRange(n));
          if (inRange) target = inRange;
        }

        if (target) {
          this.selectedNode = target;
          if (this._isNodeInRange(target)) {
            this._activateNode(target);
          } else {
            const it = target.item;
            this.floatingTexts.push(
              new PR.FloatingText(it.x + it.w * 0.5, it.y - 18, "MOVE CLOSER TO LINK", "#ffbe2e", 1.0)
            );
          }
        }
      }
    }

    _activateNode(node) {
      const pts = PR.CONFIG.SCORING;
      const p = this.player;
      if (node.kind === "powerSource") {
        const ps = node.item;
        if (ps.online) return;
        ps.online = true;
        this.checkpoint = { x: ps.x + ps.w * 0.5 - p.w * 0.5, y: ps.y + ps.h - p.h };
        this._addScore(pts.POWER_SOURCE, ps.x + ps.w * 0.5, ps.y - 26, `${ps.label} ONLINE +300`, "#ffbe2e");
        this.sound.playPowerStationOnline();
        this.hitstopTimer = 0.065;
        this._addShake(0.28, 7);
        this.beams.push(new PR.EnergyBeam(ps.x + ps.w * 0.5, ps.y, ps.x + ps.w * 0.5, ps.y - 120, "#ffbe2e", 0.65));
        this._spawnBurst(ps.x + ps.w * 0.5, ps.y + 30, "#ffbe2e", 28, 320, 70);
        this._spawnBurst(ps.x + ps.w * 0.5, ps.y + 30, "#38d9ff", 24, 280, 40);
        this.bannerText = `MAIN POWER STATION ONLINE (${ps.voltage}) — TRUNK FEEDERS ENERGIZED!`;
        this.bannerTimer = 3.8;
        this._propagateElectricity();
        this._checkExitUnlock();
      } else if (node.kind === "junction") {
        const j = node.item;
        if (j.connected) return;
        if (this.level.powerSource && !this.level.powerSource.online) {
          this.floatingTexts.push(
            new PR.FloatingText(j.x + j.w * 0.5, j.y - 16, "START MAIN PLANT FIRST!", "#ff7b93", 1.25)
          );
          return;
        }
        j.connected = true;
        this._addScore(pts.CABLE_JUNCTION, j.x + j.w * 0.5, j.y - 16, `${j.label} +200`, "#38d9ff");
        this.sound.playCableSplice();
        this._addShake(0.14, 4);
        this.beams.push(new PR.EnergyBeam(p.cx, p.cy, j.x + j.w * 0.5, j.y + j.h * 0.5, "#ffbe2e", 0.42));
        this._spawnBurst(j.x + j.w * 0.5, j.y + j.h * 0.5, "#38d9ff", 18, 240, 60);
        this._spawnBurst(j.x + j.w * 0.5, j.y + j.h * 0.5, "#ffbe2e", 12, 200, 40);
        this._propagateElectricity();
        this._checkExitUnlock();
      } else if (node.kind === "relay") {
        const r = node.item;
        if (r.powered) return;
        if (this.level.powerSource && !this.level.powerSource.online) {
          this.floatingTexts.push(
            new PR.FloatingText(r.x + r.w * 0.5, r.y - 20, "START MAIN PLANT FIRST!", "#ff7b93", 1.3)
          );
          return;
        }
        if (this.cellsCarried <= 0) {
          this.floatingTexts.push(
            new PR.FloatingText(r.x + r.w * 0.5, r.y - 20, "NEED ENERGY CELLS!", "#ffbe2e", 1.1)
          );
          return;
        }
        const needed = r.requiredCells - r.deposited;
        const transfer = Math.min(needed, this.cellsCarried);
        if (transfer > 0) {
          r.deposited += transfer;
          this.cellsCarried -= transfer;
          this.beams.push(new PR.EnergyBeam(p.cx, p.cy, r.x + r.w * 0.5, r.y + 30, "#38d9ff", 0.5));
          this._spawnBurst(r.x + r.w * 0.5, r.y + 30, "#38d9ff", 16, 220, 40);

          if (r.deposited >= r.requiredCells) {
            r.powered = true;
            this.checkpoint = { x: r.x + r.w * 0.5 - p.w * 0.5, y: r.y + r.h - p.h };
            this._addScore(pts.RELAY, r.x + r.w * 0.5, r.y - 24, `${r.label} ONLINE +500`, "#38ef7d");
            this.sound.playRelayPower();
            this.hitstopTimer = 0.055;
            this._addShake(0.24, 6);
            this._spawnBurst(r.x + r.w * 0.5, r.y + 20, "#ffbe2e", 26, 300, 90);
            this._spawnBurst(r.x + r.w * 0.5, r.y + 20, "#38ef7d", 20, 260, 40);
            this._propagateElectricity();
            this._checkExitUnlock();
          } else {
            this.sound.playPickupCell();
            this.floatingTexts.push(
              new PR.FloatingText(r.x + r.w * 0.5, r.y - 18, `CELL LOADED (${r.deposited}/${r.requiredCells})`, "#8beeff", 1.1)
            );
          }
        }
      }
    }

    _checkInteractions() {
      const p = this.player;
      const pts = PR.CONFIG.SCORING;

      // 1. Jump Pads
      for (const pad of this.level.jumpPads) {
        if (rectsOverlap(p, pad) && p.vy >= -80) {
          p.vy = pad.boost;
          p.grounded = false;
          p.onPlatform = null;
          p.coyoteTimer = 0;
          p.squashX = 0.74;
          p.squashY = 1.32;
          pad.bounceAnim = 1;
          this.sound.playJumpPad();
          this._spawnBurst(pad.x + pad.w * 0.5, pad.y, "#38ef7d", 14, 220, 120);
          this._addShake(0.08, 3);
        }
      }

      // 2. Energy Cells (generous pickup radius)
      for (const c of this.level.cells) {
        if (c.collected) continue;
        const box = { x: c.x - 8, y: c.y - 8, w: c.w + 16, h: c.h + 16 };
        if (rectsOverlap(p, box)) {
          c.collected = true;
          this.cellsCarried += 1;
          this._addScore(pts.CELL, c.x + c.w * 0.5, c.y, "+100 CELL", "#38d9ff");
          this.sound.playPickupCell();
          this._spawnBurst(c.x + c.w * 0.5, c.y + c.h * 0.5, "#38d9ff", 14, 210, 80);
        }
      }

      // 3. Bonus Surge Orbs
      for (const o of this.level.orbs) {
        if (o.collected) continue;
        const box = { x: o.x - o.r - 8, y: o.y - o.r - 8, w: (o.r + 8) * 2, h: (o.r + 8) * 2 };
        if (rectsOverlap(p, box)) {
          o.collected = true;
          this._addScore(pts.BONUS_ORB, o.x, o.y - 10, "+250 SURGE", "#ffbe2e");
          this.sound.playPickupOrb();
          this._spawnBurst(o.x, o.y, "#ffbe2e", 18, 250, 60);
        }
      }

      // 4. Survivors
      for (const s of this.level.survivors) {
        if (s.rescued) continue;
        const box = { x: s.x - 14, y: s.y - 10, w: s.w + 28, h: s.h + 14 };
        if (rectsOverlap(p, box)) {
          s.rescued = true;
          this._addScore(pts.SURVIVOR, s.x + s.w * 0.5, s.y - 14, `${s.name} RESCUED +400`, "#38ef7d");
          this.sound.playRescue();
          this._spawnBurst(s.x + s.w * 0.5, s.y + 20, "#ffbe2e", 22, 260, -40);
          this._spawnBurst(s.x + s.w * 0.5, s.y + 20, "#38ef7d", 14, 190, -20);
          this._checkExitUnlock();
        }
      }

      // 4.5. Main Power Station (root electricity source for the entire level)
      if (this.level.powerSource && !this.level.powerSource.online) {
        const ps = this.level.powerSource;
        const psAura = { x: ps.x - 22, y: ps.y - 16, w: ps.w + 44, h: ps.h + 20 };
        if (rectsOverlap(p, psAura)) {
          ps.online = true;
          this.checkpoint = { x: ps.x + ps.w * 0.5 - p.w * 0.5, y: ps.y + ps.h - p.h };
          this._addScore(pts.POWER_SOURCE, ps.x + ps.w * 0.5, ps.y - 26, `${ps.label} ONLINE +300`, "#ffbe2e");
          this.sound.playPowerStationOnline();
          this.hitstopTimer = 0.065;
          this._addShake(0.28, 7);
          this.beams.push(new PR.EnergyBeam(ps.x + ps.w * 0.5, ps.y, ps.x + ps.w * 0.5, ps.y - 120, "#ffbe2e", 0.65));
          this._spawnBurst(ps.x + ps.w * 0.5, ps.y + 30, "#ffbe2e", 28, 320, 70);
          this._spawnBurst(ps.x + ps.w * 0.5, ps.y + 30, "#38d9ff", 24, 280, 40);
          this.bannerText = `MAIN POWER STATION ONLINE (${ps.voltage}) — TRUNK FEEDERS ENERGIZED!`;
          this.bannerTimer = 3.8;
          this._checkExitUnlock();
        }
      }

      // 4.75. Interactive Cable Junctions (splice cables to transfer power to critical facilities)
      if (this.level.junctions) {
        for (const j of this.level.junctions) {
          if (j.connected) continue;
          const jAura = { x: j.x - 16, y: j.y - 16, w: j.w + 32, h: j.h + 32 };
          if (!rectsOverlap(p, jAura)) continue;

          if (this.level.powerSource && !this.level.powerSource.online) {
            if (!j._warnCooldown || this.time > j._warnCooldown) {
              j._warnCooldown = this.time + 2.0;
              this.floatingTexts.push(
                new PR.FloatingText(j.x + j.w * 0.5, j.y - 16, "START MAIN PLANT FIRST!", "#ff7b93", 1.25)
              );
            }
            continue;
          }

          j.connected = true;
          this._addScore(pts.CABLE_JUNCTION, j.x + j.w * 0.5, j.y - 16, `${j.label} +200`, "#38d9ff");
          this.sound.playCableSplice();
          this._addShake(0.14, 4);
          this.beams.push(new PR.EnergyBeam(p.cx, p.cy, j.x + j.w * 0.5, j.y + j.h * 0.5, "#ffbe2e", 0.42));
          this._spawnBurst(j.x + j.w * 0.5, j.y + j.h * 0.5, "#38d9ff", 18, 240, 60);
          this._spawnBurst(j.x + j.w * 0.5, j.y + j.h * 0.5, "#ffbe2e", 12, 200, 40);
          this._checkExitUnlock();
        }
      }

      // 5. Relay Terminals (auto-deposit carried cells on approach once Main Plant is online)
      for (const r of this.level.relays) {
        if (r.powered) continue;
        const aura = { x: r.x - 24, y: r.y - 16, w: r.w + 48, h: r.h + 24 };
        if (!rectsOverlap(p, aura)) continue;

        if (this.level.powerSource && !this.level.powerSource.online) {
          if (!r._warnCooldown || this.time > r._warnCooldown) {
            r._warnCooldown = this.time + 2.0;
            this.floatingTexts.push(
              new PR.FloatingText(r.x + r.w * 0.5, r.y - 20, "START MAIN PLANT FIRST!", "#ff7b93", 1.3)
            );
          }
          continue;
        }

        if (this.cellsCarried <= 0) continue;
        {
          const needed = r.requiredCells - r.deposited;
          const transfer = Math.min(needed, this.cellsCarried);
          if (transfer > 0) {
            r.deposited += transfer;
            this.cellsCarried -= transfer;
            this.beams.push(new PR.EnergyBeam(p.cx, p.cy, r.x + r.w * 0.5, r.y + 30, "#38d9ff", 0.5));
            this._spawnBurst(r.x + r.w * 0.5, r.y + 30, "#38d9ff", 16, 220, 40);

            if (r.deposited >= r.requiredCells) {
              r.powered = true;
              this.checkpoint = { x: r.x + r.w * 0.5 - p.w * 0.5, y: r.y + r.h - p.h };
              this._addScore(pts.RELAY, r.x + r.w * 0.5, r.y - 24, `${r.label} ONLINE +500`, "#38ef7d");
              this.sound.playRelayPower();
              this.hitstopTimer = 0.055;
              this._addShake(0.24, 6);
              this._spawnBurst(r.x + r.w * 0.5, r.y + 20, "#ffbe2e", 26, 300, 90);
              this._spawnBurst(r.x + r.w * 0.5, r.y + 20, "#38ef7d", 20, 260, 40);
              this._checkExitUnlock();
            } else {
              this.sound.playPickupCell();
              this.floatingTexts.push(
                new PR.FloatingText(r.x + r.w * 0.5, r.y - 18, `CELL LOADED (${r.deposited}/${r.requiredCells})`, "#8beeff", 1.1)
              );
            }
          }
        }
      }

      // 6. Active Hazards & Moving Electrical Hazards (Arc Dash grants brief pass-through immunity!)
      if (p.invulnTimer <= 0 && p.dashTimer <= 0) {
        for (const h of this.level.hazards) {
          if (h.state !== "active") continue;
          const hitBox = { x: h.x + 6, y: h.y, w: Math.max(6, h.w - 12), h: h.h };
          if (rectsOverlap(p, hitBox)) {
            this._damagePlayer(1, "Overloaded by high-voltage arc.", false);
            break;
          }
        }
        if (this.level.movingArcs && p.invulnTimer <= 0) {
          for (const ma of this.level.movingArcs) {
            if (rectsOverlap(p, ma)) {
              this._damagePlayer(1, "Struck by moving electrical arc.", false);
              break;
            }
          }
        }
      }

      // 7. Drones (stomp from above to stun & bounce, otherwise take damage)
      for (const d of this.level.drones) {
        if (!rectsOverlap(p, d)) continue;
        if (d.stunTimer > 0) continue;

        const stomping = p.vy > 0 && p.y + p.h - p.vy * 0.025 <= d.y + 18;
        if (stomping) {
          d.stunTimer = 4.0;
          p.vy = PR.CONFIG.PLAYER.STOMP_BOUNCE;
          p.squashX = 1.24;
          p.squashY = 0.78;
          this._addScore(pts.DRONE_STOMP, d.x + d.w * 0.5, d.y - 10, "+150 STUN", "#38d9ff");
          this.sound.playStomp();
          this.hitstopTimer = 0.045;
          this._addShake(0.12, 4);
          this._spawnBurst(d.x + d.w * 0.5, d.y + d.h * 0.5, "#ffbe2e", 16, 220, 140);
        } else if (p.invulnTimer <= 0 && p.dashTimer <= 0) {
          this._damagePlayer(1, "Hit by rogue Spark Drone.", false);
        }
      }

      // 8. Exit Gate
      if (this.exitUnlocked && rectsOverlap(p, this.level.exit)) {
        this._completeSector();
      }
    }

    _propagateElectricity() {
      const lvl = this.level;
      const sourceLive = !lvl.powerSource || lvl.powerSource.online;

      // Reset energized state across relays, conduits, and facilities
      for (const r of lvl.relays) {
        r.reachable = false;
      }
      for (const c of lvl.conduits) {
        c.energized = false;
      }

      if (sourceLive) {
        // 1. Trunk feeders carry power from Main Power Station to root substations
        for (const c of lvl.conduits) {
          if (c.type === "trunk") {
            c.energized = true;
            const targetRelay = lvl.relays.find((r) => r.id === c.relayId);
            if (targetRelay) targetRelay.reachable = true;
          }
        }

        // 2. Iteratively propagate electricity through powered relays & connected junctions
        let changed = true;
        while (changed) {
          changed = false;
          for (const c of lvl.conduits) {
            if (c.energized) continue;
            const srcRelay = lvl.relays.find((r) => r.id === c.relayId);
            if (!srcRelay || !srcRelay.powered || !srcRelay.reachable) continue;
            const junc = c.junctionId && lvl.junctions
              ? lvl.junctions.find((j) => j.id === c.junctionId)
              : null;
            if (junc && !junc.connected) continue;

            c.energized = true;
            changed = true;
          }
        }
      }

      // 3. Update critical facilities based on whether their feeding line is energized
      if (lvl.landmarks) {
        for (const lm of lvl.landmarks) {
          if (lm.kind === "power_station" && lvl.powerSource) {
            lm.energized = sourceLive;
            continue;
          }
          if (lm.relayId) {
            const feedingConduit = lvl.conduits.find(
              (c) => c.type !== "trunk" && c.relayId === lm.relayId && (!lm.junctionId || c.junctionId === lm.junctionId)
            );
            const relay = lvl.relays.find((r) => r.id === lm.relayId);
            const nowEnergized = Boolean(
              sourceLive &&
              relay &&
              relay.powered &&
              (!feedingConduit || feedingConduit.energized)
            );
            if (nowEnergized && lm.energized === false && lm.kind !== "streetlamp") {
              const fx = lm.x + lm.w * 0.5;
              const fy = lm.y + lm.h * 0.35;
              this._spawnBurst(fx, fy, "#38ef7d", 16, 220, 40);
              this._spawnBurst(fx, fy, "#38d9ff", 12, 180, 20);
              this.floatingTexts.push(
                new PR.FloatingText(fx, lm.y - 12, `⚡ ${lm.label || "FACILITY"} POWERED!`, "#38ef7d", 1.25)
              );
            }
            lm.energized = nowEnergized;
          } else {
            lm.energized = sourceLive;
          }
        }
      }
    }

    verifyElectricalGrid() {
      const lvl = this.level;
      const sourceOnline = !lvl.powerSource || lvl.powerSource.online;
      const totalPaths = lvl.conduits.length;
      const connectedPaths = lvl.conduits.filter((c) => c.energized).length;

      const criticalLandmarks = (lvl.landmarks || []).filter(
        (lm) => lm.kind !== "streetlamp" && (lm.relayId || lm.kind === "power_station")
      );
      const facilityStates = criticalLandmarks.map((lm) => ({
        label: lm.label || lm.kind,
        kind: lm.kind,
        energized: Boolean(lm.energized),
      }));
      const poweredFacilities = facilityStates.filter((f) => f.energized).length;
      const totalFacilities = facilityStates.length;

      return {
        sourceOnline,
        connectedPaths,
        totalPaths,
        poweredFacilities,
        totalFacilities,
        allPathsConnected: totalPaths > 0 && connectedPaths === totalPaths,
        allFacilitiesPowered: totalFacilities > 0 && poweredFacilities === totalFacilities,
        facilityStates,
      };
    }

    _checkExitUnlock() {
      if (this.exitUnlocked) return;
      const grid = this.verifyElectricalGrid();
      const allRelays = this.level.relays.every((r) => r.powered);
      const allJunctions = !this.level.junctions || this.level.junctions.every((j) => j.connected);
      const allSurvivors = this.level.survivors.every((s) => s.rescued);

      if (this.level.winOnPower && grid.sourceOnline && grid.allPathsConnected && grid.allFacilitiesPowered && allRelays && allJunctions) {
        this.exitUnlocked = true;
        this.bannerText = "ELECTRICITY RESTORED TO ALL CRITICAL FACILITIES — SECTOR COMPLETE!";
        this.bannerTimer = 3.0;
        this.sound.playGateOpen();
        this.winDelayTimer = 0.9;
        return;
      }

      if (grid.totalFacilities > 1 && grid.poweredFacilities > 0 && !grid.allFacilitiesPowered) {
        const remaining = grid.facilityStates.filter((f) => !f.energized).map((f) => f.label).join(", ");
        this.bannerText = `FACILITIES ONLINE (${grid.poweredFacilities}/${grid.totalFacilities}) — POWER ${remaining} SIMULTANEOUSLY!`;
        this.bannerTimer = 3.2;
      }

      if (grid.sourceOnline && grid.allPathsConnected && grid.allFacilitiesPowered && allRelays && allJunctions && allSurvivors) {
        this.exitUnlocked = true;
        this.bannerText = "ALL SYSTEMS ONLINE — REACH THE EXTRACTION GATE!";
        this.bannerTimer = 5.0;
        this.sound.playGateOpen();
        const ex = this.level.exit;
        this._spawnBurst(ex.x + ex.w * 0.5, ex.y + ex.h * 0.5, "#38ef7d", 32, 280, -40);
      }
    }

    _damagePlayer(amount, reason, respawnAtCheckpoint) {
      const p = this.player;
      p.health = Math.max(0, p.health - amount);
      p.invulnTimer = PR.CONFIG.PLAYER.INVULN_TIME;
      this.damageFlash = 1.0;
      this.hitstopTimer = 0.07;
      this._addShake(0.28, 8);
      this.sound.playHurt();
      this._spawnBurst(p.cx, p.cy, "#ff4d6d", 22, 270, 160);

      if (p.health <= 0) {
        this._saveBestScore(this.score);
        this.mode = "gameover";
        this.ui.onStateChange(this.mode, {
          reason,
          score: this.score,
          bestScore: this.bestScore,
          time: this.elapsed,
          rescued: this.level.survivors.filter((s) => s.rescued).length,
          totalSurvivors: this.level.survivors.length,
        });
        return;
      }

      if (respawnAtCheckpoint) {
        p.resetPosition(this.checkpoint.x, this.checkpoint.y);
      } else {
        p.vy = -340;
        p.vx = -p.facing * 240;
      }
    }

    _completeSector() {
      const pts = PR.CONFIG.SCORING;
      const healthBonus = this.player.health * pts.HEALTH_BONUS;
      const timeRatio = Math.max(0, 1 - this.elapsed / (this.level.parTime * 1.8));
      const timeBonus = Math.round(pts.TIME_BONUS_MAX * timeRatio);
      const clearBonus = pts.SECTOR_CLEAR;

      this.score += clearBonus + healthBonus + timeBonus;
      this.runScore = this.score;
      this._saveBestScore(this.score);
      this._markSectorCleared(this.level.id);
      this.sound.playSectorClear();

      const stats = {
        level: this.level,
        time: this.elapsed,
        healthBonus,
        timeBonus,
        clearBonus,
        score: this.score,
        bestScore: this.bestScore,
        isLastSector: this.currentLevelIndex >= PR.LEVEL_TEMPLATES.length - 1,
      };

      this.mode = stats.isLastSector ? "victory" : "complete";
      this.ui.onMenuDataChange(this.bestScore, this.clearedSectors, this.sound.muted);
      this.ui.onStateChange(this.mode, stats);
    }

    _addScore(points, x, y, label, color) {
      this.score += points;
      this.floatingTexts.push(new PR.FloatingText(x, y, label, color, 1.05));
    }

    _addShake(duration, magnitude) {
      this.shakeTimer = Math.max(this.shakeTimer, duration);
      this.shakeMagnitude = Math.max(this.shakeMagnitude, magnitude);
    }

    _spawnBurst(x, y, color, count, speed, gravity = 0) {
      for (let i = 0; i < count; i++) {
        const angle = Math.random() * Math.PI * 2;
        const mag = speed * (0.35 + Math.random() * 0.75);
        this.particles.push(
          new PR.Particle(
            x,
            y,
            Math.cos(angle) * mag,
            Math.sin(angle) * mag,
            color,
            2.5 + Math.random() * 3.5,
            0.3 + Math.random() * 0.35,
            gravity
          )
        );
      }
    }

    _updateEffects(dt) {
      for (let i = this.particles.length - 1; i >= 0; i--) {
        if (!this.particles[i].update(dt)) this.particles.splice(i, 1);
      }
      for (let i = this.beams.length - 1; i >= 0; i--) {
        if (!this.beams[i].update(dt)) this.beams.splice(i, 1);
      }
      for (let i = this.floatingTexts.length - 1; i >= 0; i--) {
        if (!this.floatingTexts[i].update(dt)) this.floatingTexts.splice(i, 1);
      }
    }

    _snapCamera() {
      if (this.level.singleScreen) {
        this.camera.x = 0;
        this.camera.y = 0;
        return;
      }
      const targetX = this.player.cx - PR.CONFIG.VIEW_WIDTH * 0.42;
      const targetY = this.player.cy - PR.CONFIG.VIEW_HEIGHT * 0.56;
      const maxX = Math.max(0, this.level.width - PR.CONFIG.VIEW_WIDTH);
      const maxY = Math.max(0, this.level.height - PR.CONFIG.VIEW_HEIGHT);
      this.camera.x = Math.max(0, Math.min(maxX, targetX));
      this.camera.y = Math.max(0, Math.min(maxY, targetY));
    }

    _updateCamera(dt) {
      if (this.level.singleScreen) {
        this.camera.x = 0;
        this.camera.y = 0;
        return;
      }
      const lookAhead = this.player.facing * 95;
      const targetX = this.player.cx + lookAhead - PR.CONFIG.VIEW_WIDTH * 0.45;
      const targetY = this.player.cy - PR.CONFIG.VIEW_HEIGHT * 0.55;
      const maxX = Math.max(0, this.level.width - PR.CONFIG.VIEW_WIDTH);
      const maxY = Math.max(0, this.level.height - PR.CONFIG.VIEW_HEIGHT);
      const clampedX = Math.max(0, Math.min(maxX, targetX));
      const clampedY = Math.max(0, Math.min(maxY, targetY));

      const smooth = Math.min(1, dt * 6.5);
      this.camera.x += (clampedX - this.camera.x) * smooth;
      this.camera.y += (clampedY - this.camera.y) * smooth;
    }
  }

  PR.GameEngine = GameEngine;
})(window.PowerRescue);
