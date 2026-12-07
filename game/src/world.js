// Lantern League Soccer — the match itself.
// One clear job: phases, the clock, goals, restarts, possession, stamina and
// stats. Physics lives in physics.js, brains in ai.js, drawing in render.js.

import {
  CENTRE, GOAL, MATCH_SECONDS, MINUTES, PITCH, SQUADS, TEAMS,
  attackGoalX, formationSpot, goalX,
} from './config.js';
import { TUNING } from './config.js';
import { pickPassTarget, thinkAI } from './ai.js';
import {
  acceleratePlayer, ballOutOfBounds, clamp, crossedGoalLine, dist, len,
  playerMeetsBall, separatePlayers, stepBall, stepPlayer,
} from './physics.js';

function makePlayers() {
  const players = [];
  for (let team = 0; team < 2; team++) {
    SQUADS[team].forEach((slot, index) => {
      const spot = formationSpot(team, index, true);
      players.push({
        team, index, role: slot.role, num: slot.num, name: slot.name,
        x: spot.x, y: spot.y, vx: 0, vy: 0, dir: TEAMS[team].attackDir === 1 ? 0 : Math.PI,
        stamina: 100, controlled: false, stealTimer: 0, tackleCooldown: 0,
      });
    });
  }
  return players;
}

function makeBall() {
  return { x: CENTRE.x, y: CENTRE.y, z: 0, vx: 0, vy: 0, vz: 0, owner: null, lastTouch: null };
}

