// Lantern League Soccer — tuning, teams and pitch geometry.
// One clear job: every number the rest of the game agrees on lives here.

export const VIEW = { w: 1280, h: 720 };

// The pitch rectangle on the 1280x720 canvas. Stands sit outside it.
export const PITCH = { x: 80, y: 118, w: 1120, h: 484 };
export const GOAL = { mouth: 150, depth: 30, bar: 46 }; // bar: ball height that still counts
export const CENTRE = { x: PITCH.x + PITCH.w / 2, y: PITCH.y + PITCH.h / 2 };

// A full match: 150 real seconds of play stand in for 90 minutes.
export const MATCH_SECONDS = 150;
export const MINUTES = 90;

export const BALL_R = 9;
export const PLAYER_R = 13;

export const TUNING = {
  playerAccel: 1500,
  playerMax: 252,
  sprintMax: 338,
  sprintDrain: 24, // stamina per second while sprinting
  staminaRegen: 13,
  tiredBelow: 25, // stamina under this caps speed
  ballFriction: 0.55, // ground friction, per second
  ballBounce: 0.55, // wall restitution
  gravity: 520, // ball height falls back at this rate
  passSpeed: 540,
  shootBase: 640,
  shootCharge: 380,
  shotRise: 120, // vertical speed of a flat shot
  shotRiseCharged: 260,
  tackleRange: 24,
  stealPerSecond: 1.6, // tackle attempts land this often when in range
  gkCatchRange: 22,
  gkRushRange: 300,
  shootRange: 430, // AI shoots inside this distance to goal
  countdown: 3,
  goalCelebrate: 2.8,
  restartDelay: 0.9,
};

export const TEAMS = [
  {
    name: 'Ember Foxes',
    short: 'FOX',
    shirt: '#e8492e',
    shirtDark: '#a92c16',
    shorts: '#fff3e0',
    trim: '#ffd23e',
    keeper: '#ffd23e',
    attackDir: 1, // attacks the right-hand goal
  },
  {
    name: 'Azure Herons',
    short: 'HER',
    shirt: '#2f7fe0',
    shirtDark: '#1c4f96',
    shorts: '#0d2137',
    trim: '#8fd0ff',
    keeper: '#37d67a',
    attackDir: -1, // attacks the left-hand goal
  },
];

// Names and numbers, home first. Index 0 is the goalkeeper.
export const SQUADS = [
  [
    { num: 1, name: 'Holt', role: 'gk' },
    { num: 4, name: 'Ash', role: 'df' },
    { num: 5, name: 'Bram', role: 'df' },
    { num: 9, name: 'Cinder', role: 'fw' },
    { num: 10, name: 'Ember', role: 'fw' },
  ],
  [
    { num: 1, name: 'Wren', role: 'gk' },
    { num: 3, name: 'Kai', role: 'df' },
    { num: 6, name: 'Reef', role: 'df' },
    { num: 7, name: 'Marina', role: 'fw' },
    { num: 11, name: 'Skye', role: 'fw' },
  ],
];

// Formation spots as fractions of the pitch, for the team attacking right.
// The away team mirrors them. [x, y] with y measured from the top touchline.
export const FORMATION = [
  [0.045, 0.5], // goalkeeper
  [0.24, 0.26], // defender
  [0.24, 0.74], // defender
  [0.44, 0.3], // forward
  [0.44, 0.7], // forward
];

// Where a team lines up for its own kickoff: forwards beside the ball.
export const KICKOFF_SPOTS = [
  [0.045, 0.5],
  [0.24, 0.26],
  [0.24, 0.74],
  [0.485, 0.44],
  [0.485, 0.56],
];

export function pitchPoint(fx, fy) {
  return { x: PITCH.x + PITCH.w * fx, y: PITCH.y + PITCH.h * fy };
}

export function formationSpot(team, index, kickoff) {
  const table = kickoff ? KICKOFF_SPOTS : FORMATION;
  const [fx, fy] = table[index];
  const dir = TEAMS[team].attackDir;
  // Away attacks left, so its formation mirrors across the centre line.
  const mx = dir === 1 ? fx : 1 - fx;
  return pitchPoint(mx, fy);
}

export function goalX(team) {
  // The x of the goal line the given team defends.
  return TEAMS[team].attackDir === 1 ? PITCH.x : PITCH.x + PITCH.w;
}

export function attackGoalX(team) {
  // The x of the goal line the given team attacks.
  return TEAMS[team].attackDir === 1 ? PITCH.x + PITCH.w : PITCH.x;
}
