// Lantern League Soccer — the brains of the other nine players.
// One clear job: decide where every non-controlled player runs and what the
// AI ball carrier does with the ball. Teammates and opponents share the code;
// the controlled player is the only one it never moves.

import { attackGoalX, formationSpot, goalX, CENTRE, GOAL, PITCH, TUNING } from './config.js';
import { acceleratePlayer, clamp, dist, len } from './physics.js';

function nearestToBall(players, ball, team) {
  let best = null;
  let bestD = Infinity;
  for (const p of players) {
    if (p.team !== team) continue;
    if (p.role === 'gk') continue;
    const d = dist(p.x, p.y, ball.x, ball.y);
    if (d < bestD) {
      bestD = d;
      best = p;
    }
  }
  return best;
}

function moveToward(p, tx, ty, maxSpeed, dt, urgency = 1) {
  const dx = tx - p.x;
  const dy = ty - p.y;
  const d = Math.hypot(dx, dy);
  if (d < 4) return;
  const s = Math.min(1, d / 60) * urgency;
  acceleratePlayer(p, (dx / d) * s, (dy / d) * s, maxSpeed, dt);
}

// Where a player should stand when their team has the ball, the other team
// has it, or it is loose: formation spot, pulled toward the ball.
function supportSpot(p, ball, hasBall) {
  const spot = formationSpot(p.team, p.index, false);
  const pull = hasBall ? 0.34 : 0.5;
  return {
    x: spot.x + (ball.x - spot.x) * pull * 0.55,
    y: spot.y + (ball.y - spot.y) * pull * 0.55,
  };
}

function goalkeeperThink(p, ball, world, dt, rng) {
  const gx = goalX(p.team);
  const cy = PITCH.y + PITCH.h / 2;
  const ballSpeed = len(ball.vx, ball.vy);
  const gap = dist(p.x, p.y, ball.x, ball.y);
  // A slow loose ball near the goal: come out and collect it.
  const collect = world.ball.owner === null && ballSpeed < 260 && Math.abs(ball.x - gx) < 170;
  let tx;
  let ty;
  let speed;
  if (collect) {
    tx = ball.x;
    ty = ball.y;
    speed = TUNING.playerMax * 1.0;
  } else {
    // Hold the line between the ball and the centre of the goal: the keeper
    // covers the middle, so a shot placed in a corner beats them. The spot is
    // the point on the ball-to-centre line 26px off the goal line.
    const t = clamp(1 - 26 / Math.max(1, Math.abs(gx - ball.x)), 0, 1);
    tx = gx + (p.team === 0 ? 26 : -26);
    ty = clamp(ball.y + t * (cy - ball.y), cy - GOAL.mouth / 2 - 10, cy + GOAL.mouth / 2 + 10);
    speed = TUNING.playerMax * 0.62;
  }
  moveToward(p, tx, ty, speed, dt, 1);
  // A ball that reaches the keeper: catch it if it is catchable, parry it if not.
  if (world.ball.owner === null && gap < TUNING.gkCatchRange + 6 && ball.z < 30
    && world.clock > (p.noCatchUntil || 0)) {
    if (ballSpeed < 560) return 'caught';
    ball.vx = -ball.vx * 0.3 + rng.range(-90, 90);
    ball.vy = ball.vy * 0.3 + rng.range(-160, 160);
    ball.vz = Math.max(ball.vz, 80);
    p.noCatchUntil = world.clock + 0.9; // a parry stays loose: no instant re-catch
    return 'deflected';
  }
  return null;
}

