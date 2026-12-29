/**
 * Central configuration and constants for G0589 Shrinking Arena.
 */
export const CONFIG = {
  CANVAS_WIDTH: 960,
  CANVAS_HEIGHT: 640,
  BEST_SCORE_KEY: 'g0589_shrinking_arena_best',

  LOOP: {
    TARGET_FPS: 60,
    FIXED_DT: 1 / 60,
    MAX_FRAME_TIME: 0.1,
    MAX_DPR: 2,
  },

  GAME_STATES: {
    MENU: 'MENU',
    PLAYING: 'PLAYING',
    PAUSED: 'PAUSED',
    GAME_OVER: 'GAME_OVER',
  },

  ARENA: {
    INITIAL_RADIUS: 285,
    MIN_RADIUS: 58,
    MIN_RADIUS_FLOOR: 32,
    MIN_RADIUS_STEP: 5,
    TUTORIAL_SHRINK_RATE: 3.5, // gentle Level 1 shrink speed
    BASE_SHRINK_RATE: 7.5, // pixels per second
    MAX_SHRINK_RATE: 32,
    SHRINK_ACCEL: 0.25, // pixels/s^2 over time
    TIER_SHRINK_BOOST: 2.4,
    ORB_EXPANSION_BONUS: 12,
  },

  DIFFICULTY: {
    TIER_DURATION: 15, // seconds per difficulty tier
    MAX_TIER: 8,
  },

  PLAYER: {
    RADIUS: 13,
    SPEED: 255,
    ACCELERATION: 18,
    FRICTION: 14,
    TURN_SPEED: 16,
    SPRITE_SIZE: 44,
    DASH_SPEED: 620,
    DASH_DURATION: 0.14,
    DASH_COOLDOWN: 1.1,
    TRAIL_LENGTH: 10,
    MAX_HEALTH: 100,
    OUTSIDE_DAMAGE_PER_SEC: 38,
    BOUNDARY_PUSHBACK: 55,
    HAZARD_DAMAGE: 35,
    HAZARD_INVULN: 0.5,
    ORB_HEAL: 15,
  },

  ENTITIES: {
    ORB_RADIUS: 9,
    ORB_SCORE: 100,
    ORB_SPAWN_INTERVAL: 2.2,
    MAX_ORBS: 4,
    HAZARD_RADIUS: 11,
    HAZARD_MIN_SPEED: 130,
    HAZARD_MAX_SPEED: 220,
    HAZARD_SPAWN_INTERVAL: 2.6,
    MAX_HAZARDS: 9,
    PULSE_ZONE_RADIUS: 42,
    PULSE_CHARGE_TIME: 1.25,
    PULSE_ACTIVE_TIME: 0.25,
    PULSE_SPAWN_INTERVAL: 4.5,
  },

  COLORS: {
    BACKGROUND: '#060911',
    ARENA_FLOOR: '#0a1120',
    CENTRAL_ZONE: 'rgba(34, 211, 238, 0.06)',
    GRID: 'rgba(56, 189, 248, 0.08)',
    FLOOR_RING: 'rgba(56, 189, 248, 0.14)',
    DANGER_FILL: 'rgba(251, 113, 133, 0.14)',
    ARENA_RING: '#22d3ee',
    ARENA_RING_WARN: '#fb7185',
    OUTER_REF_RING: 'rgba(148, 163, 184, 0.2)',
    WALL_FILL: '#162238',
    WALL_STROKE: '#38bdf8',
    OBSTACLE_FILL: '#1b2842',
    OBSTACLE_STROKE: '#67e8f9',
    SOLID_FILL: '#272018',
    SOLID_STROKE: '#f59e0b',
    PLAYER: '#38bdf8',
    PLAYER_DASH: '#a5f3fc',
    ORB: '#34d399',
    HAZARD: '#fb7185',
  },
};
