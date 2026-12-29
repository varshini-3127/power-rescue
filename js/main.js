(function (PR) {
  "use strict";

  const canvas = document.getElementById("game-canvas");
  const quickControls = document.getElementById("quick-controls");
  const touchControls = document.getElementById("touch-controls");

  const screens = {
    menu: document.getElementById("screen-menu"),
    sectors: document.getElementById("screen-sectors"),
    paused: document.getElementById("screen-pause"),
    complete: document.getElementById("screen-complete"),
    gameover: document.getElementById("screen-gameover"),
    victory: document.getElementById("screen-victory"),
  };

  const menuBestScore = document.getElementById("menu-best-score");
  const sectorGrid = document.getElementById("sector-grid");
  const pauseSectorLabel = document.getElementById("pause-sector-label");
  const completeTitle = document.getElementById("complete-title");
  const completeStats = document.getElementById("complete-stats");
  const gameoverReason = document.getElementById("gameover-reason");
  const gameoverStats = document.getElementById("gameover-stats");
  const victoryStats = document.getElementById("victory-stats");
  const btnMute = document.getElementById("btn-mute");

  function formatTime(sec) {
    const s = Math.max(0, Math.floor(sec));
    const m = Math.floor(s / 60);
    const r = s % 60;
    return `${m}:${r < 10 ? "0" : ""}${r}`;
  }

  function statBox(label, value, extraClass = "") {
    return `<div class="stat-box"><div class="stat-label">${label}</div><div class="stat-value ${extraClass}">${value}</div></div>`;
  }

  function showOnlyScreen(name) {
    Object.keys(screens).forEach((key) => {
      screens[key].classList.toggle("visible", key === name);
    });
  }

  const isTouchDevice =
    "ontouchstart" in window || navigator.maxTouchPoints > 0 || window.innerWidth <= 900;

  let cachedCleared = [];
  let sectorsBackTarget = "menu";

  function renderSectorCards() {
    sectorGrid.innerHTML = "";
    PR.LEVEL_TEMPLATES.forEach((lvl, idx) => {
      const cleared = cachedCleared.includes(lvl.id);
      const card = document.createElement("button");
      card.type = "button";
      card.className = `sector-card${cleared ? " cleared" : ""}`;
      card.innerHTML = `
        <div class="sector-card-top">
          <span class="sector-num">${lvl.code}${lvl.singleScreen ? " · SINGLE SCREEN" : ""}</span>
          ${cleared ? '<span class="sector-status">CLEARED</span>' : ""}
        </div>
        <div class="sector-name">${lvl.name}</div>
        <div class="sector-zone">${lvl.zoneTag || ""}</div>
        <div class="sector-meta">${lvl.relays.length} Substation${lvl.relays.length > 1 ? "s" : ""} · ${lvl.survivors.length} Survivors · ${lvl.cells.length} Cells</div>
      `;
      card.addEventListener("click", () => {
        engine.sound.unlock();
        engine.sound.playClick();
        engine.startSector(idx, false);
      });
      sectorGrid.appendChild(card);
    });
  }

  const engine = new PR.GameEngine(canvas, {
    onMenuDataChange(bestScore, clearedSectors, muted) {
      menuBestScore.textContent = String(bestScore);
      cachedCleared = clearedSectors.slice();
      btnMute.textContent = muted ? "🔇" : "🔊";
      renderSectorCards();
    },

    onStateChange(mode, payload = {}) {
      const playing = mode === "playing";
      quickControls.classList.toggle("hidden", !(playing || mode === "paused"));
      touchControls.classList.toggle("hidden", !(playing && isTouchDevice));

      if (mode === "menu") {
        showOnlyScreen("menu");
      } else if (mode === "playing") {
        showOnlyScreen(null);
      } else if (mode === "paused") {
        pauseSectorLabel.textContent = `${payload.level.code} · ${payload.level.name.toUpperCase()}`;
        showOnlyScreen("paused");
      } else if (mode === "complete") {
        completeTitle.textContent = `${payload.level.code} CLEARED`;
        completeStats.innerHTML = [
          statBox("TIME", formatTime(payload.time)),
          statBox("TIME BONUS", `+${payload.timeBonus}`, "green"),
          statBox("SHIELD BONUS", `+${payload.healthBonus}`, "green"),
          statBox("TOTAL SCORE", String(payload.score), "gold"),
        ].join("");
        showOnlyScreen("complete");
      } else if (mode === "gameover") {
        gameoverReason.textContent = payload.reason || "Overloaded by electrical hazard.";
        gameoverStats.innerHTML = [
          statBox("RESCUED", `${payload.rescued}/${payload.totalSurvivors}`),
          statBox("TIME", formatTime(payload.time)),
          statBox("SCORE", String(payload.score), "gold"),
          statBox("BEST SCORE", String(payload.bestScore), "green"),
        ].join("");
        showOnlyScreen("gameover");
      } else if (mode === "victory") {
        victoryStats.innerHTML = [
          statBox("FINAL TIME", formatTime(payload.time)),
          statBox("SHIELD BONUS", `+${payload.healthBonus}`, "green"),
          statBox("TOTAL SCORE", String(payload.score), "gold"),
          statBox("BEST SCORE", String(payload.bestScore), "green"),
        ].join("");
        showOnlyScreen("victory");
      }
    },
  });

  // Bind touch controls
  engine.input.bindTouchButtons({
    left: document.getElementById("touch-left"),
    right: document.getElementById("touch-right"),
    jump: document.getElementById("touch-jump"),
    dash: document.getElementById("touch-dash"),
  });

  // Helper to attach click sound + handler cleanly
  function bindBtn(id, fn) {
    const el = document.getElementById(id);
    if (!el) return;
    el.addEventListener("click", () => {
      engine.sound.unlock();
      engine.sound.playClick();
      fn();
    });
  }

  bindBtn("btn-play", () => engine.startSector(0, false));
  bindBtn("btn-sectors", () => {
    sectorsBackTarget = "menu";
    renderSectorCards();
    showOnlyScreen("sectors");
  });
  bindBtn("btn-sectors-back", () => showOnlyScreen(sectorsBackTarget));

  bindBtn("btn-mute", () => engine.toggleMute());
  bindBtn("btn-restart-quick", () => engine.restartSector());
  bindBtn("btn-pause", () => engine.togglePause());

  bindBtn("btn-resume", () => engine.resume());
  bindBtn("btn-pause-restart", () => engine.restartSector());
  bindBtn("btn-pause-sectors", () => {
    sectorsBackTarget = "paused";
    renderSectorCards();
    showOnlyScreen("sectors");
  });
  bindBtn("btn-pause-menu", () => engine.returnToMenu());

  bindBtn("btn-next-sector", () => engine.nextSector());
  bindBtn("btn-complete-restart", () => engine.restartSector());
  bindBtn("btn-complete-menu", () => engine.returnToMenu());

  bindBtn("btn-retry", () => engine.restartSector());
  bindBtn("btn-gameover-sectors", () => {
    sectorsBackTarget = "gameover";
    renderSectorCards();
    showOnlyScreen("sectors");
  });
  bindBtn("btn-gameover-menu", () => engine.returnToMenu());

  bindBtn("btn-play-again", () => engine.startSector(0, false));
  bindBtn("btn-victory-menu", () => engine.returnToMenu());

  engine.start();
})(window.PowerRescue);
