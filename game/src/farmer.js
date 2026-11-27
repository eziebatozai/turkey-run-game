import { CANVAS, FARMER_CFG, PALETTE, PHYSICS } from './config.js';

export class Farmer {
  constructor() {
    this.reset(72);
  }

  reset(startX = 72) {
    this.x = startX;
    this.y = CANVAS.groundY;
    this.vx = 0;
    this.vy = 0;
    this.onGround = true;
    this.facing = 1;

    this.state = 'chasing';
    this.stateTimer = 0;
    this.searchAngle = 0;
    this.suspicion = 0;
    this.lungeWindup = 0;
    this.lungeDir = 1;
    this.throwCooldown = 3.2;
    this.animTime = 0;
    this.runCycle = 0;
    this.chefMode = false;
    this.alertBadge = null;
    this.alertTimer = 0;
  }

  getHitbox() {
    return {
      x: this.x - 24,
      y: this.y - 78,
      w: 48,
      h: 74,
    };
  }

  getLanternBeamDir() {
    return Math.sin(this.searchAngle) >= 0 ? 1 : -1;
  }

  isBeamOnTurkey(turkey) {
    if (this.state !== 'searching') return false;
    const sweepX = this.x + Math.sin(this.searchAngle) * 145;
    return Math.abs(turkey.x - sweepX) < 72 && Math.abs(turkey.y - this.y) < 90;
  }

  triggerBaffled(particles, calloutText = null) {
    this.state = 'baffled';
    this.stateTimer = FARMER_CFG.baffledDuration;
    this.suspicion = 0;
    this.alertBadge = '?';
    this.alertTimer = 1.0;
    this.vx = 0;
    if (calloutText) {
      particles.spawnCallout(this.x, this.y - 102, calloutText, PALETTE.mint);
    }
  }