export function createWorld(rng, sound) {
  const world = {
    phase: 'title',
    paused: false,
    clock: 0, // wall clock for input freshness, seconds since load
    time: 0, // match seconds of play (0..MATCH_SECONDS)
    score: [0, 0],
    players: makePlayers(),
    ball: makeBall(),
    kickoffTeam: 0,
    countdownT: 0,
    goalT: 0,
    goalTeam: 0,
    restart: null, // { kind, team, x, y, t, label }
    banner: null, // { text, sub, t }
    controlled: null,
    charge: 0,
    charging: false,
    stats: { shots: [0, 0], onTarget: [0, 0], possession: [0, 0] },
    particles: [],
    excitement: 0.25,
    shake: 0,
    started: false,
    result: null, // 'win' | 'draw' | 'loss' for the Foxes, set at full time
    sound, // so ai.js can play a deflection thud
  };

  function showBanner(text, sub, seconds) {
    world.banner = { text, sub, t: seconds };
  }

  function teamName(team) {
    return TEAMS[team].name;
  }

  function placeKickoff(team) {
    world.kickoffTeam = team;
    for (const p of world.players) {
      const spot = formationSpot(p.team, p.index, true);
      p.x = spot.x;
      p.y = spot.y;
      p.vx = 0;
      p.vy = 0;
      p.dir = TEAMS[p.team].attackDir === 1 ? 0 : Math.PI;
      p.controlled = false;
      p.stamina = Math.min(100, p.stamina + 30);
    }
    const ball = world.ball;
    ball.x = CENTRE.x;
    ball.y = CENTRE.y;
    ball.z = 0;
    ball.vx = 0;
    ball.vy = 0;
    ball.vz = 0;
    ball.lastTouch = team;
    const kicker = world.players.find((p) => p.team === team && p.index === 3);
    ball.owner = kicker;
    if (team === 0) {
      world.controlled = kicker;
      kicker.controlled = true;
    } else {
      const near = world.players
        .filter((p) => p.team === 0 && p.role !== 'gk')
        .sort((a, b) => dist(a.x, a.y, ball.x, ball.y) - dist(b.x, b.y, ball.x, ball.y))[0];
      world.controlled = near;
      near.controlled = true;
    }
    world.charge = 0;
    world.charging = false;
  }

  function startCountdown(team) {
    placeKickoff(team);
    world.phase = 'countdown';
    world.countdownT = TUNING.countdown;
    showBanner(teamName(team) + ' kick off', 'First to the ball wins it', 1.2);
  }

  function beginMatch() {
    world.started = true;
    world.score = [0, 0];
    world.time = 0;
    world.stats = { shots: [0, 0], onTarget: [0, 0], possession: [0, 0] };
    world.result = null;
    startCountdown(0);
    sound.startCrowd();
  }

  function goalScored(scoringTeam) {
    world.score[scoringTeam] += 1;
    world.goalTeam = scoringTeam;
    world.phase = 'goal';
    world.goalT = TUNING.goalCelebrate;
    world.excitement = 1;
    world.shake = 7;
    showBanner('GOAL!', `${teamName(scoringTeam)} — ${world.score[0]} : ${world.score[1]}`, TUNING.goalCelebrate);
    sound.cheer(true);
    sound.whistle(1);
    spawnConfetti(scoringTeam);
  }

  function spawnConfetti(team) {
    const gx = attackGoalX(team);
    const gy = PITCH.y + PITCH.h / 2;
    const colors = [TEAMS[team].shirt, TEAMS[team].trim, '#ffffff', '#ffd23e'];
    for (let i = 0; i < 160; i++) {
      world.particles.push({
        x: gx + (team === 0 ? -20 : 20) + rng.range(-30, 30),
        y: gy + rng.range(-70, 70),
        vx: rng.range(-160, 160),
        vy: rng.range(-260, -40),
        life: rng.range(1.2, 2.4),
        color: colors[i % colors.length],
        size: rng.range(3, 7),
      });
    }
  }

  function startRestart(kind, team, x, y) {
    const labels = {
      'throw-in': 'Throw-in',
      'goal-kick': 'Goal kick',
      corner: 'Corner',
    };
    world.restart = { kind, team, x, y, t: TUNING.restartDelay, label: labels[kind] };
    world.ball.x = x;
    world.ball.y = y;
    world.ball.z = 0;
    world.ball.vx = 0;
    world.ball.vy = 0;
    world.ball.vz = 0;
    world.ball.owner = null;
    showBanner(`${labels[kind]} — ${teamName(team)}`, '', TUNING.restartDelay);
  }

  function executeRestart() {
    const r = world.restart;
    world.restart = null;
    const ball = world.ball;
    if (r.kind === 'throw-in') {
      // The nearest teammate takes it and plays it infield at once.
      const taker = world.players
        .filter((p) => p.team === r.team && p.role !== 'gk')
        .sort((a, b) => dist(a.x, a.y, r.x, r.y) - dist(b.x, b.y, r.x, r.y))[0];
      taker.x = clamp(r.x + (r.team === 0 ? -24 : 24), PITCH.x + 16, PITCH.x + PITCH.w - 16);
      taker.y = clamp(r.y, PITCH.y + 16, PITCH.y + PITCH.h - 16);
      ball.owner = taker;
      ball.lastTouch = r.team;
      const target = pickPassTarget(taker, world.players, TEAMS[r.team].attackDir, 0);
      if (target) passTo(taker, target);
      else if (r.team === 0) takeControl(taker);
    } else if (r.kind === 'goal-kick') {
      const keeper = world.players.find((p) => p.team === r.team && p.role === 'gk');
      keeper.x = goalX(r.team) + (r.team === 0 ? 34 : -34);
      keeper.y = PITCH.y + PITCH.h / 2;
      ball.owner = keeper;
      ball.lastTouch = r.team;
      // The keeper boots it upfield after a beat.
      world.restart = { kind: 'keeper-boot', team: r.team, x: ball.x, y: ball.y, t: 0.55, label: '', player: keeper };
    } else if (r.kind === 'corner') {
      const taker = world.players
        .filter((p) => p.team === r.team && p.role !== 'gk')
        .sort((a, b) => dist(a.x, a.y, r.x, r.y) - dist(b.x, b.y, r.x, r.y))[0];
      taker.x = r.x;
      taker.y = r.y;
      ball.owner = taker;
      ball.lastTouch = r.team;
      world.restart = { kind: 'corner-kick', team: r.team, x: r.x, y: r.y, t: 0.7, label: '', player: taker };
    } else if (r.kind === 'keeper-boot') {
      const keeper = r.player ?? world.players.find((p) => p.team === r.team && p.role === 'gk');
      if (!keeper) return;
      const dir = TEAMS[r.team].attackDir;
      const target = world.players.find((p) => p.team === r.team && p.role === 'fw');
      shootBall(keeper, target.x + dir * 60, target.y, 0.75);
    } else if (r.kind === 'corner-kick') {
      const taker = r.player ?? ball.owner;
      if (!taker) return;
      const gx = attackGoalX(r.team);
      const gy = PITCH.y + PITCH.h / 2 + (r.y < PITCH.y + PITCH.h / 2 ? 40 : -40);
      shootBall(taker, gx - TEAMS[r.team].attackDir * 90, gy, 0.8);
    }
  }

  function takeControl(p) {
    if (world.controlled) world.controlled.controlled = false;
    world.controlled = p;
    p.controlled = true;
  }

  function switchControl() {
    const ball = world.ball;
    const mates = world.players
      .filter((p) => p.team === 0 && p.role !== 'gk' && p !== world.controlled)
      .sort((a, b) => dist(a.x, a.y, ball.x, ball.y) - dist(b.x, b.y, ball.x, ball.y));
    if (mates.length > 0) {
      takeControl(mates[0]);
      sound.click();
    }
  }

  function shootBall(p, tx, ty, power) {
    const ball = world.ball;
    const dx = tx - ball.x;
    const dy = ty - ball.y;
    const d = Math.hypot(dx, dy) || 1;
    const speed = TUNING.shootBase + TUNING.shootCharge * power;
    ball.vx = (dx / d) * speed;
    ball.vy = (dy / d) * speed;
    ball.vz = TUNING.shotRise + (TUNING.shotRiseCharged - TUNING.shotRise) * power;
    ball.owner = null;
    ball.lastTouch = p.team;
    world.stats.shots[p.team] += 1;
    // On target: the shot's line crosses the attacked goal line inside the mouth.
    const gx = attackGoalX(p.team);
    const t = (gx - ball.x) / (ball.vx || 1);
    if (t > 0) {
      const crossY = ball.y + ball.vy * t;
      if (Math.abs(crossY - (PITCH.y + PITCH.h / 2)) < GOAL.mouth / 2) {
        world.stats.onTarget[p.team] += 1;
      }
    }
    world.shake = Math.max(world.shake, 2 + power * 3);
    sound.kick(power);
  }

  function passTo(passer, target) {
    const ball = world.ball;
    const lead = 0.35;
    const tx = target.x + target.vx * lead;
    const ty = target.y + target.vy * lead;
    const dx = tx - ball.x;
    const dy = ty - ball.y;
    const d = Math.hypot(dx, dy) || 1;
    const speed = Math.min(TUNING.passSpeed + d * 0.45, 720);
    ball.vx = (dx / d) * speed;
    ball.vy = (dy / d) * speed;
    ball.vz = 0;
    ball.owner = null;
    ball.lastTouch = passer.team;
    ball.passTarget = target;
    sound.pass();
  }

  function playerShoot(p, tx, ty, power) {
    shootBall(p, tx, ty, power);
  }

  function playerPass(p) {
    const aim = aimDirection(p);
    const target = pickPassTarget(p, world.players, aim.x, aim.y);
    if (target) passTo(p, target);
  }

  function aimDirection(p) {
    // The mouse aims when it moved recently; otherwise the player runs the aim.
    if (world.input && world.input.mouseFresh(world.clock)) {
      const dx = world.input.mouse.x - p.x;
      const dy = world.input.mouse.y - p.y;
      const d = Math.hypot(dx, dy);
      if (d > 24) return { x: dx / d, y: dy / d };
    }
    const axis = world.input ? world.input.moveAxis() : { x: 0, y: 0 };
    if (axis.x !== 0 || axis.y !== 0) return axis;
    return { x: Math.cos(p.dir), y: Math.sin(p.dir) };
  }

  function keeperCatch(p) {
    const ball = world.ball;
    ball.owner = p;
    ball.lastTouch = p.team;
    ball.vx = 0;
    ball.vy = 0;
    ball.vz = 0;
    ball.passTarget = null;
    sound.click();
    // A keeper who catches it boots it upfield after a beat.
    world.restart = { kind: 'keeper-boot', team: p.team, x: ball.x, y: ball.y, t: 0.7, label: '', player: p };
    if (p.team === 0) {
      // Control returns to the nearest outfielder once the keeper boots it.
      const near = world.players
        .filter((q) => q.team === 0 && q.role !== 'gk')
        .sort((a, b) => dist(a.x, a.y, ball.x, ball.y) - dist(b.x, b.y, ball.x, ball.y))[0];
      takeControl(near);
    }
  }

  function fullTime() {
    world.phase = 'fulltime';
    world.ball.vx = 0;
    world.ball.vy = 0;
    const [home, away] = world.score;
    world.result = home > away ? 'win' : home === away ? 'draw' : 'loss';
    sound.whistle(3);
    sound.cheer(world.result === 'win');
    showBanner('FULL TIME', `${TEAMS[0].name} ${home} : ${away} ${TEAMS[1].name}`, 9999);
  }

  function minute() {
    if (!world.started) return 0;
    return Math.min(MINUTES, Math.floor((world.time / MATCH_SECONDS) * MINUTES) + 1);
  }

  function updateControlled(dt, input) {
    const p = world.controlled;
    if (!p) return;
    const ball = world.ball;
    const hasBall = ball.owner === p;
    const sprinting = input.isDown('sprint') && p.stamina > 1;
    let maxSpeed = sprinting ? TUNING.sprintMax : TUNING.playerMax;
    if (p.stamina < TUNING.tiredBelow) maxSpeed *= 0.82;
    if (world.charging) maxSpeed *= 0.55;
    const axis = input.moveAxis();
    acceleratePlayer(p, axis.x, axis.y, maxSpeed, dt);
    if (sprinting && (axis.x !== 0 || axis.y !== 0)) {
      p.stamina = Math.max(0, p.stamina - TUNING.sprintDrain * dt);
    } else {
      p.stamina = Math.min(100, p.stamina + TUNING.staminaRegen * dt);
    }
    if (input.wasPressed('switch')) switchControl();
    if (hasBall) {
      if (input.isDown('shoot')) {
        world.charging = true;
        world.charge = Math.min(1, world.charge + dt / 0.85);
      } else if (world.charging) {
        const aim = aimDirection(p);
        const gx = attackGoalX(0);
        const gy = PITCH.y + PITCH.h / 2;
        // Default aim: toward goal, bending to the mouse when it aims.
        const tx = input.mouseFresh(world.clock) ? p.x + aim.x * 400 : gx;
        const ty = input.mouseFresh(world.clock) ? p.y + aim.y * 400 : gy + (p.y < gy ? -30 : 30);
        playerShoot(p, tx, ty, 0.25 + world.charge * 0.75);
        world.charging = false;
        world.charge = 0;
      }
      if (input.wasPressed('pass')) playerPass(p);
    }
    if (input.mouse.clicked) {
      const m = input.mouse;
      const mate = world.players.find(
        (q) => q.team === 0 && q.role !== 'gk' && dist(q.x, q.y, m.x, m.y) < 30,
      );
      if (mate && mate !== p) {
        takeControl(mate);
      } else if (hasBall) {
        playerShoot(p, m.x, m.y, 0.7);
        world.charging = false;
        world.charge = 0;
      }
    }
  }

  function updateBall(dt) {
    const ball = world.ball;
    if (ball.owner) {
      const o = ball.owner;
      const fx = Math.cos(o.dir);
      const fy = Math.sin(o.dir);
      ball.x = o.x + fx * (13 + 9);
      ball.y = o.y + fy * (13 + 9);
      ball.z = 0;
      ball.vx = 0;
      ball.vy = 0;
      ball.vz = 0;
      // A carrier can dribble the ball out: that is out too.
      const out = ballOutOfBounds(ball);
      if (out) {
        ball.owner = null;
        outOfBounds(out);
      }
      return;
    }
    stepBall(ball, dt);
    const goalSide = crossedGoalLine(ball);
    if (goalSide !== 0) {
      goalScored(goalSide === 1 ? 0 : 1);
      return;
    }
    // Out of bounds: the touchline or goal line the ball just crossed.
    const out = ballOutOfBounds(ball);
    if (out) {
      outOfBounds(out);
      return;
    }
    // A loose ball can be trapped by anyone close enough.
    for (const p of world.players) {
      if (p.role === 'gk' && ball.z > 26) continue;
      if (playerMeetsBall(p, ball, dt)) {
        ball.owner = p;
        ball.lastTouch = p.team;
        ball.passTarget = null;
        if (p.team === 0 && p.role !== 'gk') takeControl(p);
        break;
      }
    }
  }

  function outOfBounds(kind) {
    const ball = world.ball;
    const last = ball.lastTouch ?? 0;
    if (kind === 'side') {
      const throwTeam = 1 - last;
      const x = clamp(ball.x, PITCH.x + 30, PITCH.x + PITCH.w - 30);
      const y = ball.y < PITCH.y + PITCH.h / 2 ? PITCH.y + 6 : PITCH.y + PITCH.h - 6;
      startRestart('throw-in', throwTeam, x, y);
      return;
    }
    // Goal line: which end, and who touched it last.
    const leftEnd = ball.x < PITCH.x + PITCH.w / 2;
    const attackingTeam = leftEnd ? 1 : 0; // the team attacking that goal
    const x = clamp(ball.x, PITCH.x + 40, PITCH.x + PITCH.w - 40);
    const y = ball.y < PITCH.y + PITCH.h / 2 ? PITCH.y + 10 : PITCH.y + PITCH.h - 10;
    if (last === attackingTeam) {
      startRestart('goal-kick', 1 - attackingTeam, x, y);
    } else {
      startRestart('corner', attackingTeam, x, y);
    }
  }

  function updateTackles(dt) {
    const ball = world.ball;
    const owner = ball.owner;
    if (!owner) return;
    for (const p of world.players) {
      if (p.team === owner.team || p.role === 'gk') continue;
      if (p.tackleCooldown > 0) {
        p.tackleCooldown -= dt;
        continue;
      }
      if (dist(p.x, p.y, owner.x, owner.y) < TUNING.tackleRange + 6) {
        p.stealTimer += dt;
        if (p.stealTimer > 1 / TUNING.stealPerSecond) {
          p.stealTimer = 0;
          p.tackleCooldown = 0.8;
          owner.tackleCooldown = 0.8;
          ball.owner = p;
          ball.lastTouch = p.team;
          ball.passTarget = null;
          if (p.team === 0 && p.role !== 'gk') takeControl(p);
          sound.click();
        }
      } else {
        p.stealTimer = 0;
      }
    }
  }

  function update(dt, input) {
    world.input = input;
    if (world.frozen) return; // a staged scene holds still for its screenshot
    world.clock += dt;
    if (world.banner && world.banner.t < 9000) {
      world.banner.t -= dt;
      if (world.banner.t <= 0) world.banner = null;
    }
    if (world.shake > 0) world.shake = Math.max(0, world.shake - dt * 14);
    world.excitement = Math.max(0.25, world.excitement - dt * 0.03);
    for (const pt of world.particles) {
      pt.life -= dt;
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.vy += 300 * dt;
    }
    world.particles = world.particles.filter((pt) => pt.life > 0);

    if (world.phase === 'title') {
      // Attract mode: the two teams play themselves behind the title.
      thinkAI(world, dt, rng);
      for (const p of world.players) stepPlayer(p, dt);
      updateBall(dt);
      separatePlayers(world.players);
      if (input.wasPressed('confirm') || input.mouse.clicked) {
        sound.unlock();
        sound.click();
        beginMatch();
      }
      return;
    }
    if (world.paused) {
      if (input.wasPressed('pause') || input.wasPressed('confirm')) {
        world.paused = false;
        sound.click();
      }
      return;
    }
    if (input.wasPressed('pause')) {
      world.paused = true;
      sound.click();
      return;
    }
    if (input.wasPressed('mute')) sound.toggleMute();

    if (world.phase === 'countdown') {
      world.countdownT -= dt;
      if (world.countdownT <= 0) {
        world.phase = 'play';
        sound.whistle(1);
      }
      return;
    }
    if (world.phase === 'goal') {
      world.goalT -= dt;
      for (const p of world.players) stepPlayer(p, dt);
      // Starting during an attract-mode celebration skips straight to kick-off.
      if (!world.started && (input.wasPressed('confirm') || input.mouse.clicked)) {
        sound.unlock();
        sound.click();
        beginMatch();
        return;
      }
      if (world.goalT <= 0) {
        if (!world.started) {
          // An attract-mode goal behind the title: reset the scene, stay on title.
          world.phase = 'title';
          world.banner = null;
          placeKickoff(0);
          world.ball.owner = null;
        } else if (world.time >= MATCH_SECONDS) fullTime();
        else startCountdown(1 - world.goalTeam);
      }
      return;
    }
    if (world.phase === 'fulltime') {
      for (const p of world.players) stepPlayer(p, dt);
      if (input.wasPressed('restart') || input.wasPressed('confirm') || input.mouse.clicked) {
        sound.click();
        beginMatch();
      }
      return;
    }

    // Phase 'play'.
    world.time += dt;
    if (world.ball.owner) {
      world.stats.possession[world.ball.owner.team] += dt;
    }
    updateControlled(dt, input);
    thinkAI(world, dt, rng);
    for (const p of world.players) stepPlayer(p, dt);
    separatePlayers(world.players);
    if (world.restart) {
      world.restart.t -= dt;
      if (world.restart.t <= 0) executeRestart();
    } else {
      updateBall(dt);
      updateTackles(dt);
    }
    if (world.phase === 'play' && world.time >= MATCH_SECONDS && !world.restart) {
      fullTime();
    }
  }

  // ---- staging for screenshots: fixed scenes, same seed every time ----
  // A staged scene is frozen: it renders exactly as composed, every run.
  function stage(scene, seed) {
    const stageRng = rng;
    void stageRng;
    void seed;
    world.started = true;
    world.frozen = true;
    world.score = [0, 0];
    world.time = 0;
    world.stats = { shots: [4, 3], onTarget: [2, 1], possession: [52, 48] };
    world.particles = [];
    world.excitement = 0.4;
    if (scene === 'start') {
      world.phase = 'title';
      world.started = false;
      world.time = 0;
      world.stats = { shots: [0, 0], onTarget: [0, 0], possession: [0, 0] };
      placeKickoff(0);
      world.ball.owner = null;
      world.ball.x = CENTRE.x;
      world.ball.y = CENTRE.y;
      return;
    }
    if (scene === 'play') {
      world.phase = 'play';
      world.time = 94; // 63rd minute
      world.score = [1, 0];
      placeKickoff(0);
      // A live attack: the Foxes' forward carries it into the Herons' box.
      const carrier = world.players.find((p) => p.team === 0 && p.index === 4);
      carrier.x = PITCH.x + PITCH.w - 260;
      carrier.y = PITCH.y + PITCH.h / 2 - 40;
      carrier.dir = 0;
      world.ball.owner = carrier;
      world.ball.x = carrier.x + 22;
      world.ball.y = carrier.y;
      world.ball.z = 0;
      takeControl(carrier);
      const heron = world.players.find((p) => p.team === 1 && p.index === 2);
      heron.x = carrier.x + 70;
      heron.y = carrier.y + 50;
      const keeper = world.players.find((p) => p.team === 1 && p.role === 'gk');
      keeper.x = PITCH.x + PITCH.w - 34;
      keeper.y = PITCH.y + PITCH.h / 2 + 24;
      return;
    }
    if (scene === 'goal') {
      world.phase = 'goal';
      world.goalT = 30; // held for the camera, not the 2.8s of a live goal
      world.goalTeam = 0;
      world.score = [2, 0];
      world.time = 51; // 34th minute
      world.excitement = 1;
      placeKickoff(0);
      world.ball.owner = null;
      world.ball.x = PITCH.x + PITCH.w - 12;
      world.ball.y = PITCH.y + PITCH.h / 2 + 10;
      world.ball.z = 0;
      showBanner('GOAL!', 'Ember Foxes — 2 : 0', 30);
      spawnConfetti(0);
      return;
    }
    if (scene === 'end') {
      world.phase = 'fulltime';
      world.score = [2, 1];
      world.time = MATCH_SECONDS;
      world.result = 'win';
      placeKickoff(0);
      world.ball.owner = null;
      world.ball.x = CENTRE.x + 120;
      world.ball.y = CENTRE.y - 60;
      showBanner('FULL TIME', 'Ember Foxes 2 : 1 Azure Herons', 9999);
    }
  }

  world.minute = minute;
  world.beginMatch = beginMatch;
  world.startCountdown = startCountdown;
  world.placeKickoff = placeKickoff;
  world.goalScored = goalScored;
  world.keeperCatch = keeperCatch;
  world.aiShoot = (p, tx, ty, power) => playerShoot(p, tx, ty, power);
  world.aiPass = (p) => {
    const target = pickPassTarget(p, world.players, TEAMS[p.team].attackDir, 0);
    if (target) passTo(p, target);
  };
  world.stage = stage;
  world.update = update;
  world.debug = () => ({
    phase: world.phase,
    paused: world.paused,
    started: world.started,
    score: [...world.score],
    minute: minute(),
    time: +world.time.toFixed(2),
    ball: {
      x: Math.round(world.ball.x), y: Math.round(world.ball.y),
      z: Math.round(world.ball.z), owner: world.ball.owner ? world.ball.owner.name : null,
    },
    controlled: world.controlled ? world.controlled.name : null,
    result: world.result,
    stats: JSON.parse(JSON.stringify(world.stats)),
  });

  // Opening positions for the title screen.
  placeKickoff(0);
  world.ball.owner = null;
  return world;
}
