window.PowerRescue = window.PowerRescue || {};

(function (PR) {
  "use strict";

  class SoundManager {
    constructor() {
      this.ctx = null;
      this.muted = false;
      try {
        this.muted = localStorage.getItem(PR.CONFIG.STORAGE_KEYS.MUTED) === "1";
      } catch (_) {
        this.muted = false;
      }
    }

    unlock() {
      if (!this.ctx) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) return;
        this.ctx = new AudioCtx();
      }
      if (this.ctx && this.ctx.state === "suspended") {
        this.ctx.resume().catch(() => {});
      }
    }

    toggleMute() {
      this.muted = !this.muted;
      try {
        localStorage.setItem(PR.CONFIG.STORAGE_KEYS.MUTED, this.muted ? "1" : "0");
      } catch (_) {}
      return this.muted;
    }

    playTone({ type = "sine", freq = 440, endFreq = null, duration = 0.12, volume = 0.12, delay = 0 }) {
      if (this.muted || !this.ctx) return;
      const now = this.ctx.currentTime + delay;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);
      if (endFreq !== null) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + duration);
      }
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(volume, now + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + duration + 0.02);
    }

    playJump() {
      this.playTone({ type: "triangle", freq: 210, endFreq: 490, duration: 0.12, volume: 0.12 });
    }

    playLand() {
      this.playTone({ type: "sine", freq: 115, endFreq: 55, duration: 0.06, volume: 0.08 });
    }

    playDash() {
      this.playTone({ type: "sawtooth", freq: 620, endFreq: 180, duration: 0.16, volume: 0.09 });
      this.playTone({ type: "square", freq: 940, endFreq: 340, duration: 0.12, volume: 0.05 });
    }

    playJumpPad() {
      this.playTone({ type: "triangle", freq: 220, endFreq: 860, duration: 0.22, volume: 0.14 });
      this.playTone({ type: "sine", freq: 440, endFreq: 1100, duration: 0.18, volume: 0.08, delay: 0.03 });
    }

    playPickupCell() {
      this.playTone({ type: "sine", freq: 560, endFreq: 880, duration: 0.1, volume: 0.12 });
      this.playTone({ type: "triangle", freq: 880, endFreq: 1320, duration: 0.12, volume: 0.09, delay: 0.055 });
    }

    playPickupOrb() {
      this.playTone({ type: "sine", freq: 660, duration: 0.09, volume: 0.1 });
      this.playTone({ type: "sine", freq: 990, duration: 0.09, volume: 0.1, delay: 0.06 });
      this.playTone({ type: "triangle", freq: 1320, duration: 0.16, volume: 0.11, delay: 0.12 });
    }

    playPowerStationOnline() {
      // Deep turbine hum spin-up + bright high-voltage surge chord
      this.playTone({ type: "sawtooth", freq: 72, endFreq: 216, duration: 0.48, volume: 0.09 });
      const chord = [196.0, 293.66, 392.0, 493.88, 587.33];
      chord.forEach((n, idx) => {
        this.playTone({
          type: idx === 0 ? "triangle" : "sine",
          freq: n,
          endFreq: n * 1.03,
          duration: 0.38,
          volume: 0.1,
          delay: 0.08 + idx * 0.055,
        });
      });
    }

    playCableSplice() {
      this.playTone({ type: "sawtooth", freq: 420, endFreq: 980, duration: 0.14, volume: 0.08 });
      this.playTone({ type: "triangle", freq: 660, endFreq: 1320, duration: 0.18, volume: 0.1, delay: 0.05 });
    }

    playRelayPower() {
      const notes = [261.63, 329.63, 392.0, 523.25, 659.25];
      notes.forEach((n, idx) => {
        this.playTone({
          type: idx % 2 === 0 ? "triangle" : "sine",
          freq: n,
          endFreq: n * 1.02,
          duration: 0.26,
          volume: 0.11,
          delay: idx * 0.06,
        });
      });
    }

    playRescue() {
      const notes = [440, 554.37, 659.25, 880];
      notes.forEach((n, idx) => {
        this.playTone({
          type: "sine",
          freq: n,
          duration: 0.18,
          volume: 0.12,
          delay: idx * 0.07,
        });
      });
    }

    playStomp() {
      this.playTone({ type: "square", freq: 280, endFreq: 85, duration: 0.12, volume: 0.1 });
      this.playTone({ type: "triangle", freq: 420, endFreq: 690, duration: 0.1, volume: 0.09, delay: 0.04 });
    }

    playHurt() {
      this.playTone({ type: "sawtooth", freq: 190, endFreq: 62, duration: 0.26, volume: 0.14 });
      this.playTone({ type: "square", freq: 120, endFreq: 48, duration: 0.22, volume: 0.08, delay: 0.04 });
    }

    playGateOpen() {
      this.playTone({ type: "triangle", freq: 330, endFreq: 660, duration: 0.22, volume: 0.12 });
      this.playTone({ type: "sine", freq: 495, endFreq: 990, duration: 0.28, volume: 0.11, delay: 0.08 });
    }

    playSectorClear() {
      const notes = [392, 493.88, 587.33, 783.99, 987.77];
      notes.forEach((n, idx) => {
        this.playTone({
          type: "triangle",
          freq: n,
          duration: 0.28,
          volume: 0.12,
          delay: idx * 0.08,
        });
      });
    }

    playClick() {
      this.playTone({ type: "sine", freq: 520, endFreq: 640, duration: 0.05, volume: 0.07 });
    }
  }

  PR.SoundManager = SoundManager;
})(window.PowerRescue);