  update(dt, turkey, world, hazards, particles, audio) {
    this.animTime += dt;
    this.chefMode = world.stageIndex >= 2;
    if (this.alertTimer > 0) {
      this.alertTimer = Math.max(0, this.alertTimer - dt);
      if (this.alertTimer === 0) this.alertBadge = null;
    }

    const dx = turkey.x - this.x;
    const dist = Math.abs(dx);
    const stageSpeed = FARMER_CFG.chaseSpeedBase + world.stageIndex * FARMER_CFG.chaseSpeedStageStep + world.lap * 14;

    if (this.state === 'baffled') {
      this.stateTimer -= dt;
      this.vx *= 1 - Math.min(1, dt * 8);
      if (this.stateTimer <= 0) {
        this.state = 'chasing';
        this.alertBadge = null;
      }
    } else if (this.state === 'searching') {
      this.stateTimer -= dt;
      this.searchAngle += dt * 2.55;
      this.facing = this.getLanternBeamDir();
      this.alertBadge = '?';
      this.alertTimer = 0.25;

      if (!turkey.hiding) {
        if (dist < 140) {
          this._startLunge(dx >= 0 ? 1 : -1, particles, audio);
        } else {
          this.state = 'chasing';
          this.suspicion = 0;
        }
      } else {
        const beamHits = this.isBeamOnTurkey(turkey);
        if (beamHits) {
          this.suspicion = Math.min(1, this.suspicion + FARMER_CFG.suspicionFillRate * dt);
        } else {
          this.suspicion = Math.max(0, this.suspicion - FARMER_CFG.suspicionDecayRate * dt);
        }

        if (this.suspicion >= 1) {
          particles.spawnCallout(turkey.x, turkey.y - 76, 'SPOTTED!', PALETTE.flameRed);
          this._startLunge(dx >= 0 ? 1 : -1, particles, audio);
          turkey.hiding = false;
        } else if (this.stateTimer <= 0) {
          this.state = 'chasing';
          this.suspicion = 0;
        }
      }
    } else if (this.state === 'lunging') {
      if (this.lungeWindup > 0) {
        this.lungeWindup -= dt;
        this.vx = 0;
        this.facing = this.lungeDir;
        this.alertBadge = '!';
        this.alertTimer = 0.3;
      } else {
        this.stateTimer -= dt;
        this.vx = this.lungeDir * FARMER_CFG.lungeSpeed;
        if (this.stateTimer <= 0) {
          this.triggerBaffled(particles);
        }
      }
    } else {
      // Chasing state
      if (turkey.hiding && dist > 72 && dist < 340) {
        this.state = 'searching';
        this.stateTimer = FARMER_CFG.searchDuration;
        this.searchAngle = dx >= 0 ? -0.9 : 0.9;
        this.suspicion = 0.15;
        this.vx = 0;
        this.alertBadge = '?';
        this.alertTimer = 1.2;
      } else {
        this.facing = dx >= -10 ? 1 : -1;
        const desiredSpeed =
          dx > FARMER_CFG.maxOffset
            ? stageSpeed + Math.min(190, (dx - FARMER_CFG.maxOffset) * 1.35)
            : dx < FARMER_CFG.minOffset && dx > 0
              ? stageSpeed * 0.92
              : stageSpeed;

        const targetVx = this.facing * desiredSpeed;
        this.vx += (targetVx - this.vx) * Math.min(1, dt * 6.5);

        // Vault low obstacles playfully
        if (this.onGround && Math.abs(this.vx) > 120) {
          for (const c of world.covers) {
            const ahead = (c.x - this.x) * this.facing;
            if (ahead > 12 && ahead < 52) {
              this.vy = -440;
              this.onGround = false;
              break;
            }
          }
        }

        // Cornering lunge condition when Barnaby slows, retreats near farmer, or stalls by oven
        const nearEruptingOven = hazards.hasActiveOvenAhead(turkey.x, 150);
        const cornered =
          !turkey.hiding &&
          dist < 148 &&
          (turkey.gravySlowTimer > 0 || turkey.vx < 60 || nearEruptingOven);
        if (cornered && this.onGround) {
          this._startLunge(dx >= 0 ? 1 : -1, particles, audio);
        }

        // Periodic spinning carving knife throw
        this.throwCooldown -= dt;
        if (
          this.throwCooldown <= 0 &&
          !turkey.hiding &&
          dx > 165 &&
          dx < 520 &&
          this.x > world.cameraX - 40
        ) {
          const interval = FARMER_CFG.throwIntervalStage[Math.min(2, world.stageIndex)];
          this.throwCooldown = Math.max(1.8, interval - world.lap * 0.25);
          const throwY = Math.max(
            CANVAS.hudHeight + 70,
            Math.min(CANVAS.groundY - 36, turkey.y - 34),
          );
          hazards.spawnThrownKnife(this.x + 28, throwY, 1, audio);
          this.alertBadge = '!';
          this.alertTimer = 0.65;
        }
      }
    }

    // Physics integration
    this.vy += PHYSICS.gravity * dt;
    this.x += this.vx * dt;
    this.y += this.vy * dt;

    if (this.y >= CANVAS.groundY) {
      this.y = CANVAS.groundY;
      this.vy = 0;
      this.onGround = true;
    }

    // Never fall too far behind camera so chase remains visually intense
    const minVisibleX = world.cameraX - 90;
    if (this.x < minVisibleX && this.state === 'chasing') {
      this.x = minVisibleX;
    }

    if (this.onGround && Math.abs(this.vx) > 25) {
      this.runCycle += dt * (Math.abs(this.vx) / 34);
    }

    // Direct grab collision check
    if (turkey.invulnTimer <= 0 && !turkey.hiding && this.state !== 'baffled') {
      const fb = this.getHitbox();
      const tb = turkey.getHitbox();
      const overlap =
        fb.x < tb.x + tb.w &&
        fb.x + fb.w > tb.x &&
        fb.y < tb.y + tb.h &&
        fb.y + fb.h > tb.y;
      if (overlap) {
        if (turkey.takeDamage(this.x, particles, audio)) {
          particles.spawnCallout(this.x, this.y - 98, 'GOTCHA!', PALETTE.flameRed);
          this.triggerBaffled(particles);
          this.x -= 28;
        }
      }
    }
  }

  _startLunge(dir, particles, audio) {
    this.state = 'lunging';
    this.lungeDir = dir;
    this.lungeWindup = FARMER_CFG.lungeWindup;
    this.stateTimer = FARMER_CFG.lungeDuration;
    this.suspicion = 0;
    this.alertBadge = '!';
    this.alertTimer = 0.9;
    audio.playFarmerAlert();
  }
}
