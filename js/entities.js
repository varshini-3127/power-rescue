window.PowerRescue = window.PowerRescue || {};

(function (PR) {
  "use strict";

  class Player {
    constructor(x, y) {
      const cfg = PR.CONFIG.PLAYER;
      this.x = x;
      this.y = y;
      this.w = cfg.WIDTH;
      this.h = cfg.HEIGHT;
      this.vx = 0;
      this.vy = 0;
      this.facing = 1;

      this.grounded = false;
      this.onPlatform = null;
      this.coyoteTimer = 0;
      this.jumpBufferTimer = 0;

      this.dashTimer = 0;
      this.dashCooldown = 0;
      this.dashDir = 1;
      this.afterimages = [];

      this.health = cfg.MAX_HEALTH;
      this.maxHealth = cfg.MAX_HEALTH;
      this.invulnTimer = 0;

      this.animTime = 0;
      this.squashX = 1;
      this.squashY = 1;
      this.scarfTrail = [];
    }

    get cx() {
      return this.x + this.w * 0.5;
    }

    get cy() {
      return this.y + this.h * 0.5;
    }

    resetPosition(x, y) {
      this.x = x;
      this.y = y;
      this.vx = 0;
      this.vy = 0;
      this.grounded = false;
      this.onPlatform = null;
      this.dashTimer = 0;
      this.afterimages.length = 0;
    }

    updateTimers(dt) {
      this.animTime += dt;
      if (this.coyoteTimer > 0) this.coyoteTimer = Math.max(0, this.coyoteTimer - dt);
      if (this.jumpBufferTimer > 0) this.jumpBufferTimer = Math.max(0, this.jumpBufferTimer - dt);
      if (this.dashCooldown > 0) this.dashCooldown = Math.max(0, this.dashCooldown - dt);
      if (this.invulnTimer > 0) this.invulnTimer = Math.max(0, this.invulnTimer - dt);

      // Smoothly return squash/stretch back to (1, 1)
      this.squashX += (1 - this.squashX) * Math.min(1, dt * 14);
      this.squashY += (1 - this.squashY) * Math.min(1, dt * 14);

      // Decay dash afterimages
      for (let i = this.afterimages.length - 1; i >= 0; i--) {
        this.afterimages[i].alpha -= dt * 4.5;
        if (this.afterimages[i].alpha <= 0) {
          this.afterimages.splice(i, 1);
        }
      }

      // Scarf / energy ribbon trail
      this.scarfTrail.unshift({ x: this.cx - this.facing * 6, y: this.y + 18 });
      if (this.scarfTrail.length > 7) this.scarfTrail.pop();
    }
  }

  class Particle {
    constructor(x, y, vx, vy, color, size, life, gravity = 0) {
      this.x = x;
      this.y = y;
      this.vx = vx;
      this.vy = vy;
      this.color = color;
      this.size = size;
      this.life = life;
      this.maxLife = life;
      this.gravity = gravity;
    }

    update(dt) {
      this.life -= dt;
      this.vy += this.gravity * dt;
      this.x += this.vx * dt;
      this.y += this.vy * dt;
      return this.life > 0;
    }
  }

  class EnergyBeam {
    constructor(fromX, fromY, toX, toY, color, life = 0.55) {
      this.fromX = fromX;
      this.fromY = fromY;
      this.toX = toX;
      this.toY = toY;
      this.color = color;
      this.life = life;
      this.maxLife = life;
    }

    update(dt) {
      this.life -= dt;
      return this.life > 0;
    }
  }

  class FloatingText {
    constructor(x, y, text, color = "#ffffff", life = 1.0) {
      this.x = x;
      this.y = y;
      this.vy = -58;
      this.text = text;
      this.color = color;
      this.life = life;
      this.maxLife = life;
    }

    update(dt) {
      this.life -= dt;
      this.y += this.vy * dt;
      this.vy *= 0.94;
      return this.life > 0;
    }
  }

  PR.Player = Player;
  PR.Particle = Particle;
  PR.EnergyBeam = EnergyBeam;
  PR.FloatingText = FloatingText;
})(window.PowerRescue);
