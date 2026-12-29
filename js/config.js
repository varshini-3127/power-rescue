window.PowerRescue = window.PowerRescue || {};

(function (PR) {
  "use strict";

  PR.CONFIG = {
    VIEW_WIDTH: 1280,
    VIEW_HEIGHT: 720,
    FIXED_DT_MAX: 0.05,

    GRAVITY: 1950,
    MAX_FALL_SPEED: 980,

    PLAYER: {
      WIDTH: 32,
      HEIGHT: 46,
      MOVE_SPEED: 340,
      GROUND_ACCEL: 2900,
      GROUND_DECEL: 2800,
      AIR_ACCEL: 2100,
      AIR_DECEL: 950,
      JUMP_VELOCITY: -720,
      JUMP_CUT_MULTIPLIER: 0.5,
      COYOTE_TIME: 0.12,
      JUMP_BUFFER: 0.13,
      DASH_SPEED: 780,
      DASH_DURATION: 0.19,
      DASH_COOLDOWN: 0.72,
      MAX_HEALTH: 3,
      INVULN_TIME: 1.35,
      STOMP_BOUNCE: -560,
      PAD_BOOST_DEFAULT: -1020,
    },

    SCORING: {
      CELL: 100,
      BONUS_ORB: 250,
      SURVIVOR: 400,
      POWER_SOURCE: 300,
      CABLE_JUNCTION: 200,
      RELAY: 500,
      DRONE_STOMP: 150,
      HEALTH_BONUS: 200,
      TIME_BONUS_MAX: 600,
      SECTOR_CLEAR: 500,
    },

    STORAGE_KEYS: {
      BEST_SCORE: "power_rescue_best_score_v1",
      CLEARED_SECTORS: "power_rescue_cleared_v1",
      MUTED: "power_rescue_muted_v1",
    },

    COLORS: {
      CYAN: "#38d9ff",
      CYAN_BRIGHT: "#8beeff",
      GOLD: "#ffbe2e",
      AMBER: "#ff8c2b",
      GREEN: "#38ef7d",
      DANGER: "#ff4d6d",
      STEEL_TOP: "#35506d",
      STEEL_BODY: "#172638",
      STEEL_DARK: "#0c1522",
      WHITE: "#f0f8ff",
    },
  };
})(window.PowerRescue);