// What the AI does with the ball at its feet: dribble upfield, pass when
// pressed, shoot when the goal is in range and the lane is open.
function carrierThink(p, players, ball, world, dt, rng) {
  const gx = attackGoalX(p.team);
  const gy = PITCH.y + PITCH.h / 2;
  const goalDist = dist(p.x, p.y, gx, gy);
  const pressers = players.filter(
    (o) => o.team !== p.team && o.role !== 'gk' && dist(o.x, o.y, p.x, p.y) < 95,
  ).length;
  const openLane = !players.some(
    (o) => o.team !== p.team && Math.abs(o.x - p.x) < 120
      && Math.abs(o.y - p.y) < 60 && ((p.team === 0 && o.x > p.x) || (p.team === 1 && o.x < p.x)),
  );

  if (goalDist < TUNING.shootRange && (openLane || goalDist < 200)) {
    // Pick a corner: far post if the keeper leans near, near post otherwise.
    const keeper = players.find((o) => o.team !== p.team && o.role === 'gk');
    const aimY = keeper && keeper.y > gy ? gy - GOAL.mouth / 2 + 18 : gy + GOAL.mouth / 2 - 18;
    return { action: 'shoot', tx: gx, ty: aimY, power: clamp(0.55 + (1 - goalDist / 500) * 0.45, 0.5, 1) };
  }
  if (pressers >= 2 && rng.chance(0.5)) {
    return { action: 'pass' };
  }
  // Dribble: toward goal, bending away from the nearest presser.
  let dx = gx - p.x;
  let dy = gy - p.y;
  const d = Math.hypot(dx, dy) || 1;
  dx /= d;
  dy /= d;
  const near = players
    .filter((o) => o.team !== p.team)
    .sort((a, b) => dist(a.x, a.y, p.x, p.y) - dist(b.x, b.y, p.x, p.y))[0];
  if (near && dist(near.x, near.y, p.x, p.y) < 80) {
    const push = p.y < near.y ? -1 : 1;
    dy += push * 0.7;
    const nd = Math.hypot(dx, dy) || 1;
    dx /= nd;
    dy /= nd;
  }
  moveToward(p, p.x + dx * 120, p.y + dy * 120, TUNING.playerMax * 0.94, dt, 1);
  return null;
}

export function thinkAI(world, dt, rng) {
  const { players, ball } = world;
  const owner = ball.owner;
  const ownerTeam = owner ? owner.team : null;
  const chaser = { 0: null, 1: null };
  if (ownerTeam === null) {
    chaser[0] = nearestToBall(players, ball, 0);
    chaser[1] = nearestToBall(players, ball, 1);
  } else {
    chaser[1 - ownerTeam] = nearestToBall(players, ball, 1 - ownerTeam);
  }

  for (const p of players) {
    if (p.controlled) continue;
    if (p.stamina < 100) p.stamina = Math.min(100, p.stamina + TUNING.staminaRegen * dt * 0.7);
    if (p.role === 'gk') {
      const caught = goalkeeperThink(p, ball, world, dt, rng);
      if (caught === 'caught') world.keeperCatch(p);
      if (caught === 'deflected') world.sound.bounce();
      continue;
    }
    if (owner === p) {
      // A scripted restart owns the ball until it fires: hold it, don't shoot.
      if (world.restart) continue;
      const decision = carrierThink(p, players, ball, world, dt, rng);
      if (decision?.action === 'shoot') {
        world.aiShoot(p, decision.tx, decision.ty, decision.power);
      } else if (decision?.action === 'pass') {
        world.aiPass(p);
      }
      continue;
    }
    if (chaser[p.team] === p) {
      // Press the ball: run at the carrier, or at the loose ball.
      const target = owner ?? ball;
      moveToward(p, target.x, target.y, TUNING.playerMax * 1.0, dt, 1);
    } else {
      // Everyone else holds shape, drifting toward the play.
      const spot = supportSpot(p, ball, ownerTeam === p.team);
      // Forwards push up when their team has it; defenders drop when not.
      const shift = ownerTeam === p.team ? 40 : -30;
      const dir = p.team === 0 ? 1 : -1;
      const tx = clamp(spot.x + shift * dir * (p.role === 'fw' ? 1 : 0.4), PITCH.x + 20, PITCH.x + PITCH.w - 20);
      moveToward(p, tx, spot.y, TUNING.playerMax * 0.78, dt, 0.8);
    }
  }
}

// Pick the teammate a pass should go to: the most open one roughly in the
// given direction (or the best option at all when no direction is given).
export function pickPassTarget(passer, players, dx, dy) {
  let best = null;
  let bestScore = -Infinity;
  for (const mate of players) {
    if (mate.team !== passer.team || mate === passer || mate.role === 'gk') continue;
    const mx = mate.x - passer.x;
    const my = mate.y - passer.y;
    const d = Math.hypot(mx, my) || 1;
    if (d < 30) continue;
    const align = dx === 0 && dy === 0 ? 0.5 : (mx * dx + my * dy) / d;
    const pressure = players
      .filter((o) => o.team !== passer.team)
      .reduce((worst, o) => Math.min(worst, dist(o.x, o.y, mate.x, mate.y)), Infinity);
    const score = align * 2 + Math.min(pressure, 160) / 160 + (d < 420 ? 0.4 : 0);
    if (score > bestScore) {
      bestScore = score;
      best = mate;
    }
  }
  return best;
}

export { CENTRE };
