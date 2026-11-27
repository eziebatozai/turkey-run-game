import { CANVAS, HAZARD_CFG, PALETTE, PHYSICS } from './config.js';

function rectsOverlap(a, b) {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

function expandRect(r, margin) {
  return {
    x: r.x - margin,
    y: r.y - margin,
    w: r.w + margin * 2,
    h: r.h + margin * 2,
  };
}

export class HazardManager {
  constructor() {
    this.reset();
  }

  reset() {
    this.ovens = [];
    this.knives = [];
    this.gravySpills = [];
  }

  ingestSpecs(specs) {
    for (const s of specs) {
      if (s.type === 'oven') {
        const w = s.kind === 'pit' ? 76 : s.kind === 'stove' ? 88 : 102;
        const h = s.kind === 'pit' ? 42 : s.kind === 'stove' ? 92 : 108;
        this.ovens.push({
          kind: s.kind,
          x: s.x,
          y: s.y,
          w,
          h,
          timer: s.phaseOffset || 0,
          phase: 'idle',
          doorAngle: 0,
          heatLevel: 0,
          grazedThisCycle: false,
          soundPlayed: false,
        });
      } else if (s.type === 'chopper') {
        this.knives.push({
          kind: 'chopper',
          x: s.x,
          y: s.y,
          baseY: s.y,
          timer: s.phaseOffset || 0,
          angle: 0,
          glint: 0,
          active: false,
          grazed: false,
        });
      } else if (s.type === 'dropper') {
        this.knives.push({
          kind: 'dropper',
          x: s.x,
          y: s.y,
          startY: s.y,
          vy: 0,
          state: 'hanging',
          timer: 0,
          grazed: false,
        });
      } else if (s.type === 'gravy') {
        this.gravySpills.push({
          x: s.x,
          y: s.y,
          w: s.w || 94,
          h: 14,
        });
      }
    }
  }

  spawnThrownKnife(x, y, dir, audio) {
    this.knives.push({
      kind: 'thrown',
      x,
      y,
      vx: dir * HAZARD_CFG.thrownKnifeSpeed,
      dir,
      warnTimer: HAZARD_CFG.thrownKnifeWarn,
      angle: 0,
      life: 3.4,
      grazed: false,
    });
    audio.playKnifeWhoosh();
  }

  hasActiveOvenAhead(turkeyX, maxDist = 160) {
    for (const o of this.ovens) {
      const dx = o.x - turkeyX;
      if (dx > 0 && dx < maxDist && (o.phase === 'warning' || o.phase === 'erupting')) {
        return true;
      }
    }
    return false;
  }

  getNearestThreatPoint(turkey) {
    let best = null;
    let bestD = 320;
    for (const k of this.knives) {
      const d = Math.hypot(k.x - turkey.x, k.y - (turkey.y - 24));
      if (d < bestD) {
        bestD = d;
        best = { x: k.x, y: k.y };
      }
    }
    if (best) return best;
    for (const o of this.ovens) {
      if (o.phase !== 'idle') {
        const d = Math.hypot(o.x - turkey.x, o.y - 45 - (turkey.y - 24));
        if (d < bestD) {
          bestD = d;
          best = { x: o.x, y: o.y - 45 };
        }
      }
    }
    return best;
  }

  update(dt, turkey, world, particles, audio, onCloseShave) {
    const minX = world.cameraX - 280;
    const cycleTotal = HAZARD_CFG.ovenIdle + HAZARD_CFG.ovenWarn + HAZARD_CFG.ovenErupt;
    const tb = turkey.getHitbox();

    // Update ovens
    for (let i = this.ovens.length - 1; i >= 0; i--) {
      const o = this.ovens[i];
      if (o.x + o.w < minX) {
        this.ovens.splice(i, 1);
        continue;
      }

      o.timer = (o.timer + dt) % cycleTotal;
      if (o.timer < HAZARD_CFG.ovenIdle) {
        o.phase = 'idle';
        o.heatLevel = 0.2;
        o.doorAngle = Math.max(0, o.doorAngle - dt * 4);
        o.grazedThisCycle = false;
        o.soundPlayed = false;
        if (Math.random() < 0.04) {
          particles.spawnSteam(o.x + o.w * 0.5, o.y - o.h - 4, 1);
        }
      } else if (o.timer < HAZARD_CFG.ovenIdle + HAZARD_CFG.ovenWarn) {
        o.phase = 'warning';
        const t = (o.timer - HAZARD_CFG.ovenIdle) / HAZARD_CFG.ovenWarn;
        o.heatLevel = 0.25 + t * 0.75;
        o.doorAngle = Math.sin(t * 24) * 0.08;
        if (Math.random() < 0.16) {
          particles.spawnEmbers(o.x + o.w * 0.35, o.y - o.h * 0.65, 1, -0.4);
        }
      } else {
        o.phase = 'erupting';
        o.heatLevel = 1;
        o.doorAngle = Math.min(1, o.doorAngle + dt * 7);
        if (!o.soundPlayed && Math.abs(o.x - turkey.x) < 520) {
          o.soundPlayed = true;
          audio.playOvenBurst();
        }
        if (Math.random() < 0.45) {
          particles.spawnEmbers(
            o.x + (o.kind === 'pit' ? o.w * 0.5 : 8),
            o.y - (o.kind === 'pit' ? 38 : o.h * 0.55),
            2,
            o.kind === 'pit' ? 0 : -1,
          );
        }

        // Forgiving inset flame hitbox
        const flameBox =
          o.kind === 'pit'
            ? { x: o.x + 14, y: o.y - 102, w: o.w - 28, h: 72 }
            : { x: o.x - 76, y: o.y - o.h + 18, w: 84, h: o.h - 32 };

        if (!turkey.hiding && rectsOverlap(tb, flameBox)) {
          if (turkey.takeDamage(o.x, particles, audio)) {
            particles.spawnCallout(turkey.x, turkey.y - 72, 'TOO HOT!', PALETTE.emberOrange);
          }
        } else if (
          !o.grazedThisCycle &&
          !turkey.hiding &&
          turkey.invulnTimer <= 0 &&
          rectsOverlap(tb, expandRect(flameBox, HAZARD_CFG.grazeMargin))
        ) {
          o.grazedThisCycle = true;
          onCloseShave(turkey.x, turkey.y - 62);
        }
      }
    }

    // Update knives
    for (let i = this.knives.length - 1; i >= 0; i--) {
      const k = this.knives[i];

      if (k.kind === 'thrown') {
        k.life -= dt;
        if (k.warnTimer > 0) {
          k.warnTimer -= dt;
        } else {
          k.x += k.vx * dt;
          k.angle += HAZARD_CFG.knifeSpinSpeed * dt * k.dir;
          if (Math.random() < 0.4) {
            particles.spawnStreak(k.x - k.dir * 16, k.y, 26, PALETTE.glintWhite);
          }
        }
        if (k.life <= 0 || k.x < minX || k.x > world.cameraX + CANVAS.width + 260) {
          this.knives.splice(i, 1);
          continue;
        }

        if (k.warnTimer <= 0 && !turkey.hiding) {
          const hitBox = { x: k.x - 16, y: k.y - 8, w: 32, h: 16 };
          const dashImmune = turkey.dashTimer > 0;
          if (!dashImmune && rectsOverlap(tb, hitBox)) {
            if (turkey.takeDamage(k.x, particles, audio)) {
              particles.spawnCallout(turkey.x, turkey.y - 72, 'YOWCH!', PALETTE.steelLight);
            }
            this.knives.splice(i, 1);
            continue;
          } else if (
            !k.grazed &&
            turkey.invulnTimer <= 0 &&
            rectsOverlap(tb, expandRect(hitBox, HAZARD_CFG.grazeMargin))
          ) {
            k.grazed = true;
            onCloseShave(turkey.x, turkey.y - 58);
          }
        }
      } else if (k.kind === 'chopper') {
        if (k.x < minX - 80) {
          this.knives.splice(i, 1);
          continue;
        }
        k.timer = (k.timer + dt) % HAZARD_CFG.chopCycle;
        const p = k.timer / HAZARD_CFG.chopCycle;
        if (p < 0.45) {
          k.angle = -1.15;
          k.glint = p > 0.25 ? (p - 0.25) / 0.2 : 0;
          k.active = false;
          k.grazed = false;
        } else if (p < 0.62) {
          const t = (p - 0.45) / 0.17;
          k.angle = -1.15 + t * 1.18;
          k.glint = 0;
          k.active = t > 0.35;
        } else if (p < 0.78) {
          k.angle = 0.03;
          k.active = true;
        } else {
          const t = (p - 0.78) / 0.22;
          k.angle = 0.03 - t * 1.18;
          k.active = false;
        }

        if (k.active && !turkey.hiding) {
          const hitBox = { x: k.x - 54, y: k.baseY - 36, w: 54, h: 32 };
          if (turkey.dashTimer <= 0 && rectsOverlap(tb, hitBox)) {
            turkey.takeDamage(k.x, particles, audio);
          } else if (
            !k.grazed &&
            turkey.invulnTimer <= 0 &&
            rectsOverlap(tb, expandRect(hitBox, HAZARD_CFG.grazeMargin))
          ) {
            k.grazed = true;
            onCloseShave(turkey.x, turkey.y - 58);
          }
        }
      } else if (k.kind === 'dropper') {
        if (k.x < minX - 60) {
          this.knives.splice(i, 1);
          continue;
        }
        if (k.state === 'hanging') {
          if (Math.abs(k.x - turkey.x) < HAZARD_CFG.dropTriggerDist) {
            k.state = 'warning';
            k.timer = HAZARD_CFG.dropWarn;
            audio.playKnifeWhoosh(0.65);
          }
        } else if (k.state === 'warning') {
          k.timer -= dt;
          if (k.timer <= 0) {
            k.state = 'falling';
            k.vy = 160;
          }
        } else if (k.state === 'falling') {
          k.vy = Math.min(HAZARD_CFG.dropSpeed, k.vy + 1400 * dt);
          k.y += k.vy * dt;
          if (k.y >= CANVAS.groundY - 10) {
            k.y = CANVAS.groundY - 10;
            k.state = 'stuck';
            particles.addShake(4);
          } else if (!turkey.hiding) {
            const hitBox = { x: k.x - 10, y: k.y - 26, w: 20, h: 36 };
            if (turkey.dashTimer <= 0 && rectsOverlap(tb, hitBox)) {
              turkey.takeDamage(k.x, particles, audio);
            } else if (
              !k.grazed &&
              turkey.invulnTimer <= 0 &&
              rectsOverlap(tb, expandRect(hitBox, HAZARD_CFG.grazeMargin))
            ) {
              k.grazed = true;
              onCloseShave(turkey.x, turkey.y - 58);
            }
          }
        }
      }
    }

    // Update gravy spills
    for (let i = this.gravySpills.length - 1; i >= 0; i--) {
      const g = this.gravySpills[i];
      if (g.x + g.w < minX) {
        this.gravySpills.splice(i, 1);
        continue;
      }
      if (
        turkey.onGround &&
        !turkey.hiding &&
        turkey.dashTimer <= 0 &&
        turkey.x > g.x + 6 &&
        turkey.x < g.x + g.w - 6 &&
        Math.abs(turkey.y - CANVAS.groundY) < 6
      ) {
        turkey.gravySlowTimer = PHYSICS.gravySlowTime;
      }
    }
  }
}
