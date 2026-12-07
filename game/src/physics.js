// Lantern League Soccer — movement, ball flight and collisions.
// One clear job: the numbers of motion. No rules live here, only physics.

import { BALL_R, GOAL, PITCH, PLAYER_R, TUNING } from './config.js';

export function clamp(v, min, max) {
  return v < min ? min : v > max ? v : v;
}

export function dist(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

export function len(x, y) {
  return Math.hypot(x, y);
}

export function stepPlayer(p, dt) {
  p.x += p.vx * dt;
  p.y += p.vy * dt;
  // Players stay inside the pitch plus a small margin for goalkeepers.
  const m = 14;
  p.x = clamp(p.x, PITCH.x - GOAL.depth - 4, PITCH.x + PITCH.w + GOAL.depth + 4);
  p.y = clamp(p.y, PITCH.y - m, PITCH.y + PITCH.h + m);
  // Soft friction so a released player glides to a stop.
  const damp = Math.exp(-6 * dt);
  p.vx *= damp;
  p.vy *= damp;
}

export function acceleratePlayer(p, ax, ay, maxSpeed, dt) {
  p.vx += ax * TUNING.playerAccel * dt;
  p.vy += ay * TUNING.playerAccel * dt;
  const speed = len(p.vx, p.vy);
  if (speed > maxSpeed) {
    p.vx = (p.vx / speed) * maxSpeed;
    p.vy = (p.vy / speed) * maxSpeed;
  }
  if (speed > 12) p.dir = Math.atan2(p.vy, p.vx);
}

export function stepBall(ball, dt) {
  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;
  // Height: a shot rises, then gravity pulls it back down.
  if (ball.z > 0 || ball.vz !== 0) {
    ball.z += ball.vz * dt;
    ball.vz -= TUNING.gravity * dt;
    if (ball.z <= 0) {
      ball.z = 0;
      // A bouncing ball loses some of its rise and thuds softly.
      if (Math.abs(ball.vz) > 60) ball.vz = -ball.vz * 0.35;
      else ball.vz = 0;
    }
  }
  // Ground friction, eased while the ball is in the air.
  const air = ball.z > 4 ? 0.12 : 1;
  const damp = Math.exp(-TUNING.ballFriction * air * dt);
  ball.vx *= damp;
  ball.vy *= damp;
}

// Where the ball has gone out: 'side' past a touchline, 'goal-line' past a goal
// line outside the mouth (or over the bar), or null while it is still in play.
// A soccer ball never bounces off the lines — it goes out, and world.js
// restarts play. Goals are checked first, in crossedGoalLine.
export function ballOutOfBounds(ball) {
  if (ball.y < PITCH.y - 2 || ball.y > PITCH.y + PITCH.h + 2) return 'side';
  if (ball.x < PITCH.x - 2 || ball.x > PITCH.x + PITCH.w + 2) return 'goal-line';
  return null;
}

// True when the ball has fully crossed a goal line inside the mouth, low enough.
export function crossedGoalLine(ball) {
  const cy = PITCH.y + PITCH.h / 2;
  if (Math.abs(ball.y - cy) > GOAL.mouth / 2 - 2) return 0;
  if (ball.z > GOAL.bar) return 0;
  if (ball.x < PITCH.x - 2) return -1; // into the left goal
  if (ball.x > PITCH.x + PITCH.w + 2) return 1; // into the right goal
  return 0;
}

// Push two overlapping players apart so the pack never stacks.
export function separatePlayers(players) {
  for (let i = 0; i < players.length; i++) {
    for (let j = i + 1; j < players.length; j++) {
      const a = players[i];
      const b = players[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d = Math.hypot(dx, dy);
      const min = PLAYER_R * 2 - 2;
      if (d > 0.01 && d < min) {
        const push = (min - d) / 2;
        const nx = dx / d;
        const ny = dy / d;
        a.x -= nx * push;
        a.y -= ny * push;
        b.x += nx * push;
        b.y += ny * push;
      }
    }
  }
}

// A player meeting a loose ball: nudge it along and, if slow enough, take it.
export function playerMeetsBall(p, ball, dt) {
  const d = dist(p.x, p.y, ball.x, ball.y);
  if (d > PLAYER_R + BALL_R + 2 || ball.z > 26) return false;
  const speed = len(ball.vx, ball.vy);
  if (speed < 420) return true; // trap it
  // A hard ball is knocked on rather than trapped.
  const nx = (ball.x - p.x) / (d || 1);
  const ny = (ball.y - p.y) / (d || 1);
  ball.vx = nx * speed * 0.45 + p.vx * 0.4;
  ball.vy = ny * speed * 0.45 + p.vy * 0.4;
  ball.x = p.x + nx * (PLAYER_R + BALL_R + 1);
  ball.y = p.y + ny * (PLAYER_R + BALL_R + 1);
  return false;
}
