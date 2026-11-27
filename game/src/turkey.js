import { CANVAS, PALETTE, PHYSICS } from './config.js';

export class Turkey {
  constructor() {
    this.reset(260);
  }

  reset(startX = 260) {
    this.x = startX;
    this.y = CANVAS.groundY;
    this.vx = 0;
    this.vy = 0;
    this.w = 42;
    this.h = 46;
    this.facing = 1;
    this.onGround = true;
    this.coyoteTimer = 0;
    this.flutterActive = false;
    this.flutterFeatherTimer = 0;

    this.hiding = false;
    this.hideCover = null;
    this.hideTimer = 0;

    this.dashTimer = 0;
    this.dashCooldown = 0;
    this.stamina = PHYSICS.staminaMax;

    this.lives = PHYSICS.maxLives;
    this.invulnTimer = 0;
    this.gravySlowTimer = 0;

    this.animTime = 0;
    this.runCycle = 0;
    this.wingPhase = 0;
    this.eyeTargetX = startX + 120;
    this.eyeTargetY = CANVAS.groundY - 40;
    this.dizzy = false;
  }

  getHitbox() {
    const h = this.hiding ? 28 : 38;
    const w = this.hiding ? 32 : 30;
    return {
      x: this.x - w * 0.5,
      y: this.y - h,
      w,
      h,
    };
  }

  findNearbyCover(covers) {
    for (const c of covers) {
      const cx = c.x + c.w * 0.5;
      const dx = Math.abs(this.x - cx);
      const onFloor = Math.abs(this.y - (c.y + c.h)) < 18;
      if (dx <= c.w * 0.55 + 14 && onFloor) {
        return c;
      }
    }
    return null;
  }

