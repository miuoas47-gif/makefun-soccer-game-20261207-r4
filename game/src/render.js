// Lantern League Soccer — everything on screen.
// One clear job: draw the stadium, pitch, players, ball, crowd and HUD on the
// canvas. It reads the world, never changes it.

import { BALL_R, CENTRE, GOAL, MATCH_SECONDS, PITCH, TEAMS, VIEW } from './config.js';
import { makeRng } from './random.js';

const STRIPES = ['#2f9e4f', '#2a8f47'];

export function createRenderer(canvas, seed) {
  const ctx = canvas.getContext('2d');
  const rng = makeRng(seed);
  const crowd = buildCrowd(rng);
  const floodlights = [
    { x: 130, y: 40 }, { x: 1150, y: 40 }, { x: 130, y: 690 }, { x: 1150, y: 690 },
  ];

  function buildCrowd(r) {
    const dots = [];
    const colors = ['#ff5a4e', '#ffd23e', '#7ec8ff', '#ffffff', '#ff9ecf', '#9dff8a', '#ffb35a'];
    function band(x0, y0, x1, y1, n) {
      for (let i = 0; i < n; i++) {
        dots.push({
          x: r.range(x0, x1), y: r.range(y0, y1),
          color: colors[i % colors.length],
          phase: r.range(0, Math.PI * 2),
          size: r.range(2.2, 3.6),
        });
      }
    }
    band(16, 66, 424, 106, 260); // top-left stand
    band(856, 66, 1264, 106, 260); // top-right stand
    band(16, 614, 1264, 700, 520); // bottom stand
    band(16, 130, 66, 600, 130); // left stand
    band(1214, 130, 1264, 600, 130); // right stand
    return dots;
  }

  function rr(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function drawBackground(world) {
    const g = ctx.createLinearGradient(0, 0, 0, VIEW.h);
    g.addColorStop(0, '#0a1230');
    g.addColorStop(0.55, '#0d1a3d');
    g.addColorStop(1, '#070b1d');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, VIEW.w, VIEW.h);
    // Floodlight glow.
    for (const f of floodlights) {
      const glow = ctx.createRadialGradient(f.x, f.y, 4, f.x, f.y, 190);
      glow.addColorStop(0, 'rgba(255,244,200,0.55)');
      glow.addColorStop(1, 'rgba(255,244,200,0)');
      ctx.fillStyle = glow;
      ctx.fillRect(f.x - 190, f.y - 190, 380, 380);
      ctx.fillStyle = '#fff6cf';
      ctx.beginPath();
      ctx.arc(f.x, f.y, 7, 0, Math.PI * 2);
      ctx.fill();
    }
    // Stands.
    ctx.fillStyle = '#131c3a';
    ctx.fillRect(8, 60, 1264, 52);
    ctx.fillRect(8, 608, 1264, 100);
    ctx.fillRect(8, 122, 64, 480);
    ctx.fillRect(1208, 122, 64, 480);
    // Crowd dots, bouncing with the excitement of the match.
    const t = world.clock;
    const jump = world.excitement;
    for (const d of crowd) {
      const bounce = Math.abs(Math.sin(t * 2.2 + d.phase)) * 7 * jump;
      ctx.fillStyle = d.color;
      ctx.globalAlpha = 0.92;
      ctx.beginPath();
      ctx.arc(d.x, d.y - bounce, d.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function drawPitch() {
    const { x, y, w, h } = PITCH;
    // Mow stripes.
    const stripeW = w / 12;
    for (let i = 0; i < 12; i++) {
      ctx.fillStyle = STRIPES[i % 2];
      ctx.fillRect(x + i * stripeW, y, stripeW + 1, h);
    }
    // Line markings.
    ctx.strokeStyle = 'rgba(255,255,255,0.92)';
    ctx.lineWidth = 2.5;
    ctx.strokeRect(x, y, w, h);
    ctx.beginPath();
    ctx.moveTo(x + w / 2, y);
    ctx.lineTo(x + w / 2, y + h);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(CENTRE.x, CENTRE.y, 62, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.92)';
    ctx.beginPath();
    ctx.arc(CENTRE.x, CENTRE.y, 3.5, 0, Math.PI * 2);
    ctx.fill();
    // Penalty and six-yard boxes, both ends.
    for (const side of [0, 1]) {
      const gx = side === 0 ? x : x + w;
      const dir = side === 0 ? 1 : -1;
      ctx.strokeRect(Math.min(gx, gx + dir * 150), y + 78, 150, h - 156);
      ctx.strokeRect(Math.min(gx, gx + dir * 62), y + 158, 62, h - 316);
      ctx.beginPath();
      ctx.arc(gx + dir * 108, CENTRE.y, 4, 0, Math.PI * 2);
      ctx.fill();
      // Penalty arc.
      ctx.beginPath();
      ctx.arc(gx + dir * 108, CENTRE.y, 58, side === 0 ? -0.9 : Math.PI - 0.9, side === 0 ? 0.9 : Math.PI + 0.9);
      ctx.stroke();
      // Corner arcs.
      for (const cy of [y, y + h]) {
        ctx.beginPath();
        ctx.arc(gx, cy, 12, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
  }

  function drawGoals() {
    const { x, y, w, h } = PITCH;
    const cy = y + h / 2;
    for (const side of [0, 1]) {
      const gx = side === 0 ? x : x + w;
      const dir = side === 0 ? -1 : 1;
      const nx = gx + dir * GOAL.depth;
      // Net.
      ctx.fillStyle = 'rgba(255,255,255,0.10)';
      ctx.fillRect(Math.min(gx, nx), cy - GOAL.mouth / 2, GOAL.depth, GOAL.mouth);
      ctx.strokeStyle = 'rgba(255,255,255,0.55)';
      ctx.lineWidth = 1;
      for (let i = 1; i < 5; i++) {
        ctx.beginPath();
        ctx.moveTo(gx + dir * (GOAL.depth * i / 5), cy - GOAL.mouth / 2);
        ctx.lineTo(gx + dir * (GOAL.depth * i / 5), cy + GOAL.mouth / 2);
        ctx.stroke();
      }
      for (let i = 1; i < 4; i++) {
        ctx.beginPath();
        ctx.moveTo(Math.min(gx, nx), cy - GOAL.mouth / 2 + (GOAL.mouth * i / 4));
        ctx.lineTo(Math.max(gx, nx), cy - GOAL.mouth / 2 + (GOAL.mouth * i / 4));
        ctx.stroke();
      }
      // Posts and crossbar.
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(gx, cy - GOAL.mouth / 2);
      ctx.lineTo(gx, cy + GOAL.mouth / 2);
      ctx.stroke();
      ctx.lineWidth = 2.5;
      ctx.strokeRect(Math.min(gx, nx), cy - GOAL.mouth / 2, GOAL.depth, GOAL.mouth);
    }
  }

  function drawPlayer(p, world) {
    const team = TEAMS[p.team];
    // Shadow.
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.beginPath();
    ctx.ellipse(p.x + 3, p.y + 11, 13, 5, 0, 0, Math.PI * 2);
    ctx.fill();
    // Control ring for the player you drive.
    if (p.controlled && (world.phase === 'play' || world.phase === 'countdown' || world.phase === 'title')) {
      const pulse = 3 + Math.sin(world.clock * 5) * 1.5;
      ctx.strokeStyle = '#ffd23e';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 19 + pulse * 0.4, 0, Math.PI * 2);
      ctx.stroke();
      // Stamina bar.
      ctx.fillStyle = 'rgba(0,0,0,0.5)';
      rr(p.x - 18, p.y + 20, 36, 5, 2);
      ctx.fill();
      ctx.fillStyle = p.stamina > 25 ? '#37d67a' : '#ff5a4e';
      rr(p.x - 18, p.y + 20, 36 * (p.stamina / 100), 5, 2);
      ctx.fill();
      // Name tag.
      ctx.font = 'bold 11px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(0,0,0,0.55)';
      const label = p.name.toUpperCase();
      const tw = ctx.measureText(label).width + 10;
      rr(p.x - tw / 2, p.y - 34, tw, 15, 7);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.fillText(label, p.x, p.y - 23);
    }
    // Body.
    const shirt = p.role === 'gk' ? team.keeper : team.shirt;
    ctx.fillStyle = shirt;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 13, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.35)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    // Facing tick.
    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(p.x, p.y);
    ctx.lineTo(p.x + Math.cos(p.dir) * 13, p.y + Math.sin(p.dir) * 13);
    ctx.stroke();
    // Number.
    ctx.font = 'bold 11px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffffff';
    ctx.fillText(String(p.num), p.x, p.y + 0.5);
    ctx.textBaseline = 'alphabetic';
  }

  function drawBall(ball) {
    const lift = ball.z * 0.9;
    const scale = 1 + ball.z / 220;
    // Shadow stays on the grass.
    ctx.fillStyle = 'rgba(0,0,0,0.4)';
    ctx.beginPath();
    ctx.ellipse(ball.x + 2, ball.y + 7, 9, 3.5, 0, 0, Math.PI * 2);
    ctx.fill();
    // The ball itself, rising with its height.
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(ball.x, ball.y - lift, BALL_R * scale, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.45)';
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.fillStyle = '#1c2733';
    ctx.beginPath();
    ctx.arc(ball.x, ball.y - lift, 3.2 * scale, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(ball.x - 5 * scale, ball.y - lift - 3 * scale, 1.6, 0, Math.PI * 2);
    ctx.arc(ball.x + 5 * scale, ball.y - lift + 2 * scale, 1.6, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawParticles(world) {
    for (const pt of world.particles) {
      ctx.globalAlpha = Math.min(1, pt.life);
      ctx.fillStyle = pt.color;
      ctx.fillRect(pt.x - pt.size / 2, pt.y - pt.size / 2, pt.size, pt.size * 0.6);
    }
    ctx.globalAlpha = 1;
  }

  function drawAim(world) {
    if (!world.charging || !world.controlled) return;
    const p = world.controlled;
    const ball = world.ball;
    const dir = { x: Math.cos(p.dir), y: Math.sin(p.dir) };
    const len = 70 + world.charge * 90;
    ctx.strokeStyle = `rgba(255,210,62,${0.5 + world.charge * 0.5})`;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(ball.x, ball.y);
    ctx.lineTo(ball.x + dir.x * len, ball.y + dir.y * len);
    ctx.stroke();
    // Power bar above the player.
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    rr(p.x - 26, p.y - 48, 52, 7, 3);
    ctx.fill();
    ctx.fillStyle = world.charge > 0.66 ? '#ff5a4e' : '#ffd23e';
    rr(p.x - 26, p.y - 48, 52 * world.charge, 7, 3);
    ctx.fill();
  }

  function drawScoreboard(world) {
    const w = 420;
    const x = (VIEW.w - w) / 2;
    const y = 8;
    ctx.fillStyle = 'rgba(5,10,28,0.88)';
    rr(x, y, w, 48, 10);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.25)';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const minute = world.minute();
    const half = minute <= 45 ? '1ST HALF' : '2ND HALF';
    ctx.font = 'bold 15px system-ui, sans-serif';
    ctx.fillStyle = TEAMS[0].shirt;
    ctx.fillText('FOX', x + 52, y + 18);
    ctx.fillStyle = TEAMS[1].shirt;
    ctx.fillText('HER', x + w - 52, y + 18);
    ctx.font = 'bold 26px system-ui, sans-serif';
    ctx.fillStyle = '#ffffff';
    ctx.fillText(`${world.score[0]}  :  ${world.score[1]}`, x + w / 2, y + 19);
    ctx.font = 'bold 12px system-ui, sans-serif';
    ctx.fillStyle = '#ffd23e';
    const clockText = world.phase === 'fulltime' ? 'FT' : `${minute}'`;
    ctx.fillText(clockText, x + w / 2, y + 40);
    ctx.fillStyle = 'rgba(255,255,255,0.65)';
    ctx.font = '11px system-ui, sans-serif';
    ctx.fillText(half, x + 52, y + 40);
    ctx.fillText('LANTERN LEAGUE', x + w - 52, y + 40);
    // Match progress bar.
    ctx.fillStyle = 'rgba(255,255,255,0.18)';
    ctx.fillRect(x + 8, y + 46, w - 16, 2);
    ctx.fillStyle = '#ffd23e';
    ctx.fillRect(x + 8, y + 46, (w - 16) * (world.time / MATCH_SECONDS), 2);
    ctx.textBaseline = 'alphabetic';
  }

  function drawHints(world) {
    ctx.font = '12px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.fillText(
      'WASD / Arrows — move    Space — shoot (hold to charge)    K — pass    Shift — sprint    Tab — switch player    Click — shoot at cursor    P — pause    M — mute',
      VIEW.w / 2, VIEW.h - 12,
    );
  }

  function drawBanner(world) {
    const b = world.banner;
    if (!b) return;
    const cx = VIEW.w / 2;
    const cy = 300;
    ctx.textAlign = 'center';
    if (b.text === 'GOAL!') {
      const team = TEAMS[world.goalTeam];
      ctx.font = '900 92px system-ui, sans-serif';
      ctx.fillStyle = 'rgba(0,0,0,0.45)';
      ctx.fillText(b.text, cx + 4, cy + 5);
      ctx.fillStyle = team.shirt;
      ctx.fillText(b.text, cx, cy);
      ctx.font = 'bold 26px system-ui, sans-serif';
      ctx.fillStyle = '#ffffff';
      ctx.fillText(b.sub, cx, cy + 44);
      return;
    }
    if (b.text === 'FULL TIME') {
      return; // the full-time panel draws itself
    }
    ctx.font = 'bold 30px system-ui, sans-serif';
    ctx.fillStyle = 'rgba(0,0,0,0.5)';
    const tw = ctx.measureText(b.text).width + 48;
    rr(cx - tw / 2, cy - 34, tw, 52, 12);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.fillText(b.text, cx, cy);
    if (b.sub) {
      ctx.font = '15px system-ui, sans-serif';
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      ctx.fillText(b.sub, cx, cy + 26);
    }
  }

  function drawCountdown(world) {
    const n = Math.ceil(world.countdownT);
    ctx.textAlign = 'center';
    ctx.font = '900 110px system-ui, sans-serif';
    ctx.fillStyle = 'rgba(0,0,0,0.5)';
    ctx.fillText(String(n), VIEW.w / 2 + 4, 340);
    ctx.fillStyle = '#ffd23e';
    ctx.fillText(String(n), VIEW.w / 2, 336);
  }

  function drawTitle(world) {
    ctx.fillStyle = 'rgba(4,8,24,0.72)';
    ctx.fillRect(0, 0, VIEW.w, VIEW.h);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffd23e';
    ctx.font = 'bold 22px system-ui, sans-serif';
    ctx.fillText('★  THE TWILIGHT CUP  ★', VIEW.w / 2, 148);
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 84px system-ui, sans-serif';
    ctx.fillText('LANTERN LEAGUE', VIEW.w / 2, 232);
    ctx.font = '900 44px system-ui, sans-serif';
    ctx.fillStyle = TEAMS[0].shirt;
    ctx.fillText('SOCCER', VIEW.w / 2, 286);
    ctx.font = 'bold 20px system-ui, sans-serif';
    ctx.fillStyle = '#ffffff';
    ctx.fillText('Ember Foxes  vs  Azure Herons', VIEW.w / 2, 330);
    ctx.font = '16px system-ui, sans-serif';
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.fillText('5-a-side under the lights · 90 minutes · goals, tackles, stamina and a crowd that erupts', VIEW.w / 2, 362);
    const panel = { x: VIEW.w / 2 - 300, y: 392, w: 600, h: 132 };
    ctx.fillStyle = 'rgba(255,255,255,0.08)';
    rr(panel.x, panel.y, panel.w, panel.h, 12);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.25)';
    ctx.stroke();
    ctx.font = '15px system-ui, sans-serif';
    ctx.fillStyle = '#ffffff';
    const lines = [
      'WASD / Arrows — move your Fox (gold ring)',
      'SPACE — shoot, hold to charge a rising shot · K — pass to a teammate',
      'SHIFT — sprint (drains stamina) · TAB or click a Fox — switch player',
      'Click the pitch — shoot at your cursor · P — pause · M — mute',
    ];
    lines.forEach((line, i) => ctx.fillText(line, VIEW.w / 2, panel.y + 30 + i * 26));
    const blink = Math.sin(world.clock * 4) > -0.2;
    if (blink) {
      ctx.font = 'bold 24px system-ui, sans-serif';
      ctx.fillStyle = '#ffd23e';
      ctx.fillText('Press ENTER or click to kick off', VIEW.w / 2, 566);
    }
  }

  function drawFullTime(world) {
    ctx.fillStyle = 'rgba(4,8,24,0.66)';
    ctx.fillRect(0, 0, VIEW.w, VIEW.h);
    const panel = { x: VIEW.w / 2 - 320, y: 130, w: 640, h: 400 };
    ctx.fillStyle = 'rgba(8,14,36,0.94)';
    rr(panel.x, panel.y, panel.w, panel.h, 16);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,210,62,0.6)';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.font = '900 54px system-ui, sans-serif';
    ctx.fillStyle = '#ffffff';
    ctx.fillText('FULL TIME', VIEW.w / 2, panel.y + 66);
    const resultText = world.result === 'win' ? 'FOXES WIN THE TWILIGHT CUP!'
      : world.result === 'draw' ? 'A DRAW UNDER THE LIGHTS'
      : 'HERONS TAKE IT — REMATCH?';
    ctx.font = 'bold 22px system-ui, sans-serif';
    ctx.fillStyle = world.result === 'win' ? '#ffd23e' : '#ffffff';
    ctx.fillText(resultText, VIEW.w / 2, panel.y + 106);
    ctx.font = '900 64px system-ui, sans-serif';
    ctx.fillStyle = '#ffffff';
    ctx.fillText(`${TEAMS[0].short}  ${world.score[0]} : ${world.score[1]}  ${TEAMS[1].short}`, VIEW.w / 2, panel.y + 186);
    ctx.font = '15px system-ui, sans-serif';
    ctx.fillStyle = 'rgba(255,255,255,0.8)';
    ctx.fillText('Ember Foxes        vs        Azure Herons', VIEW.w / 2, panel.y + 214);
    // Stats.
    const s = world.stats;
    const possTotal = s.possession[0] + s.possession[1];
    const poss0 = possTotal > 0 ? Math.round((s.possession[0] / possTotal) * 100) : 50;
    const rows = [
      ['Shots', s.shots[0], s.shots[1]],
      ['On target', s.onTarget[0], s.onTarget[1]],
      ['Possession', `${poss0}%`, `${100 - poss0}%`],
    ];
    ctx.font = 'bold 17px system-ui, sans-serif';
    rows.forEach((row, i) => {
      const y = panel.y + 258 + i * 34;
      ctx.fillStyle = '#ffd23e';
      ctx.fillText(String(row[1]), VIEW.w / 2 - 190, y);
      ctx.fillStyle = '#ffffff';
      ctx.fillText(row[0], VIEW.w / 2, y);
      ctx.fillStyle = '#8fd0ff';
      ctx.fillText(String(row[2]), VIEW.w / 2 + 190, y);
    });
    const blink = Math.sin(world.clock * 4) > -0.2;
    if (blink) {
      ctx.font = 'bold 20px system-ui, sans-serif';
      ctx.fillStyle = '#ffd23e';
      ctx.fillText('Press R or click to play again', VIEW.w / 2, panel.y + 368);
    }
  }

  function drawPaused() {
    ctx.fillStyle = 'rgba(4,8,24,0.6)';
    ctx.fillRect(0, 0, VIEW.w, VIEW.h);
    ctx.textAlign = 'center';
    ctx.font = '900 56px system-ui, sans-serif';
    ctx.fillStyle = '#ffffff';
    ctx.fillText('PAUSED', VIEW.w / 2, 330);
    ctx.font = '18px system-ui, sans-serif';
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.fillText('Press P or ENTER to carry on', VIEW.w / 2, 368);
  }

  function draw(world) {
    ctx.save();
    if (world.shake > 0.4) {
      ctx.translate((Math.random() - 0.5) * world.shake, (Math.random() - 0.5) * world.shake);
    }
    drawBackground(world);
    drawPitch();
    drawGoals();
    // Players far from the ball first so the carrier reads on top.
    const sorted = [...world.players].sort(
      (a, b) => dist2(a, world.ball) - dist2(b, world.ball),
    );
    for (const p of sorted) drawPlayer(p, world);
    drawBall(world.ball);
    drawParticles(world);
    drawAim(world);
    drawScoreboard(world);
    if (world.phase === 'play' || world.phase === 'countdown' || world.phase === 'goal') {
      drawHints(world);
    }
    if (world.phase === 'countdown') drawCountdown(world);
    drawBanner(world);
    if (world.phase === 'title') drawTitle(world);
    if (world.phase === 'fulltime') drawFullTime(world);
    if (world.paused) drawPaused();
    ctx.restore();
  }

  function dist2(p, ball) {
    return (p.x - ball.x) ** 2 + (p.y - ball.y) ** 2;
  }

  return { draw };
}
