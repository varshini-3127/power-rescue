window.PowerRescue = window.PowerRescue || {};

(function (PR) {
  "use strict";

  // Helper builders to keep level definitions crisp and readable
  const plat = (x, y, w, h, oneWay = false) => ({ x, y, w, h, oneWay, type: "static" });
  const movePlat = (x, y, w, h, ax, ay, speed, phase = 0) => ({
    x,
    y,
    startX: x,
    startY: y,
    w,
    h,
    ax,
    ay,
    speed,
    phase,
    prevX: x,
    prevY: y,
    dx: 0,
    dy: 0,
    oneWay: false,
    type: "moving",
  });
  const pad = (x, y, boost = -1020) => ({ x, y, w: 56, h: 16, boost, bounceAnim: 0 });
  const cell = (x, y) => ({ x, y, w: 26, h: 32, collected: false, bobPhase: (x * 0.03) % (Math.PI * 2) });
  const orb = (x, y) => ({ x, y, r: 12, collected: false, bobPhase: (x * 0.05) % (Math.PI * 2) });
  const survivor = (x, y, name = "TECH") => ({
    x,
    y,
    w: 28,
    h: 44,
    name,
    rescued: false,
    wavePhase: (x * 0.02) % (Math.PI * 2),
  });
  const relay = (id, x, y, requiredCells, label = "RELAY") => ({
    id,
    x,
    y,
    w: 58,
    h: 72,
    requiredCells,
    deposited: 0,
    powered: false,
    label,
    pulse: 0,
  });
  const drone = (x, y, minX, maxX, speed = 110) => ({
    x,
    y,
    w: 44,
    h: 28,
    minX,
    maxX,
    speed,
    dir: 1,
    baseY: y,
    stunTimer: 0,
    phase: (x * 0.02) % (Math.PI * 2),
  });
  const arcStrip = (x, y, w, period = 3.2, activeDur = 1.4, phase = 0) => ({
    x,
    y,
    w,
    h: 16,
    period,
    activeDur,
    phase,
    state: "idle", // idle | warn | active
  });
  const laserGate = (x, y, h, period = 3.4, activeDur = 1.35, phase = 0) => ({
    x,
    y,
    w: 18,
    h,
    period,
    activeDur,
    phase,
    state: "idle",
  });

  PR.LEVEL_TEMPLATES = [
    // =========================================================================
    // SECTOR 1: SUBSTATION ALPHA (Gentle introduction, crisp flow)
    // =========================================================================
    {
      id: 1,
      code: "SECTOR 01",
      name: "Substation Alpha",
      subtitle: "Collect 3 cells, power the relay, rescue 2 technicians.",
      width: 2400,
      height: 720,
      parTime: 55,
      theme: {
        skyTop: "#06101f",
        skyMid: "#0d223d",
        skyBottom: "#142f4f",
        accent: "#38d9ff",
        secondary: "#ffbe2e",
        fog: "rgba(56, 217, 255, 0.06)",
        ambientDarkness: 0.34,
      },
      spawn: { x: 96, y: 540 },
      exit: { x: 2225, y: 492, w: 72, h: 108 },
      platforms: [
        // Main ground split by a small energized trench
        plat(0, 600, 920, 140),
        plat(1060, 600, 660, 140),
        plat(1850, 600, 550, 140),

        // Early teaching ledges
        plat(310, 495, 190, 24, true),
        plat(560, 400, 220, 24, true),

        // Elevated bridge above trench
        plat(905, 455, 180, 24, true),

        // Mid high deck reached by Jump Pad at x=1220
        plat(1320, 355, 320, 28, false),
        plat(1160, 255, 140, 22, true),

        // Safe step towards exit
        plat(1720, 490, 140, 24, true),
      ],
      jumpPads: [pad(1220, 584, -990)],
      cells: [
        cell(655, 344),
        cell(980, 400),
        cell(1470, 298),
      ],
      orbs: [
        orb(405, 445),
        orb(1230, 200),
      ],
      survivors: [
        survivor(610, 356, "MIRA"),
        survivor(1940, 556, "DEV"),
      ],
      relays: [
        relay("r1", 1560, 283, 3, "SUB-A"),
      ],
      hazards: [
        arcStrip(740, 584, 130, 3.4, 1.35, 0.2),
        laserGate(1790, 385, 105, 3.2, 1.2, 0.8),
      ],
      drones: [
        drone(1400, 540, 1310, 1650, 105),
      ],
      conduits: [
        { relayId: "r1", points: [[1589, 355], [1589, 435], [2020, 435], [2020, 548], [2261, 548]] },
      ],
    },

    // =========================================================================
    // SECTOR 2: RELAY BRIDGE (Moving spans, dual relays, 3 survivors)
    // =========================================================================
    {
      id: 2,
      code: "SECTOR 02",
      name: "Relay Bridge",
      subtitle: "Cross the moving spans and bring both bridge relays online.",
      width: 2760,
      height: 760,
      parTime: 75,
      theme: {
        skyTop: "#080f24",
        skyMid: "#112447",
        skyBottom: "#1d3056",
        accent: "#38f5ff",
        secondary: "#ff9a36",
        fog: "rgba(96, 175, 255, 0.06)",
        ambientDarkness: 0.4,
      },
      spawn: { x: 92, y: 570 },
      exit: { x: 2580, y: 412, w: 72, h: 108 },
      platforms: [
        plat(0, 640, 560, 140),
        plat(290, 530, 190, 22, true),

        // Moving gap 1
        movePlat(640, 560, 140, 24, 135, 0, 1.35, 0),

        // Central pier 1
        plat(960, 540, 420, 240),
        plat(1040, 415, 230, 24, true),

        // Vertical lift
        movePlat(1450, 450, 130, 24, 0, 115, 1.45, 0.5),

        // High span
        plat(1650, 360, 370, 26, false),
        plat(1730, 248, 190, 22, true),

        // Lower recovery deck
        plat(1670, 610, 410, 160),

        // Moving gap 2 to exit
        movePlat(2140, 500, 145, 24, 140, 0, 1.55, 1.1),

        // Exit tower
        plat(2450, 520, 320, 260),
      ],
      jumpPads: [
        pad(1960, 594, -1040),
      ],
      cells: [
        cell(375, 474),
        cell(1140, 358),
        cell(1810, 192),
        cell(1840, 554),
      ],
      orbs: [
        orb(710, 470),
        orb(1515, 285),
        orb(2240, 415),
      ],
      survivors: [
        survivor(1210, 371, "KAI"),
        survivor(1740, 566, "SANA"),
        survivor(2505, 476, "OMAR"),
      ],
      relays: [
        relay("r1", 1295, 468, 2, "BR-W"),
        relay("r2", 1915, 288, 2, "BR-E"),
      ],
      hazards: [
        arcStrip(1010, 524, 130, 3.1, 1.25, 0),
        laserGate(1760, 270, 90, 3.0, 1.2, 0.7),
        arcStrip(1780, 594, 135, 3.3, 1.3, 1.4),
      ],
      drones: [
        drone(1070, 480, 975, 1315, 120),
        drone(1820, 305, 1665, 1980, 130),
      ],
      conduits: [
        { relayId: "r1", points: [[1324, 540], [1324, 650], [2390, 650], [2390, 475], [2616, 475]] },
        { relayId: "r2", points: [[1944, 360], [1944, 420], [2480, 420], [2480, 465], [2616, 465]] },
      ],
    },

    // =========================================================================
    // SECTOR 3: FOUNDRY CORE (Vertical climb, booster pads, tight timing)
    // =========================================================================
    {
      id: 3,
      code: "SECTOR 03",
      name: "Foundry Core",
      subtitle: "Scale the core towers and dodge high-voltage surge gates.",
      width: 2920,
      height: 820,
      parTime: 90,
      theme: {
        skyTop: "#130916",
        skyMid: "#24122b",
        skyBottom: "#381c2e",
        accent: "#ffae36",
        secondary: "#38d9ff",
        fog: "rgba(255, 140, 43, 0.06)",
        ambientDarkness: 0.44,
      },
      spawn: { x: 96, y: 630 },
      exit: { x: 2740, y: 272, w: 72, h: 108 },
      platforms: [
        plat(0, 700, 620, 140),
        plat(340, 585, 180, 22, true),
        plat(140, 465, 220, 24, true),

        // Upper west gallery
        plat(440, 360, 400, 26, false),

        // Lower mid floor
        plat(720, 690, 720, 150),
        plat(950, 560, 210, 24, true),
        movePlat(1250, 495, 130, 24, 0, 115, 1.55, 0.2),

        // Foundry core center
        plat(1470, 380, 480, 28, false),
        plat(1570, 262, 260, 22, true),

        // East shaft lower
        plat(1580, 680, 560, 150),
        plat(2210, 580, 220, 26, false),
        movePlat(2320, 445, 145, 24, 125, 0, 1.65, 0.8),

        // Exit gantry
        plat(2590, 380, 330, 460),
      ],
      jumpPads: [
        pad(760, 674, -1060),
        pad(2050, 664, -1040),
      ],
      cells: [
        cell(235, 410),
        cell(725, 304),
        cell(1045, 504),
        cell(1690, 206),
        cell(1850, 624),
        cell(2310, 524),
      ],
      orbs: [
        orb(560, 302),
        orb(1315, 330),
        orb(2390, 360),
      ],
      survivors: [
        survivor(495, 316, "ELENA"),
        survivor(1635, 636, "RAVI"),
        survivor(2650, 336, "JUNE"),
      ],
      relays: [
        relay("r1", 590, 288, 3, "CORE-1"),
        relay("r2", 1860, 308, 3, "CORE-2"),
      ],
      hazards: [
        arcStrip(900, 674, 140, 3.0, 1.25, 0),
        laserGate(1640, 284, 96, 2.8, 1.15, 0.4),
        laserGate(1775, 284, 96, 2.8, 1.15, 1.8),
        arcStrip(1720, 664, 150, 3.2, 1.25, 0.9),
      ],
      drones: [
        drone(640, 305, 460, 800, 125),
        drone(1120, 625, 1020, 1390, 140),
        drone(1700, 325, 1490, 1900, 135),
      ],
      conduits: [
        { relayId: "r1", points: [[619, 360], [619, 430], [2530, 430], [2530, 332], [2776, 332]] },
        { relayId: "r2", points: [[1889, 380], [1889, 452], [2560, 452], [2560, 320], [2776, 320]] },
      ],
    },

    // =========================================================================
    // SECTOR 4: CENTRAL SPIRE (Grand finale: 3 relays, 4 survivors)
    // =========================================================================
    {
      id: 4,
      code: "SECTOR 04",
      name: "Central Spire",
      subtitle: "Restore all three spire relays and evacuate the final crew.",
      width: 3200,
      height: 860,
      parTime: 110,
      theme: {
        skyTop: "#050d1e",
        skyMid: "#0c2544",
        skyBottom: "#173c5c",
        accent: "#38ef7d",
        secondary: "#ffbe2e",
        fog: "rgba(56, 239, 125, 0.055)",
        ambientDarkness: 0.46,
      },
      spawn: { x: 96, y: 670 },
      exit: { x: 3000, y: 312, w: 74, h: 108 },
      platforms: [
        plat(0, 740, 560, 140),
        plat(280, 625, 175, 22, true),

        // West tower
        movePlat(620, 645, 135, 24, 120, 0, 1.5, 0),
        plat(900, 570, 360, 300),
        plat(980, 445, 200, 22, true),

        // Lower central transit
        plat(1360, 710, 520, 160),
        plat(1440, 560, 165, 22, true),
        plat(1690, 460, 200, 24, true),

        // Sky bridge above center
        plat(1290, 310, 390, 26, false),

        // East turbine lift
        movePlat(1970, 585, 135, 24, 0, 130, 1.6, 0.4),

        // East deck
        plat(2180, 450, 430, 28, false),
        plat(2290, 325, 210, 22, true),
        plat(2200, 700, 450, 170),

        // Final extraction ledge
        movePlat(2710, 455, 125, 24, 70, 0, 1.7, 1.0),
        plat(2900, 420, 300, 450),
      ],
      jumpPads: [
        pad(1800, 694, -1080),
        pad(2550, 684, -1070),
      ],
      cells: [
        cell(355, 570),
        cell(1070, 388),
        cell(1420, 254),
        cell(1510, 504),
        cell(2385, 268),
        cell(2355, 644),
      ],
      orbs: [
        orb(690, 540),
        orb(1570, 254),
        orb(2038, 390),
        orb(2770, 355),
      ],
      survivors: [
        survivor(1180, 526, "ZARA"),
        survivor(1355, 266, "NOAH"),
        survivor(2275, 656, "PRIYA"),
        survivor(2935, 376, "ALEX"),
      ],
      relays: [
        relay("r1", 960, 498, 2, "SP-W"),
        relay("r2", 1590, 238, 2, "SP-C"),
        relay("r3", 2520, 378, 2, "SP-E"),
      ],
      hazards: [
        arcStrip(1030, 554, 130, 3.0, 1.25, 0.3),
        arcStrip(1480, 694, 145, 3.1, 1.3, 1.2),
        laserGate(1485, 215, 95, 2.75, 1.1, 0.2),
        laserGate(2350, 350, 100, 2.8, 1.15, 1.1),
        arcStrip(2370, 684, 135, 3.0, 1.25, 0.5),
      ],
      drones: [
        drone(1080, 510, 920, 1220, 125),
        drone(1580, 640, 1380, 1740, 145),
        drone(2380, 395, 2200, 2560, 140),
      ],
      conduits: [
        { relayId: "r1", points: [[989, 570], [989, 632], [2850, 632], [2850, 386], [3037, 386]] },
        { relayId: "r2", points: [[1619, 310], [1619, 360], [2870, 360], [2870, 372], [3037, 372]] },
        { relayId: "r3", points: [[2549, 450], [2549, 510], [2885, 510], [2885, 358], [3037, 358]] },
      ],
    },
  ];
})(window.PowerRescue);