  update(dt, input, world, particles, audio, callbacks) {
    this.animTime += dt;
    if (this.invulnTimer > 0) this.invulnTimer = Math.max(0, this.invulnTimer - dt);
    if (this.dashCooldown > 0) this.dashCooldown = Math.max(0, this.dashCooldown - dt);
    if (this.gravySlowTimer > 0) this.gravySlowTimer = Math.max(0, this.gravySlowTimer - dt);

    const nearbyCover = this.findNearbyCover(world.covers);
    const wantsHide = this.onGround && input.isHideHeld(Boolean(nearbyCover));
    const wasHiding = this.hiding;

    if (wantsHide && nearbyCover && this.dashTimer <= 0) {
      this.hiding = true;
      this.hideCover = nearbyCover;
      this.hideTimer += dt;
      const targetX = nearbyCover.x + nearbyCover.w * 0.5;
      this.x += (targetX - this.x) * Math.min(1, dt * 14);
      this.vx = 0;
      this.vy = 0;
      this.stamina = Math.min(
        PHYSICS.staminaMax,
        this.stamina + PHYSICS.hideStaminaRegen * dt,
      );
      if (!wasHiding) {
        audio.playHide();
        particles.spawnFeathers(this.x, this.y - 24, 3, 70, 0);
      }
      return;
    }

    if (wasHiding) {
      this.hiding = false;
      if (callbacks && callbacks.onExitHide) {
        callbacks.onExitHide(this.hideCover, this.hideTimer);
      }
      this.hideCover = null;
      this.hideTimer = 0;
    }

    // Stamina regeneration outside dash
    if (this.dashTimer <= 0) {
      this.stamina = Math.min(
        PHYSICS.staminaMax,
        this.stamina + PHYSICS.staminaRegen * dt,
      );
    }

    const screenX = this.x - world.cameraX;
    const moveAxis = input.getMoveAxis(screenX);
    const slowMult = this.gravySlowTimer > 0 ? PHYSICS.gravySlowFactor : 1;

    // Feather-Dash trigger
    if (
      this.dashTimer <= 0 &&
      this.dashCooldown <= 0 &&
      this.stamina >= PHYSICS.dashCost &&
      input.consumeDashBuffer()
    ) {
      this.stamina -= PHYSICS.dashCost;
      this.dashTimer = PHYSICS.dashDuration;
      this.dashCooldown = PHYSICS.dashCooldown;
      this.facing = moveAxis < -0.25 ? -1 : 1;
      this.vx = this.facing * PHYSICS.dashSpeed;
      if (!this.onGround && this.vy > 0) this.vy *= 0.35;
      particles.spawnFeathers(this.x - this.facing * 12, this.y - 24, 9, 180, -this.facing * 130);
      particles.spawnStreak(this.x - this.facing * 10, this.y - 26, 52, PALETTE.harvestGold);
      particles.spawnCallout(this.x, this.y - 68, 'GOBBLE!', PALETTE.harvestGold);
      audio.playGobble();
    }

    if (this.dashTimer > 0) {
      this.dashTimer = Math.max(0, this.dashTimer - dt);
      this.vx = this.facing * PHYSICS.dashSpeed;
      if (Math.random() < 0.65) {
        particles.spawnStreak(this.x - this.facing * 18, this.y - 24, 44, PALETTE.glintWhite);
      }
    } else {
      const targetVx =
        moveAxis > 0
          ? moveAxis * PHYSICS.forwardBoostSpeed * slowMult
          : moveAxis < 0
            ? moveAxis * PHYSICS.backSpeed * slowMult
            : 0;
      const rate =
        Math.sign(targetVx) !== Math.sign(this.vx) || targetVx === 0
          ? PHYSICS.turnFriction
          : PHYSICS.accel;
      if (this.vx < targetVx) {
        this.vx = Math.min(targetVx, this.vx + rate * dt);
      } else if (this.vx > targetVx) {
        this.vx = Math.max(targetVx, this.vx - rate * dt);
      }
      if (Math.abs(moveAxis) > 0.1) {
        this.facing = moveAxis > 0 ? 1 : -1;
      }
    }

    // Coyote time & buffered jump
    if (this.onGround) {
      this.coyoteTimer = PHYSICS.coyoteTime;
    } else {
      this.coyoteTimer = Math.max(0, this.coyoteTimer - dt);
    }

    if (this.coyoteTimer > 0 && input.consumeJumpBuffer()) {
      this.vy = PHYSICS.jumpVelocity;
      this.onGround = false;
      this.coyoteTimer = 0;
      this.flutterActive = false;
      particles.spawnFeathers(this.x, this.y - 8, 4, 110, -this.vx * 0.25);
      audio.playFlap();
    }

    // Variable jump cut + wing-flutter glide
    const jumpHeld = input.isJumpHeld();
    if (!this.onGround && !jumpHeld && this.vy < -210) {
      this.vy *= 0.86;
    }

    if (!this.onGround && jumpHeld && this.vy > 0) {
      this.flutterActive = true;
      this.vy = Math.min(PHYSICS.flutterFallCap, this.vy + PHYSICS.flutterGravity * dt);
      this.wingPhase += dt * 26;
      this.flutterFeatherTimer += dt;
      if (this.flutterFeatherTimer >= 0.16) {
        this.flutterFeatherTimer = 0;
        particles.spawnFeathers(this.x - this.facing * 8, this.y - 20, 1, 65, -40);
        audio.playFlap(0.55);
      }
    } else {
      this.flutterActive = false;
      this.vy += PHYSICS.gravity * dt;
      this.wingPhase += dt * (this.onGround ? 6 : 12);
    }

    const prevY = this.y;
    this.x += this.vx * dt;
    this.y += this.vy * dt;

    // Keep within scrolling camera bounds
    const leftBound = Math.max(48, world.cameraX + 46);
    if (this.x < leftBound) {
      this.x = leftBound;
      if (this.vx < 0) this.vx = 0;
    }

    // One-way elevated platform landing
    this.onGround = false;
    if (this.vy >= 0) {
      for (const p of world.platforms) {
        const withinX = this.x + 14 > p.x && this.x - 14 < p.x + p.w;
        if (withinX && prevY <= p.y + 8 && this.y >= p.y) {
          this.y = p.y;
          this.vy = 0;
          this.onGround = true;
          break;
        }
      }
    }

    // Ground baseline
    if (this.y >= CANVAS.groundY) {
      this.y = CANVAS.groundY;
      this.vy = 0;
      this.onGround = true;
    }

    if (this.onGround && Math.abs(this.vx) > 20) {
      this.runCycle += dt * (Math.abs(this.vx) / 26);
    }
  }

  takeDamage(sourceX, particles, audio) {
    if (this.invulnTimer > 0) return false;
    this.lives = Math.max(0, this.lives - 1);
    this.invulnTimer = PHYSICS.invulnDuration;
    this.hiding = false;
    this.hideCover = null;
    this.dashTimer = 0;

    const pushDir = this.x >= sourceX ? 1 : -1;
    this.vx = pushDir * 250;
    this.vy = -370;
    this.onGround = false;

    particles.spawnFeathers(this.x, this.y - 26, 12, 220, -pushDir * 80);
    particles.addShake(11);
    particles.triggerHitStop(PHYSICS.hitStopDuration);
    audio.playHit();
    return true;
  }
}
