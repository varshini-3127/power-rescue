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
  const powerSource = (x, y, label = "MAIN GEN", voltage = "138 kV") => ({
    x,
    y,
    w: 84,
    h: 88,
    online: false,
    label,
    voltage,
  });
  const junction = (id, x, y, relayId, label = "SPLICE") => ({
    id,
    x,
    y,
    w: 44,
    h: 44,
    relayId,
    connected: false,
    label,
  });
  const blocker = (x, y, w, h, label = "FAULT WALL") => ({
    x,
    y,
    w,
    h,
    label,
  });
  const movingArc = (x, y, minX, maxX, speed = 130) => ({
    x,
    y,
    w: 54,
    h: 18,
    minX,
    maxX,
    speed,
    dir: 1,
  });
  const tempBlocker = (x, y, w, h, period = 4.0, openDur = 1.8, phase = 0, label = "SURGE LOCK") => ({
    x,
    y,
    w,
    h,
    period,
    openDur,
    phase,
    label,
    state: "locked", // open | warn | locked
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

  const landmark = (kind, x, y, w, h, relayId = null, label = "") => ({
    kind,
    x,
    y,
    w,
    h,
    relayId,
    label,
  });
  const streetlamp = (x, groundY, relayId = null) => ({
    kind: "streetlamp",
    x,
    y: groundY - 82,
    w: 24,
    h: 82,
    relayId,
    label: "",
  });

  PR.LEVEL_TEMPLATES = [
    // =========================================================================
    // SECTOR 01: GRID LINK (1 Power Station · 2 Connection Steps · Obstacles · 1 Facility)
    // =========================================================================
    {
      id: 1,
      code: "SECTOR 01",
      name: "Grid Link",
      singleScreen: true,
      winOnPower: true,
      zoneTag: "1 Power Station · 2 Connection Steps · Static Obstacles · 1 Hospital",
      subtitle: "1. Start Power Station → 2. Splice Cable (Step 1) & Power Relay (Step 2) → 3. Energize Hospital!",
      width: 1280,
      height: 720,
      parTime: 40,
      theme: {
        skyTop: "#050d1c",
        skyMid: "#0c2038",
        skyBottom: "#17314e",
        accent: "#38d9ff",
        secondary: "#ffbe2e",
        fog: "rgba(56, 217, 255, 0.06)",
        ambientDarkness: 0.3,
      },
      spawn: { x: 48, y: 586 },
      powerSource: powerSource(130, 544, "MAIN PLANT", "138 kV"),
      exit: { x: 1184, y: 524, w: 68, h: 108 },
      landmarks: [
        landmark("power_station", 18, 438, 214, 194, null, "POWER STATION"),
        landmark("hospital", 940, 400, 225, 232, "r1", "CITY HOSPITAL"),
        streetlamp(310, 632, "r1"),
        streetlamp(770, 632, "r1"),
      ],
      platforms: [
        // Main ground deck
        plat(0, 632, 1280, 88),
        // Elevated route over static obstacles
        plat(290, 510, 220, 22, true),
        plat(550, 410, 240, 22, true),
        plat(820, 510, 160, 22, true),
      ],
      jumpPads: [],
      cells: [
        cell(385, 456),
        cell(655, 356),
      ],
      orbs: [
        orb(895, 456),
      ],
      survivors: [
        survivor(1090, 588, "DR. MAYA"),
      ],
      relays: [
        relay("r1", 720, 560, 2, "STEP-2"),
      ],
      junctions: [
        junction("j1", 645, 344, "r1", "STEP-1"),
      ],
      hazards: [],
      blockers: [
        blocker(455, 536, 36, 96, "FAULT WALL"),
        blocker(870, 536, 36, 96, "BLOCKED"),
      ],
      drones: [],
      conduits: [
        // Trunk from Main Power Station → Substation Relay (Step 2)
        { type: "trunk", relayId: "r1", points: [[214, 575], [260, 575], [260, 650], [749, 650], [749, 632]] },
        // Connection path from Relay → Cable Junction (Step 1) → City Hospital
        { relayId: "r1", junctionId: "j1", points: [[749, 560], [749, 366], [667, 366], [667, 450], [1052, 450], [1052, 520]] },
      ],
    },

    // =========================================================================
    // SECTOR 02: DUAL GRID (1 Power Station · 2 Simultaneous Critical Targets · 5 Connection Points · Increased Difficulty)
    // =========================================================================
    {
      id: 2,
      code: "SECTOR 02",
      name: "Dual Grid",
      singleScreen: true,
      winOnPower: true,
      zoneTag: "1 Power Station · 2 Critical Targets · 5 Connection Points · High Difficulty",
      subtitle: "Start Main Plant, link all 3 cable junctions & power both substations to restore Hospital & Comms!",
      width: 1280,
      height: 720,
      parTime: 65,
      theme: {
        skyTop: "#060e20",
        skyMid: "#102444",
        skyBottom: "#1b3358",
        accent: "#38f5ff",
        secondary: "#ff9a36",
        fog: "rgba(96, 175, 255, 0.06)",
        ambientDarkness: 0.36,
      },
      spawn: { x: 46, y: 586 },
      powerSource: powerSource(124, 544, "MAIN PLANT", "230 kV"),
      exit: { x: 1188, y: 524, w: 68, h: 108 },
      landmarks: [
        landmark("power_station", 16, 438, 214, 194, null, "POWER STATION"),
        landmark("hospital", 480, 150, 225, 220, "r1", "CITY HOSPITAL"),
        landmark("comms_tower", 945, 140, 220, 230, "r2", "COMMS TOWER"),
        streetlamp(310, 632, "r1"),
        streetlamp(770, 632, "r2"),
      ],
      platforms: [
        plat(0, 632, 1280, 88),
        plat(250, 505, 190, 22, true),
        plat(470, 370, 250, 24, false),
        movePlat(740, 460, 130, 22, 45, 0, 1.5, 0),
        plat(920, 370, 270, 24, false),
        plat(550, 260, 200, 20, true),
      ],
      jumpPads: [
        pad(860, 616, -1010),
      ],
      cells: [
        cell(330, 450),
        cell(630, 206),
        cell(790, 405),
        cell(1090, 315),
      ],
      orbs: [
        orb(590, 315),
        orb(1150, 540),
      ],
      survivors: [
        survivor(510, 326, "DR. RAO"),
        survivor(1120, 588, "ZARA"),
      ],
      relays: [
        relay("r1", 560, 560, 2, "SUB-MED"),
        relay("r2", 1010, 298, 2, "SUB-COM"),
      ],
      junctions: [
        junction("j1", 320, 444, "r1", "MED LINK"),
        junction("j2", 780, 560, "r1", "TRUNK-B"),
        junction("j3", 940, 308, "r2", "COM LINK"),
      ],
      hazards: [
        arcStrip(260, 616, 110, 3.0, 1.25, 0.2),
        arcStrip(930, 616, 110, 3.1, 1.25, 1.1),
        laserGate(650, 280, 90, 2.8, 1.15, 0.4),
        laserGate(1000, 270, 100, 2.9, 1.15, 1.4),
      ],
      blockers: [
        blocker(430, 536, 36, 96, "FAULT WALL"),
        blocker(810, 536, 36, 96, "BLOCKED"),
      ],
      movingArcs: [
        movingArc(520, 352, 475, 665, 115),
      ],
      tempBlockers: [
        tempBlocker(725, 375, 24, 90, 4.2, 1.9, 0.3, "SURGE LOCK"),
      ],
      drones: [
        drone(620, 572, 500, 760, 115),
        drone(960, 314, 930, 1140, 110),
      ],
      conduits: [
        { type: "trunk", relayId: "r1", points: [[208, 575], [250, 575], [250, 650], [589, 650], [589, 632]] },
        { relayId: "r1", junctionId: "j1", points: [[560, 594], [342, 594], [342, 466], [480, 466], [480, 370]] },
        { relayId: "r1", junctionId: "j2", points: [[618, 594], [802, 594], [802, 480], [1039, 480], [1039, 370]] },
        { relayId: "r2", junctionId: "j3", points: [[1039, 370], [962, 370], [962, 330], [1055, 330], [1055, 240]] },
      ],
    },

    // =========================================================================
    // SECTOR 03: CITY GRID (Single-screen 1280x720 full layout — no scrolling!)
    // =========================================================================
    {
      id: 3,
      code: "SECTOR 03",
      name: "City Grid",
      singleScreen: true,
      zoneTag: "Single-Screen · Power Station · Conduits · Facilities · Obstacles",
      subtitle: "1. Start Main Power Station → 2. Collect 4 cells & power substations → 3. Rescue all 3!",
      width: 1280,
      height: 720,
      parTime: 48,
      theme: {
        skyTop: "#050d1c",
        skyMid: "#0c2038",
        skyBottom: "#17314e",
        accent: "#38d9ff",
        secondary: "#ffbe2e",
        fog: "rgba(56, 217, 255, 0.06)",
        ambientDarkness: 0.3,
      },
      spawn: { x: 46, y: 586 },
      powerSource: powerSource(124, 544, "MAIN PLANT", "138 kV"),
      exit: { x: 1192, y: 524, w: 68, h: 108 },
      landmarks: [
        landmark("power_station", 16, 438, 214, 194, null, "POWER STATION"),
        landmark("substation", 498, 488, 190, 144, "r1", "SUBSTATION"),
        landmark("water_plant", 44, 236, 216, 184, "r1", "WATER PLANT"),
        landmark("comms_tower", 476, 158, 218, 232, "r1", "COMMS TOWER"),
        landmark("hospital", 942, 155, 240, 215, "r2", "HOSPITAL"),
        landmark("fire_station", 914, 458, 214, 174, "r2", "EMERGENCY CTR"),
        streetlamp(236, 632, "r1"),
        streetlamp(772, 632, "r1"),
        streetlamp(1168, 632, "r2"),
      ],
      platforms: [
        // Bottom street deck split by 2 energized cable trenches
        plat(0, 632, 400, 88),
        plat(485, 632, 330, 88),
        plat(900, 632, 380, 88),

        // Step-up catwalk from Power Station toward Water Plant
        plat(220, 526, 210, 22, true),

        // Tier 3 facility decks
        plat(40, 420, 230, 22, true),     // Water Plant deck
        plat(460, 390, 250, 24, false),   // Comms Hub deck
        plat(925, 370, 315, 24, false),   // Hospital & East Substation deck

        // Moving maintenance bridge linking Center ↔ East
        movePlat(730, 468, 120, 22, 48, 0, 1.35, 0),

        // Top high-voltage bonus catwalk
        plat(520, 288, 230, 20, true),
      ],
      jumpPads: [
        pad(512, 616, -990),   // Launches up to Comms Hub deck
        pad(1072, 616, -1030), // Launches up to Hospital deck
      ],
      cells: [
        cell(312, 472),  // Above west-mid catwalk
        cell(142, 366),  // Water Plant deck
        cell(506, 336),  // Comms Hub deck
        cell(622, 234),  // Top catwalk
      ],
      orbs: [
        orb(858, 524),   // Above east trench
        orb(1188, 314),  // Beside Hospital relay
      ],
      survivors: [
        survivor(72, 376, "MIRA"),    // Water Plant
        survivor(662, 346, "KAI"),    // Comms Hub
        survivor(1140, 588, "DEV"),   // Emergency Centre plaza
      ],
      relays: [
        relay("r1", 602, 560, 2, "SUB-1"),
        relay("r2", 1084, 298, 2, "MED-2"),
      ],
      junctions: [
        junction("j1", 320, 482, "r1", "WATER LINK"),
        junction("j2", 772, 424, "r1", "EAST LINK"),
      ],
      hazards: [
        arcStrip(268, 616, 102, 3.2, 1.2, 0.2),
        arcStrip(938, 616, 102, 3.4, 1.25, 1.1),
        laserGate(578, 308, 82, 3.0, 1.15, 0.5),
        laserGate(1008, 278, 92, 3.1, 1.15, 1.6),
      ],
      blockers: [
        blocker(412, 544, 34, 88, "FAULT WALL"),
        blocker(836, 544, 34, 88, "BLOCKED"),
      ],
      drones: [
        drone(685, 572, 570, 800, 96),
        drone(948, 314, 932, 1072, 88),
      ],
      conduits: [
        // Main Power Station trunk feeder → Central Substation r1 (lights up when Main Plant starts!)
        { type: "trunk", relayId: "r1", points: [[208, 575], [252, 575], [252, 650], [631, 650], [631, 632]] },
        // Central Substation r1 → Water Plant (via Cable Junction j1)
        { relayId: "r1", junctionId: "j1", points: [[602, 594], [435, 594], [435, 504], [342, 504], [342, 434], [154, 434]] },
        // Central Substation r1 → Comms Hub
        { relayId: "r1", points: [[631, 560], [631, 414], [585, 414], [585, 390]] },
        // Central Substation r1 → East Hospital Substation r2 (via Cable Junction j2)
        { relayId: "r1", junctionId: "j2", points: [[660, 594], [794, 594], [794, 446], [858, 446], [858, 384], [1113, 384], [1113, 370]] },
        // East Substation r2 → Hospital + Emergency Centre + Exit Gate
        { relayId: "r2", points: [[1113, 370], [1113, 470], [1022, 470], [1022, 520]] },
        { relayId: "r2", points: [[1113, 470], [1226, 470], [1226, 524]] },
      ],
    },

    // =========================================================================
    // SECTOR 2: SUBSTATION ALPHA (Power Station → Substation → City Hospital)
    // =========================================================================
    {
      id: 2,
      code: "SECTOR 02",
      name: "Substation Alpha",
      zoneTag: "Power Station · Substation · City Hospital",
      subtitle: "Restore Substation Alpha to bring City General Hospital back online.",
      width: 2400,
      height: 720,
      parTime: 55,
      theme: {
        skyTop: "#050d1c",
        skyMid: "#0c2038",
        skyBottom: "#17304c",
        accent: "#38d9ff",
        secondary: "#ffb703",
        fog: "rgba(56, 217, 255, 0.06)",
        ambientDarkness: 0.36,
      },
      spawn: { x: 56, y: 554 },
      powerSource: powerSource(152, 512, "STATION-1", "138 kV"),
      exit: { x: 2225, y: 492, w: 72, h: 108 },
      landmarks: [
        landmark("power_station", 22, 345, 290, 255, null, "STATION-1"),
        landmark("substation", 1345, 195, 280, 160, "r1", "SUBSTATION A"),
        landmark("hospital", 1875, 340, 295, 260, "r1", "CITY HOSPITAL"),
        streetlamp(390, 600, "r1"),
        streetlamp(650, 600, "r1"),
        streetlamp(1135, 600, "r1"),
        streetlamp(1650, 600, "r1"),
        streetlamp(2180, 600, "r1"),
      ],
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
        { type: "trunk", relayId: "r1", points: [[236, 545], [236, 622], [1589, 622], [1589, 355]] },
        { relayId: "r1", points: [[1589, 355], [1589, 435], [2020, 435], [2020, 548], [2261, 548]] },
      ],
    },

    // =========================================================================
    // SECTOR 3: RELAY BRIDGE (Water Treatment Plant · Dual Substations · Comms)
    // =========================================================================
    {
      id: 3,
      code: "SECTOR 03",
      name: "Relay Bridge",
      zoneTag: "Water Plant · Dual Substations · Comms Hub",
      subtitle: "Reconnect both bridge substations to restore Water & Comms facilities.",
      width: 2760,
      height: 760,
      parTime: 75,
      theme: {
        skyTop: "#060e20",
        skyMid: "#0f2242",
        skyBottom: "#1b3358",
        accent: "#38f5ff",
        secondary: "#ff9a36",
        fog: "rgba(96, 175, 255, 0.06)",
        ambientDarkness: 0.42,
      },
      spawn: { x: 56, y: 594 },
      powerSource: powerSource(146, 552, "MAIN GEN", "230 kV"),
      exit: { x: 2580, y: 412, w: 72, h: 108 },
      landmarks: [
        landmark("substation", 30, 470, 260, 170, "r1", "WEST YARD"),
        landmark("water_plant", 985, 315, 295, 225, "r1", "WATER PLANT"),
        landmark("substation", 1685, 200, 290, 160, "r2", "EAST SUB-B"),
        landmark("comms_tower", 2465, 220, 240, 300, "r2", "COMMS HUB"),
        streetlamp(340, 640, "r1"),
        streetlamp(1340, 540, "r1"),
        streetlamp(1705, 610, "r2"),
        streetlamp(2540, 520, "r2"),
      ],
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
        relay("r1", 1295, 468, 2, "WATER"),
        relay("r2", 1915, 288, 2, "COMMS"),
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
        { type: "trunk", relayId: "r1", points: [[230, 585], [230, 668], [1324, 668], [1324, 540]] },
        { relayId: "r1", points: [[1324, 540], [1324, 650], [2390, 650], [2390, 475], [2616, 475]] },
        { relayId: "r2", points: [[1944, 360], [1944, 420], [2480, 420], [2480, 465], [2616, 465]] },
      ],
    },

    // =========================================================================
    // SECTOR 4: FOUNDRY CORE (Power Plant · Fire Command · Metro Hub)
    // =========================================================================
    {
      id: 4,
      code: "SECTOR 04",
      name: "Foundry Core",
      zoneTag: "Generation Plant · Fire Command · Metro Hub",
      subtitle: "Restart the power station cores to energize Fire & Transit centers.",
      width: 2920,
      height: 820,
      parTime: 90,
      theme: {
        skyTop: "#110a16",
        skyMid: "#22142a",
        skyBottom: "#351e2c",
        accent: "#ffae36",
        secondary: "#38d9ff",
        fog: "rgba(255, 140, 43, 0.06)",
        ambientDarkness: 0.45,
      },
      spawn: { x: 56, y: 654 },
      powerSource: powerSource(148, 612, "CORE GEN", "230 kV"),
      exit: { x: 2740, y: 272, w: 72, h: 108 },
      landmarks: [
        landmark("power_station", 30, 430, 310, 270, "r1", "TURBINE HALL"),
        landmark("fire_station", 455, 165, 290, 195, "r1", "FIRE COMMAND"),
        landmark("substation", 1605, 495, 310, 185, "r2", "CORE YARD"),
        landmark("power_station", 1495, 120, 330, 260, "r2", "CORE PLANT"),
        landmark("metro_hub", 2605, 180, 285, 200, "r2", "METRO HUB"),
        streetlamp(375, 700, "r1"),
        streetlamp(825, 690, "r1"),
        streetlamp(1960, 680, "r2"),
        streetlamp(2620, 380, "r2"),
      ],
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
        relay("r1", 590, 288, 3, "FIRE-1"),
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
        { type: "trunk", relayId: "r1", points: [[232, 645], [232, 725], [619, 725], [619, 360]] },
        { relayId: "r1", points: [[619, 360], [619, 430], [2530, 430], [2530, 332], [2776, 332]] },
        { relayId: "r2", points: [[1889, 380], [1889, 452], [2560, 452], [2560, 320], [2776, 320]] },
      ],
    },

    // =========================================================================
    // SECTOR 5: CENTRAL SPIRE (City Command · Hospital · Water · Comms)
    // =========================================================================
    {
      id: 5,
      code: "SECTOR 05",
      name: "Central Spire",
      zoneTag: "Power Grid · Hospital · Comms · Rescue Hub",
      subtitle: "Bring all three city substations online to restore critical services!",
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
      spawn: { x: 56, y: 694 },
      powerSource: powerSource(146, 652, "CENTRAL GEN", "500 kV"),
      exit: { x: 3000, y: 312, w: 74, h: 108 },
      landmarks: [
        landmark("power_station", 30, 460, 290, 280, "r1", "CENTRAL PLANT"),
        landmark("substation", 915, 390, 295, 180, "r1", "SUB-WEST"),
        landmark("comms_tower", 1315, 30, 280, 280, "r2", "CITY COMMS"),
        landmark("water_plant", 2225, 480, 290, 220, "r3", "PUMP STATION"),
        landmark("hospital", 2205, 195, 305, 255, "r3", "TRAUMA CTR"),
        landmark("fire_station", 2915, 210, 255, 210, "r3", "RESCUE HQ"),
        streetlamp(365, 740, "r1"),
        streetlamp(1395, 710, "r2"),
        streetlamp(1730, 710, "r2"),
        streetlamp(2620, 700, "r3"),
        streetlamp(2945, 420, "r3"),
      ],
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
        relay("r1", 960, 498, 2, "SUB-W"),
        relay("r2", 1590, 238, 2, "COMMS"),
        relay("r3", 2520, 378, 2, "MED-E"),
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
        { type: "trunk", relayId: "r1", points: [[230, 685], [230, 760], [989, 760], [989, 570]] },
        { relayId: "r1", points: [[989, 570], [989, 632], [2850, 632], [2850, 386], [3037, 386]] },
        { relayId: "r2", points: [[1619, 310], [1619, 360], [2870, 360], [2870, 372], [3037, 372]] },
        { relayId: "r3", points: [[2549, 450], [2549, 510], [2885, 510], [2885, 358], [3037, 358]] },
      ],
    },
  ];
})(window.PowerRescue);
