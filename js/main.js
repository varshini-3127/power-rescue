(function (PR) {
  "use strict";

  const canvas = document.getElementById("game-canvas");
  const gameHud = document.getElementById("game-hud");
  const touchControls = document.getElementById("touch-controls");

  const hud = {
    level: document.getElementById("hud-level"),
    hp: document.getElementById("hud-hp"),
    arcFill: document.getElementById("hud-arc-fill"),
    statusPod: document.getElementById("hud-status-pod"),
    statusDot: document.getElementById("hud-status-dot"),
    statusText: document.getElementById("hud-status-text"),
    statusPct: document.getElementById("hud-status-pct"),
    gridFill: document.getElementById("hud-grid-fill"),
    source: document.getElementById("hud-source"),
    cells: document.getElementById("hud-cells"),
    relays: document.getElementById("hud-relays"),
    rescue: document.getElementById("hud-rescue"),
    score: document.getElementById("hud-score"),
    timer: document.getElementById("hud-timer"),
  };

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

    onHudUpdate(data) {
      const totalWeight = 1 + data.totalRelays * 2;
      const activeWeight = (data.sourceOnline ? 1 : 0) + data.poweredRelays * 2;
      const pct = Math.round((activeWeight / totalWeight) * 100);
      hud.level.textContent = `${data.levelCode} · ${data.levelName.toUpperCase()}`;

      // HP shield pips
      const pips = hud.hp.children;
      for (let i = 0; i < pips.length; i++) {
        pips[i].classList.toggle("active", i < data.health);
      }

      // Arc Dash gauge
      const arcPct = Math.max(0, Math.min(100, Math.round(data.dashReadyRatio * 100)));
      hud.arcFill.style.width = `${arcPct}%`;
      hud.arcFill.classList.toggle("recharging", arcPct < 100);

      // Electricity restoration status
      hud.statusPct.textContent = `${pct}%`;
      hud.gridFill.style.width = `${pct}%`;
      const online = pct >= 100;
      hud.statusPod.classList.toggle("status-online", online);
      hud.statusDot.className = `status-dot ${online ? "dot-online" : pct > 0 ? "dot-partial" : "dot-offline"}`;
      if (data.exitUnlocked) {
        hud.statusText.textContent = "RESCUE OPEN";
        hud.statusText.style.color = "#38ef7d";
      } else if (online) {
        hud.statusText.textContent = "GRID ONLINE";
        hud.statusText.style.color = "#38ef7d";
      } else if (data.sourceOnline && data.poweredRelays > 0) {
        hud.statusText.textContent = "RESTORING";
        hud.statusText.style.color = "#ffbe2e";
      } else if (data.sourceOnline) {
        hud.statusText.textContent = "SOURCE LIVE";
        hud.statusText.style.color = "#38d9ff";
      } else {
        hud.statusText.textContent = "BLACKOUT";
        hud.statusText.style.color = "#ff7b93";
      }

      // Counters
      hud.source.textContent = data.sourceOnline ? "ON" : "OFF";
      hud.source.className = data.sourceOnline ? "c-green" : "c-red";
      hud.cells.textContent = String(data.cellsCarried);
      hud.relays.textContent = `${data.poweredRelays}/${data.totalRelays}`;
      hud.relays.className = data.poweredRelays === data.totalRelays ? "c-green" : "c-gold";
      hud.rescue.textContent = `${data.rescuedSurvivors}/${data.totalSurvivors}`;
      hud.rescue.className = data.rescuedSurvivors === data.totalSurvivors ? "c-green" : "c-amber";

      // Score & timer
      hud.score.textContent = String(data.score);
      hud.timer.textContent = formatTime(data.elapsed);
    },

    onStateChange(mode, payload = {}) {
      const playing = mode === "playing";
      gameHud.classList.toggle("hidden", !(playing || mode === "paused"));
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
