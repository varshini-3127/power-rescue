window.PowerRescue = window.PowerRescue || {};

(function (PR) {
  "use strict";

  class InputManager {
    constructor() {
      this.keys = new Set();
      this.justPressed = new Set();
      this.justReleased = new Set();
      this.touchState = { left: false, right: false, jump: false, dash: false };
      this.prevTouchJump = false;
      this.prevTouchDash = false;

      this.canvas = null;
      this.mouseX = 0;
      this.mouseY = 0;
      this.mouseClicked = false;
      this.mouseMoved = false;

      this._onKeyDown = this._onKeyDown.bind(this);
      this._onKeyUp = this._onKeyUp.bind(this);
      this._onBlur = this._onBlur.bind(this);
      this._onMouseMove = this._onMouseMove.bind(this);
      this._onMouseDown = this._onMouseDown.bind(this);

      window.addEventListener("keydown", this._onKeyDown, { passive: false });
      window.addEventListener("keyup", this._onKeyUp);
      window.addEventListener("blur", this._onBlur);
    }

    attachCanvas(canvas) {
      this.canvas = canvas;
      if (!canvas) return;
      canvas.addEventListener("mousemove", this._onMouseMove);
      canvas.addEventListener("mousedown", this._onMouseDown);
    }

    _updateMousePos(e) {
      if (!this.canvas) return;
      const rect = this.canvas.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      this.mouseX = ((e.clientX - rect.left) / rect.width) * PR.CONFIG.VIEW_WIDTH;
      this.mouseY = ((e.clientY - rect.top) / rect.height) * PR.CONFIG.VIEW_HEIGHT;
    }

    _onMouseMove(e) {
      this._updateMousePos(e);
      this.mouseMoved = true;
    }

    _onMouseDown(e) {
      if (e.button !== 0) return;
      this._updateMousePos(e);
      this.mouseClicked = true;
    }

    _onKeyDown(e) {
      const code = e.code;
      if (
        code === "Space" ||
        code === "ArrowUp" ||
        code === "ArrowDown" ||
        code === "ArrowLeft" ||
        code === "ArrowRight" ||
        code === "Tab"
      ) {
        e.preventDefault();
      }
      if (!this.keys.has(code)) {
        this.justPressed.add(code);
      }
      this.keys.add(code);
    }

    _onKeyUp(e) {
      const code = e.code;
      if (this.keys.has(code)) {
        this.justReleased.add(code);
      }
      this.keys.delete(code);
    }

    _onBlur() {
      this.keys.clear();
      this.justPressed.clear();
      this.justReleased.clear();
      this.touchState.left = false;
      this.touchState.right = false;
      this.touchState.jump = false;
      this.touchState.dash = false;
    }

    bindTouchButtons(elements) {
      const bindHold = (el, key) => {
        if (!el) return;
        const down = (e) => {
          e.preventDefault();
          this.touchState[key] = true;
        };
        const up = (e) => {
          e.preventDefault();
          this.touchState[key] = false;
        };
        el.addEventListener("pointerdown", down);
        el.addEventListener("pointerup", up);
        el.addEventListener("pointercancel", up);
        el.addEventListener("pointerleave", up);
      };

      bindHold(elements.left, "left");
      bindHold(elements.right, "right");
      bindHold(elements.jump, "jump");
      bindHold(elements.dash, "dash");
    }

    isDown(codes) {
      return codes.some((c) => this.keys.has(c));
    }

    wasPressed(codes) {
      return codes.some((c) => this.justPressed.has(c));
    }

    wasReleased(codes) {
      return codes.some((c) => this.justReleased.has(c));
    }

    getMoveAxis() {
      const left = this.isDown(["ArrowLeft", "KeyA"]) || this.touchState.left;
      const right = this.isDown(["ArrowRight", "KeyD"]) || this.touchState.right;
      return (right ? 1 : 0) - (left ? 1 : 0);
    }

    jumpPressed() {
      const touchJustPressed = this.touchState.jump && !this.prevTouchJump;
      return this.wasPressed(["Space", "ArrowUp", "KeyW"]) || touchJustPressed;
    }

    jumpHeld() {
      return this.isDown(["Space", "ArrowUp", "KeyW"]) || this.touchState.jump;
    }

    dashPressed() {
      const touchJustPressed = this.touchState.dash && !this.prevTouchDash;
      return this.wasPressed(["ShiftLeft", "ShiftRight", "KeyX", "KeyK"]) || touchJustPressed;
    }

    pausePressed() {
      return this.wasPressed(["Escape", "KeyP"]);
    }

    restartPressed() {
      return this.wasPressed(["KeyR"]);
    }

    mutePressed() {
      return this.wasPressed(["KeyM"]);
    }

    selectNextPressed() {
      return this.wasPressed(["Tab", "KeyQ"]);
    }

    activatePressed() {
      return this.wasPressed(["KeyE", "Enter"]);
    }

    endFrame() {
      this.justPressed.clear();
      this.justReleased.clear();
      this.prevTouchJump = this.touchState.jump;
      this.prevTouchDash = this.touchState.dash;
      this.mouseClicked = false;
      this.mouseMoved = false;
    }

    destroy() {
      window.removeEventListener("keydown", this._onKeyDown);
      window.removeEventListener("keyup", this._onKeyUp);
      window.removeEventListener("blur", this._onBlur);
      if (this.canvas) {
        this.canvas.removeEventListener("mousemove", this._onMouseMove);
        this.canvas.removeEventListener("mousedown", this._onMouseDown);
      }
    }
  }

  PR.InputManager = InputManager;
})(window.PowerRescue);
