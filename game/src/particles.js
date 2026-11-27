import { PALETTE } from './config.js';

const FEATHER_COLORS = [
  PALETTE.turkeyBronze,
  PALETTE.harvestGold,
  PALETTE.pumpkin,
  PALETTE.crimson,
  PALETTE.turkeyCream,
];

const LEAF_COLORS = [
  PALETTE.pumpkin,
  PALETTE.harvestGold,
  PALETTE.sienna,
  PALETTE.crimson,
];

export class ParticleSystem {
  constructor() {
    this.particles = [];
    this.callouts = [];
    this.maxParticles = 190;
    this.shake = 0;
    this.hitStop = 0;
    this.time = 0;
  }

  reset() {
    this.particles.length = 0;
    this.callouts.length = 0;
    this.shake = 0;
    this.hitStop = 0;
  }

  _push(p) {
    if (this.particles.length >= this.maxParticles) {
      this.particles.shift();
    }
    this.particles.push(p);
  }

  spawnFeathers(x, y, count = 6, spreadVx = 160, baseVx = -60) {
    for (let i = 0; i < count; i++) {
      const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.8;
      this._push({
        kind: 'feather',
        x: x + (Math.random() - 0.5) * 20,
        y: y + (Math.random() - 0.5) * 18,
        vx: baseVx + Math.cos(angle) * spreadVx * (0.5 + Math.random() * 0.7),
        vy: -90 - Math.random() * 140,
        rot: Math.random() * Math.PI * 2,
        vrot: (Math.random() - 0.5) * 9,
        size: 8 + Math.random() * 6,
        color: FEATHER_COLORS[i % FEATHER_COLORS.length],
        life: 0.75 + Math.random() * 0.55,
        maxLife: 1.3,
        flutterPhase: Math.random() * 6.28,
      });
    }
  }

  spawnLeaf(x, y, screenSpace = false) {
    this._push({
      kind: 'leaf',
      screenSpace,
      x,
      y,
      vx: -35 - Math.random() * 45,
      vy: 30 + Math.random() * 32,
      rot: Math.random() * Math.PI * 2,
      vrot: (Math.random() - 0.5) * 3.5,
      size: 7 + Math.random() * 6,
      color: LEAF_COLORS[Math.floor(Math.random() * LEAF_COLORS.length)],
      life: 4.5 + Math.random() * 2.5,
      maxLife: 7.0,
      flutterPhase: Math.random() * 6.28,
    });
  }

  spawnEmbers(x, y, count = 4, dirX = -1) {
    for (let i = 0; i < count; i++) {
      this._push({
        kind: 'ember',
        x: x + (Math.random() - 0.5) * 26,
        y: y + (Math.random() - 0.5) * 22,
        vx: dirX * (60 + Math.random() * 140) + (Math.random() - 0.5) * 50,
        vy: -60 - Math.random() * 130,
        size: 2.5 + Math.random() * 4,
        color: Math.random() > 0.45 ? PALETTE.emberYellow : PALETTE.emberOrange,
        life: 0.45 + Math.random() * 0.45,
        maxLife: 0.9,
      });
    }
  }

  spawnSteam(x, y, count = 1) {
    for (let i = 0; i < count; i++) {
      this._push({
        kind: 'steam',
        x: x + (Math.random() - 0.5) * 16,
        y,
        vx: -18 + (Math.random() - 0.5) * 26,
        vy: -42 - Math.random() * 35,
        size: 9 + Math.random() * 8,
        color: PALETTE.parchment,
        life: 0.8 + Math.random() * 0.5,
        maxLife: 1.3,
      });
    }
  }

  spawnStreak(x, y, len = 38, color = PALETTE.glintWhite) {
    this._push({
      kind: 'streak',
      x,
      y: y + (Math.random() - 0.5) * 26,
      vx: -260 - Math.random() * 140,
      vy: (Math.random() - 0.5) * 20,
      size: len,
      color,
      life: 0.18 + Math.random() * 0.12,
      maxLife: 0.3,
    });
  }

  spawnSparkles(x, y, color = PALETTE.harvestGold, count = 6) {
    for (let i = 0; i < count; i++) {
      const a = (Math.PI * 2 * i) / count;
      this._push({
        kind: 'spark',
        x,
        y,
        vx: Math.cos(a) * (70 + Math.random() * 60),
        vy: Math.sin(a) * (70 + Math.random() * 60) - 30,
        size: 4 + Math.random() * 3,
        color,
        life: 0.35 + Math.random() * 0.2,
        maxLife: 0.55,
      });
    }
  }

  spawnCallout(x, y, text, color = PALETTE.harvestGold) {
    if (this.callouts.length > 10) this.callouts.shift();
    this.callouts.push({
      x,
      y,
      text,
      color,
      age: 0,
      duration: 1.15,
    });
  }

  addShake(amount) {
    this.shake = Math.min(18, Math.max(this.shake, amount));
  }

  triggerHitStop(duration) {
    this.hitStop = Math.max(this.hitStop, duration);
  }

  getShakeOffset() {
    if (this.shake <= 0.2) return { x: 0, y: 0 };
    return {
      x: (Math.sin(this.time * 67) * 0.7 + Math.cos(this.time * 113) * 0.3) * this.shake,
      y: (Math.cos(this.time * 79) * 0.7 + Math.sin(this.time * 97) * 0.3) * this.shake,
    };
  }

  update(dt) {
    this.time += dt;
    this.shake = Math.max(0, this.shake - dt * 36);

    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.particles.splice(i, 1);
        continue;
      }
      if (p.kind === 'feather') {
        p.flutterPhase += dt * 7;
        p.vx *= 1 - dt * 1.8;
        p.vy += 260 * dt;
        p.vy = Math.min(p.vy, 75);
        p.x += (p.vx + Math.sin(p.flutterPhase) * 42) * dt;
        p.y += p.vy * dt;
        p.rot += p.vrot * dt;
      } else if (p.kind === 'leaf') {
        p.flutterPhase += dt * 3.4;
        p.x += (p.vx + Math.sin(p.flutterPhase) * 28) * dt;
        p.y += p.vy * dt;
        p.rot += p.vrot * dt;
      } else if (p.kind === 'ember') {
        p.vy -= 45 * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
      } else if (p.kind === 'steam') {
        p.size += dt * 14;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
      } else {
        p.x += p.vx * dt;
        p.y += p.vy * dt;
      }
    }

    for (let i = this.callouts.length - 1; i >= 0; i--) {
      const c = this.callouts[i];
      c.age += dt;
      c.y -= 36 * dt;
      if (c.age >= c.duration) {
        this.callouts.splice(i, 1);
      }
    }
  }
}
