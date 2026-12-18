// Every number the game is tuned with, in one place.
export const GAME_TITLE = 'Night Auditor';

export const TILE = 40;
export const COLS = 24;
export const ROWS = 15;
export const FIELD = { width: COLS * TILE, height: ROWS * TILE };

/** Fixed simulation step (seconds). */
export const STEP = 1 / 60;

export const BEST_KEY = 'night-auditor-best-floor';

export const PLAYER = {
  radius: 9,
  walk: 132,
  sprint: 212,
  crouch: 80,
  staminaMax: 3.6,
  staminaRegen: 0.6,
  noiseSprint: 95,
  noiseWalk: 34,
  footIntervalWalk: 0.38,
  footIntervalSprint: 0.26,
  footIntervalCrouch: 0.62,
  coinCooldown: 1.8,
  coinRange: 230,
};

export const GUARD = {
  radius: 10,
  patrolSpeed: 82,
  investigateSpeed: 108,
  chaseSpeed: 172,
  fov: 1.26, // full angle, radians
  range: 238,
  turn: 4.2, // radians per second toward facing target
};

export const CAMERA = {
  fov: 0.72,
  range: 200,
  sweep: 0.85, // radians each way
  period: 5.2, // seconds per sweep cycle
  rateNear: 1.15,
  rateEdge: 0.4,
};

/** Detection, suspicion and alarm tuning. */
export const DETECT = {
  rateNear: 1.7, // suspicion per second at point-blank in a cone
  rateEdge: 0.5, // suspicion per second at the cone's rim
  decay: 0.55, // suspicion lost per second when unseen
  alertAt: 1.0, // suspicion needed for a guard to give chase
  crouchMul: 0.42,
  lampMul: 1.9,
  sprintMul: 1.4,
  chaseForget: 2.6, // seconds out of sight before a chase gives up
  searchTime: 3.4, // seconds a guard scans the last place it saw you
  catchRadius: 16,
  cameraAlertFloor: 0.55, // what a full camera keeps after it trips
  cameraAlertCool: 2.2, // seconds before a tripped camera can trip again
};

export const COIN = {
  speed: 460,
  radius: 265, // noise reach when it lands
  lifetime: 0.42, // flight seconds before the ping
};

export const LAMP = { radius: 84, detectRadius: 74 };

export const COLORS = {
  bg: '#0b0e16',
  floor: '#141a26',
  floorAlt: '#121722',
  wall: '#2a3450',
  wallTop: '#3b4a75',
  shelf: '#243b32',
  shelfTop: '#37584a',
  desk: '#3a3242',
  deskTop: '#4e4459',
  lamp: '255,214,140',
  cone: '255,224,130',
  coneAlert: '255,120,90',
  coneSearch: '255,170,90',
  coneCamera: '150,190,255',
  player: '#8fd3e8',
  playerHood: '#2e5f74',
  guard: '#e0a05a',
  guardCap: '#7a4b1e',
  doc: '#f5e9b0',
  exitOpen: '#69d98a',
  exitShut: '#c95656',
};
