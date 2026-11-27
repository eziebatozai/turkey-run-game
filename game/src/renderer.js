import { CANVAS, PALETTE, WORLD } from './config.js';

function roundRectPath(ctx, x, y, w, h, r) {
  const rad = Math.min(r, w * 0.5, h * 0.5);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.lineTo(x + w - rad, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
  ctx.lineTo(x + w, y + h - rad);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
  ctx.lineTo(x + rad, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
  ctx.lineTo(x, y + rad);
  ctx.quadraticCurveTo(x, y, x + rad, y);
  ctx.closePath();
}

export class Renderer {
  constructor() {
    this.time = 0;
  }

  renderWorld(ctx, world, turkey, farmer, hazards, particles, dt = 0) {
    this.time += dt;
    const shake = particles.getShakeOffset();
    const camX = world.cameraX;
    const blend = world.getStageBlend(turkey.x);

    ctx.save();
    ctx.translate(shake.x, shake.y);

    // Stage backdrops with smooth crossfade
    this._drawStageBackdrop(ctx, blend.from, camX, 1);
    if (blend.to !== blend.from && blend.t > 0) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, Math.min(1, blend.t));
      this._drawStageBackdrop(ctx, blend.to, camX, 1);
      ctx.restore();
    }

    // Freedom Window & Meadow at 1200m
    if (!world.endless && world.goalX - camX < CANVAS.width + 240) {
      this._drawFreedomGoal(ctx, world.goalX - camX);
    }

    // Ground floor styled for current stage
    this._drawGround(ctx, world.stageIndex, camX);

    // Gravy spills on floor
    for (const g of hazards.gravySpills) {
      this._drawGravySpill(ctx, g.x - camX, g.y, g.w);
    }

    // Platforms
    for (const p of world.platforms) {
      if (p.x + p.w < camX - 40 || p.x > camX + CANVAS.width + 40) continue;
      this._drawPlatform(ctx, p, camX);
    }

    // Back layer of hiding covers (turkey draws tucked behind front lip when hiding)
    for (const c of world.covers) {
      if (c.x + c.w < camX - 40 || c.x > camX + CANVAS.width + 40) continue;
      this._drawCover(ctx, c, camX, turkey.hiding && turkey.hideCover === c);
    }

    // Roasting ovens
    for (const o of hazards.ovens) {
      if (o.x + o.w < camX - 120 || o.x > camX + CANVAS.width + 120) continue;
      this._drawOven(ctx, o, camX);
    }

    // Collectibles
    for (const item of world.collectibles) {
      if (item.collected) continue;
      const sx = item.x - camX;
      if (sx < -30 || sx > CANVAS.width + 30) continue;
      this._drawCollectible(ctx, item, sx);
    }

    // Farmer lantern sight cone behind characters
    if (farmer.state === 'searching') {
      this._drawLanternCone(ctx, farmer, camX);
    }

    // Barnaby the Turkey
    this.drawTurkey(
      ctx,
      turkey.x - camX,
      turkey.y,
      turkey,
      false,
    );

    // Farmer Bramble
    this.drawFarmer(
      ctx,
      farmer.x - camX,
      farmer.y,
      farmer,
    );

    // Carving knives
    for (const k of hazards.knives) {
      this._drawKnife(ctx, k, camX);
    }

    // World-space particles & comic callouts
    this._drawParticles(ctx, particles, camX, false);
    this._drawCallouts(ctx, particles, camX);

    // Subtle warm sunlight overlay
    const warmth = ctx.createLinearGradient(0, 0, 0, CANVAS.height);
    warmth.addColorStop(0, 'rgba(255, 214, 130, 0.08)');
    warmth.addColorStop(1, 'rgba(42, 23, 16, 0.06)');
    ctx.fillStyle = warmth;
    ctx.fillRect(0, 0, CANVAS.width, CANVAS.height);

    ctx.restore();

    // Screen-space particles (drifting leaves)
    this._drawParticles(ctx, particles, camX, true);
  }

  renderTitleDiorama(ctx, t, particles) {
    this.time = t;
    const camX = t * 42;

    // Golden-hour farmyard sky transitioning toward warm kitchen glow on right
    this._drawFarmyardBackdrop(ctx, camX);

    // Subtle warm kitchen brickwork archway framing far right
    ctx.save();
    ctx.fillStyle = PALETTE.terracotta;
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 3.5;
    ctx.fillRect(735, 195, 225, 320);
    ctx.strokeRect(735, 195, 225, 320);
    // Warm brick accent lines
    ctx.fillStyle = PALETTE.sienna;
    for (let r = 0; r < 6; r++) {
      for (let c = 0; c < 4; c++) {
        const bx = 746 + c * 52 + (r % 2) * 22;
        const by = 212 + r * 46;
        ctx.fillRect(bx, by, 38, 20);
      }
    }
    // Roof awning above brick section
    ctx.fillStyle = PALETTE.barnWood;
    ctx.beginPath();
    ctx.moveTo(718, 205);
    ctx.lineTo(960, 178);
    ctx.lineTo(960, 212);
    ctx.lineTo(724, 222);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    this._drawGround(ctx, 0, camX);

    // Hay bale & pumpkins in foreground
    this._drawCover(ctx, { x: 45, y: CANVAS.groundY - 56, w: 82, h: 56, kind: 'hay' }, 0, false);

    // Roaring brick-and-iron cast oven on the right
    const dioramaOven = {
      kind: 'brickOven',
      x: 785,
      y: CANVAS.groundY,
      w: 112,
      h: 118,
      phase: 'erupting',
      heatLevel: 1,
      doorAngle: 0.95,
      timer: 3.2,
    };
    this._drawOven(ctx, dioramaOven, 0);

    // Farmer Bramble charging from the left with carving knife
    const dioramaFarmer = {
      x: 205,
      y: CANVAS.groundY,
      vx: 310,
      facing: 1,
      state: 'chasing',
      chefMode: false,
      runCycle: t * 9.5,
      animTime: t,
      lungeWindup: 0,
      alertBadge: '!',
      alertTimer: 1,
      suspicion: 0,
    };
    this.drawFarmer(ctx, dioramaFarmer.x, dioramaFarmer.y, dioramaFarmer);

    // Barnaby leaping dynamically center-left glancing back in alarm
    const jumpArc = Math.abs(Math.sin(t * 3.1)) * 52;
    const dioramaTurkey = {
      x: 455,
      y: CANVAS.groundY - 38 - jumpArc,
      vx: 360,
      vy: -120,
      facing: 1,
      onGround: false,
      flutterActive: true,
      hiding: false,
      dashTimer: 0.14,
      invulnTimer: 0,
      animTime: t,
      runCycle: t * 14,
      wingPhase: t * 18,
      eyeTargetX: 205,
      eyeTargetY: CANVAS.groundY - 60,
      dizzy: false,
    };
    this.drawTurkey(ctx, dioramaTurkey.x, dioramaTurkey.y, dioramaTurkey, false);

    // Overhead arcing spinning carving knife
    const knifeX = 612 + Math.sin(t * 2.2) * 28;
    const knifeY = 296 - Math.cos(t * 2.2) * 18;
    this._drawKnife(
      ctx,
      {
        kind: 'thrown',
        x: knifeX,
        y: knifeY,
        dir: -1,
        warnTimer: 0,
        angle: t * 11,
      },
      0,
    );

    // Floating golden corn collectibles
    for (let i = 0; i < 3; i++) {
      this._drawCollectible(
        ctx,
        { kind: 'corn', bobPhase: i * 0.9, y: 360 - i * 16 },
        535 + i * 44,
      );
    }

    this._drawParticles(ctx, particles, 0, false);
    this._drawParticles(ctx, particles, 0, true);
  }

  renderFreedomMeadowBackdrop(ctx, t, particles) {
    this.time = t;
    // Sunlit golden Freedom Meadow outside the open farmhouse kitchen window
    const sky = ctx.createLinearGradient(0, 0, 0, CANVAS.height);
    sky.addColorStop(0, '#F7B766');
    sky.addColorStop(0.5, '#FCE29B');
    sky.addColorStop(1, '#FFF4DC');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, CANVAS.width, CANVAS.height);

    // Sun rays
    ctx.save();
    ctx.fillStyle = 'rgba(255, 244, 200, 0.45)';
    ctx.beginPath();
    ctx.arc(760, 125, 76, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Rolling emerald & gold meadow hills
    ctx.fillStyle = '#6DBB6B';
    ctx.beginPath();
    ctx.moveTo(0, 420);
    ctx.quadraticCurveTo(240, 325, 480, 388);
    ctx.quadraticCurveTo(720, 440, 960, 345);
    ctx.lineTo(960, 600);
    ctx.lineTo(0, 600);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = PALETTE.emerald;
    ctx.beginPath();
    ctx.moveTo(0, 470);
    ctx.quadraticCurveTo(310, 415, 620, 468);
    ctx.quadraticCurveTo(810, 495, 960, 435);
    ctx.lineTo(960, 600);
    ctx.lineTo(0, 600);
    ctx.closePath();
    ctx.fill();

    // Kitchen wall & open window frame on left edge
    ctx.fillStyle = PALETTE.terracotta;
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 4;
    ctx.fillRect(0, 0, 118, 600);
    ctx.strokeRect(-4, -4, 122, 608);

    // Wooden fence silhouette on right
    ctx.fillStyle = PALETTE.barnWood;
    for (let x = 140; x < 950; x += 92) {
      ctx.fillRect(x, 455, 14, 72);
      ctx.strokeRect(x, 455, 14, 72);
    }
    ctx.fillRect(120, 474, 840, 12);
    ctx.strokeRect(120, 474, 840, 12);

    this._drawParticles(ctx, particles, 0, true);
  }

  _drawStageBackdrop(ctx, stageIndex, camX) {
    if (stageIndex === 0) {
      this._drawFarmyardBackdrop(ctx, camX);
    } else if (stageIndex === 1) {
      this._drawBarnBackdrop(ctx, camX);
    } else {
      this._drawKitchenBackdrop(ctx, camX);
    }
  }

  _drawFarmyardBackdrop(ctx, camX) {
    const sky = ctx.createLinearGradient(0, 0, 0, CANVAS.groundY);
    sky.addColorStop(0, PALETTE.skyTop);
    sky.addColorStop(0.55, PALETTE.skyApricot);
    sky.addColorStop(1, PALETTE.harvestGold);
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, CANVAS.width, CANVAS.height);

    // Warm autumn sun
    ctx.fillStyle = '#FFF1B8';
    ctx.beginPath();
    ctx.arc(730, 145, 58, 0, Math.PI * 2);
    ctx.fill();

    // Soft clouds
    ctx.fillStyle = 'rgba(255, 244, 220, 0.55)';
    for (let i = 0; i < 4; i++) {
      const cx = ((i * 290 - camX * 0.08) % 1160 + 1160) % 1160 - 100;
      const cy = 105 + (i % 2) * 38;
      ctx.beginPath();
      ctx.ellipse(cx, cy, 56, 18, 0, 0, Math.PI * 2);
      ctx.ellipse(cx + 34, cy - 8, 36, 16, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // Far autumn hills
    ctx.fillStyle = '#D97B38';
    ctx.beginPath();
    ctx.moveTo(0, CANVAS.groundY);
    for (let x = 0; x <= CANVAS.width + 80; x += 80) {
      const worldSample = x + camX * 0.16;
      const h = Math.sin(worldSample * 0.0042) * 42 + Math.cos(worldSample * 0.009) * 18;
      ctx.lineTo(x, 352 + h);
    }
    ctx.lineTo(CANVAS.width, CANVAS.groundY);
    ctx.closePath();
    ctx.fill();

    // Mid-ground barns & autumn trees
    const barnSpacing = 540;
    const startIdx = Math.floor((camX * 0.32 - 200) / barnSpacing);
    for (let i = startIdx; i <= startIdx + 3; i++) {
      const bx = i * barnSpacing - camX * 0.32 + 120;
      this._drawDistantBarn(ctx, bx, 392);
      this._drawAutumnTree(ctx, bx + 225, 418, 1.0);
      this._drawAutumnTree(ctx, bx - 120, 424, 0.85);
    }

    // Foreground rolling meadow slope
    ctx.fillStyle = '#C9662A';
    ctx.beginPath();
    ctx.moveTo(0, CANVAS.groundY);
    for (let x = 0; x <= CANVAS.width + 60; x += 60) {
      const ws = x + camX * 0.45;
      ctx.lineTo(x, 444 + Math.sin(ws * 0.007) * 16);
    }
    ctx.lineTo(CANVAS.width, CANVAS.groundY);
    ctx.closePath();
    ctx.fill();

    // Split-rail wooden fence & decorative pumpkins
    const fenceStep = 135;
    const fStart = Math.floor((camX * 0.65 - 140) / fenceStep);
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 2.5;
    ctx.fillStyle = PALETTE.barnWood;
    ctx.fillRect(0, 466, CANVAS.width, 9);
    ctx.fillRect(0, 486, CANVAS.width, 9);
    for (let i = fStart; i <= fStart + 10; i++) {
      const fx = i * fenceStep - camX * 0.65;
      ctx.fillStyle = PALETTE.barnWood;
      ctx.fillRect(fx, 446, 12, 66);
      ctx.strokeRect(fx, 446, 12, 66);
      if (i % 2 === 0) {
        this._drawMiniPumpkin(ctx, fx + 48, 502, 16);
      }
    }
  }

  _drawDistantBarn(ctx, x, baseY) {
    ctx.save();
    ctx.fillStyle = PALETTE.crimson;
    ctx.strokeStyle = PALETTE.inkSoft;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(x - 56, baseY);
    ctx.lineTo(x - 56, baseY - 66);
    ctx.lineTo(x - 36, baseY - 102);
    ctx.lineTo(x, baseY - 118);
    ctx.lineTo(x + 36, baseY - 102);
    ctx.lineTo(x + 56, baseY - 66);
    ctx.lineTo(x + 56, baseY);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // White X barn door trim
    ctx.strokeStyle = PALETTE.parchment;
    ctx.lineWidth = 3;
    ctx.strokeRect(x - 20, baseY - 46, 40, 46);
    ctx.beginPath();
    ctx.moveTo(x - 20, baseY - 46);
    ctx.lineTo(x + 20, baseY);
    ctx.moveTo(x + 20, baseY - 46);
    ctx.lineTo(x - 20, baseY);
    ctx.stroke();

    // Hayloft window
    ctx.fillStyle = PALETTE.harvestGold;
    ctx.fillRect(x - 11, baseY - 86, 22, 20);
    ctx.restore();
  }

  _drawAutumnTree(ctx, x, baseY, scale = 1) {
    ctx.save();
    ctx.translate(x, baseY);
    ctx.scale(scale, scale);
    ctx.fillStyle = PALETTE.barnWoodDark;
    ctx.fillRect(-8, -48, 16, 48);
    ctx.fillStyle = PALETTE.sienna;
    ctx.beginPath();
    ctx.arc(0, -68, 34, 0, Math.PI * 2);
    ctx.arc(-22, -52, 24, 0, Math.PI * 2);
    ctx.arc(24, -52, 24, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = PALETTE.pumpkin;
    ctx.beginPath();
    ctx.arc(-6, -74, 22, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  _drawMiniPumpkin(ctx, x, y, r) {
    ctx.save();
    ctx.fillStyle = PALETTE.pumpkin;
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.ellipse(x, y, r * 1.15, r * 0.85, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = PALETTE.emeraldDark;
    ctx.fillRect(x - 2.5, y - r * 1.15, 5, 7);
    ctx.restore();
  }

  _drawBarnBackdrop(ctx, camX) {
    // Warm timber interior
    const wall = ctx.createLinearGradient(0, 0, 0, CANVAS.groundY);
    wall.addColorStop(0, '#442014');
    wall.addColorStop(0.5, '#66321F');
    wall.addColorStop(1, '#522617');
    ctx.fillStyle = wall;
    ctx.fillRect(0, 0, CANVAS.width, CANVAS.height);

    // Vertical wood slats
    const plankStep = 72;
    const pStart = Math.floor((camX * 0.35 - 80) / plankStep);
    ctx.strokeStyle = 'rgba(42, 23, 16, 0.45)';
    ctx.lineWidth = 2;
    for (let i = pStart; i <= pStart + 16; i++) {
      const px = i * plankStep - camX * 0.35;
      ctx.beginPath();
      ctx.moveTo(px, 0);
      ctx.lineTo(px, CANVAS.groundY);
      ctx.stroke();
    }

    // Slatted loft sunbeams & glowing lanterns
    const beamStep = 320;
    const bStart = Math.floor((camX * 0.45 - 200) / beamStep);
    for (let i = bStart; i <= bStart + 5; i++) {
      const bx = i * beamStep - camX * 0.45 + 90;

      // Diagonal sunbeam
      ctx.fillStyle = 'rgba(244, 201, 93, 0.14)';
      ctx.beginPath();
      ctx.moveTo(bx - 18, 66);
      ctx.lineTo(bx + 54, 66);
      ctx.lineTo(bx + 150, CANVAS.groundY);
      ctx.lineTo(bx + 48, CANVAS.groundY);
      ctx.closePath();
      ctx.fill();

      // Heavy timber beam column
      ctx.fillStyle = PALETTE.barnWoodDark;
      ctx.strokeStyle = PALETTE.ink;
      ctx.lineWidth = 3;
      ctx.fillRect(bx - 42, 66, 30, CANVAS.groundY - 66);
      ctx.strokeRect(bx - 42, 66, 30, CANVAS.groundY - 66);

      // Hanging brass lantern
      const lx = bx + 110;
      const ly = 132;
      const glow = ctx.createRadialGradient(lx, ly, 6, lx, ly, 92);
      glow.addColorStop(0, 'rgba(255, 224, 112, 0.52)');
      glow.addColorStop(1, 'rgba(255, 190, 70, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(lx, ly, 92, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = PALETTE.ink;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(lx, 66);
      ctx.lineTo(lx, ly - 16);
      ctx.stroke();
      ctx.fillStyle = PALETTE.emberYellow;
      ctx.fillRect(lx - 10, ly - 14, 20, 24);
      ctx.strokeRect(lx - 10, ly - 14, 20, 24);

      // Hanging dried garlic / corn braid
      ctx.fillStyle = PALETTE.parchmentDark;
      for (let g = 0; g < 3; g++) {
        ctx.beginPath();
        ctx.arc(bx + 42, 116 + g * 14, 8 - g, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
    }

    // Top cross rafter
    ctx.fillStyle = PALETTE.barnWoodDark;
    ctx.fillRect(0, 66, CANVAS.width, 20);
  }

  _drawKitchenBackdrop(ctx, camX) {
    // Cozy warm farmhouse kitchen wall
    const wall = ctx.createLinearGradient(0, 0, 0, CANVAS.groundY);
    wall.addColorStop(0, '#F5DEC0');
    wall.addColorStop(0.65, '#E9C598');
    wall.addColorStop(1, '#D39F6E');
    ctx.fillStyle = wall;
    ctx.fillRect(0, 0, CANVAS.width, CANVAS.height);

    // Lower terracotta wainscot paneling & brick arch bays
    const bayStep = 340;
    const bStart = Math.floor((camX * 0.42 - 180) / bayStep);
    for (let i = bStart; i <= bStart + 4; i++) {
      const bx = i * bayStep - camX * 0.42 + 60;

      // Brick archway
      ctx.fillStyle = '#C96D4B';
      ctx.strokeStyle = PALETTE.inkSoft;
      ctx.lineWidth = 3;
      roundRectPath(ctx, bx, 148, 172, 240, 86);
      ctx.fill();
      ctx.stroke();

      // Sunlit kitchen window inside alternating arches
      if (i % 2 === 0) {
        ctx.fillStyle = '#FFE7A3';
        ctx.fillRect(bx + 36, 186, 100, 106);
        ctx.strokeRect(bx + 36, 186, 100, 106);
        ctx.beginPath();
        ctx.moveTo(bx + 86, 186);
        ctx.lineTo(bx + 86, 292);
        ctx.moveTo(bx + 36, 239);
        ctx.lineTo(bx + 136, 239);
        ctx.stroke();

        // Warm diagonal window sun shaft
        ctx.fillStyle = 'rgba(255, 240, 175, 0.22)';
        ctx.beginPath();
        ctx.moveTo(bx + 36, 292);
        ctx.lineTo(bx + 136, 292);
        ctx.lineTo(bx + 225, CANVAS.groundY);
        ctx.lineTo(bx + 92, CANVAS.groundY);
        ctx.closePath();
        ctx.fill();
      } else {
        // Wooden spice cabinet silhouette
        ctx.fillStyle = PALETTE.barnWood;
        ctx.fillRect(bx + 26, 200, 120, 125);
        ctx.strokeRect(bx + 26, 200, 120, 125);
        ctx.fillStyle = PALETTE.copper;
        ctx.fillRect(bx + 42, 224, 34, 24);
        ctx.fillRect(bx + 94, 224, 34, 24);
      }

      // Hanging gleaming copper skillets & pots rack
      const rx = bx + 195;
      ctx.strokeStyle = PALETTE.ink;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(rx - 35, 114);
      ctx.lineTo(rx + 85, 114);
      ctx.stroke();

      for (let p = 0; p < 2; p++) {
        const px = rx + p * 54;
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(px, 114);
        ctx.lineTo(px, 146);
        ctx.stroke();
        ctx.fillStyle = PALETTE.copper;
        ctx.beginPath();
        ctx.arc(px, 166, 21 - p * 3, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = PALETTE.copperBright;
        ctx.beginPath();
        ctx.arc(px - 6, 160, 7, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Wainscot border rail
    ctx.fillStyle = PALETTE.barnWood;
    ctx.fillRect(0, 386, CANVAS.width, 16);
    ctx.fillStyle = '#B85B3B';
    ctx.fillRect(0, 402, CANVAS.width, CANVAS.groundY - 402);
  }

  _drawFreedomGoal(ctx, goalScreenX) {
    ctx.save();
    // Sunlit Open Kitchen Window leading to Freedom Meadow
    const wx = goalScreenX - 24;
    const wy = 235;
    const ww = 165;
    const wh = 277;

    // Bright emerald-mint glow halo
    const glow = ctx.createRadialGradient(wx + ww * 0.5, wy + wh * 0.5, 24, wx + ww * 0.5, wy + wh * 0.5, 190);
    glow.addColorStop(0, 'rgba(90, 212, 130, 0.58)');
    glow.addColorStop(1, 'rgba(90, 212, 130, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(wx + ww * 0.5, wy + wh * 0.5, 190, 0, Math.PI * 2);
    ctx.fill();

    // Open sky + meadow view inside window
    const sky = ctx.createLinearGradient(0, wy, 0, wy + wh);
    sky.addColorStop(0, '#FFF1B2');
    sky.addColorStop(0.65, '#8CE096');
    sky.addColorStop(1, PALETTE.emerald);
    ctx.fillStyle = sky;
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 4;
    roundRectPath(ctx, wx, wy, ww, wh, 14);
    ctx.fill();
    ctx.stroke();

    // Thick wood window frame & swung shutters
    ctx.fillStyle = PALETTE.barnWood;
    ctx.fillRect(wx - 22, wy, 22, wh);
    ctx.strokeRect(wx - 22, wy, 22, wh);
    ctx.fillRect(wx + ww, wy, 22, wh);
    ctx.strokeRect(wx + ww, wy, 22, wh);

    // Signpost banner above window
    roundRectPath(ctx, wx - 16, wy - 52, ww + 32, 38, 10);
    ctx.fillStyle = PALETTE.emerald;
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = PALETTE.parchment;
    ctx.font = '900 18px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('FREEDOM WINDOW!', wx + ww * 0.5, wy - 33);
    ctx.restore();
  }

  _drawGround(ctx, stageIndex, camX) {
    const gy = CANVAS.groundY;
    const gh = CANVAS.height - gy;

    if (stageIndex === 0) {
      ctx.fillStyle = '#6E3E1F';
      ctx.fillRect(0, gy, CANVAS.width, gh);
      ctx.fillStyle = '#D99432';
      ctx.fillRect(0, gy, CANVAS.width, 16);
      // Grass tufts
      const step = 68;
      const s = Math.floor((camX - 40) / step);
      ctx.fillStyle = '#5F8F3D';
      for (let i = s; i <= s + 16; i++) {
        const gx = i * step - camX;
        ctx.beginPath();
        ctx.moveTo(gx, gy + 12);
        ctx.lineTo(gx + 8, gy - 4);
        ctx.lineTo(gx + 16, gy + 12);
        ctx.fill();
      }
    } else if (stageIndex === 1) {
      ctx.fillStyle = '#592D1A';
      ctx.fillRect(0, gy, CANVAS.width, gh);
      const step = 96;
      const s = Math.floor((camX - 60) / step);
      ctx.strokeStyle = PALETTE.ink;
      ctx.lineWidth = 2.5;
      for (let i = s; i <= s + 12; i++) {
        const gx = i * step - camX;
        ctx.fillStyle = i % 2 === 0 ? '#7D4126' : '#6F3720';
        ctx.fillRect(gx, gy, step, 26);
        ctx.strokeRect(gx, gy, step, 26);
      }
    } else {
      // Checkered cream-and-terracotta kitchen tiles
      const tileW = 48;
      const s = Math.floor((camX - 48) / tileW);
      ctx.strokeStyle = PALETTE.ink;
      ctx.lineWidth = 2;
      for (let row = 0; row < 2; row++) {
        for (let i = s; i <= s + 22; i++) {
          const tx = i * tileW - camX;
          const ty = gy + row * 44;
          const isCream = (i + row) % 2 === 0;
          ctx.fillStyle = isCream ? PALETTE.creamTile : PALETTE.terracotta;
          ctx.fillRect(tx, ty, tileW, 44);
          ctx.strokeRect(tx, ty, tileW, 44);
        }
      }
    }

    // Crisp ground baseline stroke
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(0, gy);
    ctx.lineTo(CANVAS.width, gy);
    ctx.stroke();
  }

  _drawPlatform(ctx, p, camX) {
    const x = p.x - camX;
    ctx.save();
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 3.5;

    if (p.kind === 'counter') {
      // Butcher-block counter with legs
      ctx.fillStyle = PALETTE.barnWood;
      ctx.fillRect(x + 12, p.y + p.h, 12, CANVAS.groundY - (p.y + p.h));
      ctx.strokeRect(x + 12, p.y + p.h, 12, CANVAS.groundY - (p.y + p.h));
      ctx.fillRect(x + p.w - 24, p.y + p.h, 12, CANVAS.groundY - (p.y + p.h));
      ctx.strokeRect(x + p.w - 24, p.y + p.h, 12, CANVAS.groundY - (p.y + p.h));

      roundRectPath(ctx, x, p.y, p.w, p.h, 6);
      ctx.fillStyle = '#E5B474';
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#FFF0CE';
      ctx.fillRect(x + 6, p.y + 4, p.w - 12, 6);
    } else if (p.kind === 'haystack') {
      roundRectPath(ctx, x, p.y, p.w, p.h + 14, 8);
      ctx.fillStyle = PALETTE.hayGold;
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = PALETTE.sienna;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(x + 28, p.y + 2);
      ctx.lineTo(x + 28, p.y + p.h + 12);
      ctx.moveTo(x + p.w - 28, p.y + 2);
      ctx.lineTo(x + p.w - 28, p.y + p.h + 12);
      ctx.stroke();
    } else if (p.kind === 'crate') {
      roundRectPath(ctx, x, p.y, p.w, p.h + 10, 4);
      ctx.fillStyle = '#A86434';
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(x + 10, p.y + 6);
      ctx.lineTo(x + p.w - 10, p.y + p.h + 4);
      ctx.stroke();
    } else {
      // Fence rail, loft beam, or spice shelf
      roundRectPath(ctx, x, p.y, p.w, p.h, 6);
      ctx.fillStyle = p.kind === 'shelf' ? PALETTE.copper : PALETTE.barnWood;
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = 'rgba(255, 244, 220, 0.25)';
      ctx.fillRect(x + 6, p.y + 3, p.w - 12, 5);
    }
    ctx.restore();
  }

  _drawCover(ctx, c, camX, occupied) {
    const x = c.x - camX;
    ctx.save();
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 3.5;

    if (c.kind === 'hay') {
      // Fluffy hay pile
      ctx.fillStyle = PALETTE.hayGold;
      ctx.beginPath();
      ctx.moveTo(x - 4, c.y + c.h);
      ctx.quadraticCurveTo(x + 8, c.y + 2, x + c.w * 0.5, c.y - 4);
      ctx.quadraticCurveTo(x + c.w - 8, c.y + 2, x + c.w + 4, c.y + c.h);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Straw lines
      ctx.strokeStyle = PALETTE.hayShade;
      ctx.lineWidth = 2.5;
      for (let i = 0; i < 4; i++) {
        ctx.beginPath();
        ctx.moveTo(x + 14 + i * 16, c.y + 16);
        ctx.lineTo(x + 8 + i * 16, c.y + c.h - 8);
        ctx.stroke();
      }
    } else if (c.kind === 'barrel') {
      roundRectPath(ctx, x + 4, c.y, c.w - 8, c.h, 14);
      ctx.fillStyle = '#8F4C25';
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = PALETTE.castIron;
      ctx.fillRect(x + 5, c.y + 14, c.w - 10, 7);
      ctx.fillRect(x + 5, c.y + c.h - 20, c.w - 10, 7);
    } else {
      // Plump kitchen flour sack
      roundRectPath(ctx, x + 4, c.y + 8, c.w - 8, c.h - 8, 16);
      ctx.fillStyle = PALETTE.parchment;
      ctx.fill();
      ctx.stroke();
      // Tied top knot
      ctx.fillStyle = PALETTE.crimson;
      ctx.fillRect(x + c.w * 0.5 - 12, c.y + 4, 24, 8);
      ctx.strokeRect(x + c.w * 0.5 - 12, c.y + 4, 24, 8);
    }

    // Subtle hide leaf badge so hiding covers read clearly at a glance
    const badgeX = x + c.w * 0.5;
    const badgeY = c.y + c.h * 0.56;
    ctx.fillStyle = occupied ? PALETTE.mint : 'rgba(46, 158, 91, 0.85)';
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(badgeX, badgeY, 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // Tiny leaf / hide eye icon
    ctx.fillStyle = PALETTE.parchment;
    ctx.beginPath();
    ctx.ellipse(badgeX, badgeY, 6, 3.5, -0.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  _drawGravySpill(ctx, x, y, w) {
    ctx.save();
    ctx.fillStyle = PALETTE.gravy;
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.ellipse(x + w * 0.5, y + 2, w * 0.52, 8, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#A86A3B';
    ctx.beginPath();
    ctx.ellipse(x + w * 0.36, y, w * 0.16, 3, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  _drawOven(ctx, o, camX) {
    const x = o.x - camX;
    const y = o.y;
    ctx.save();
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 3.5;

    if (o.kind === 'pit') {
      // Outdoor farmyard stone roasting pit
      roundRectPath(ctx, x, y - o.h, o.w, o.h, 8);
      ctx.fillStyle = '#6B5C5A';
      ctx.fill();
      ctx.stroke();

      // Glowing charcoal grate
      ctx.fillStyle = o.phase === 'idle' ? '#91381B' : PALETTE.emberOrange;
      ctx.fillRect(x + 8, y - o.h + 4, o.w - 16, 14);
      ctx.strokeRect(x + 8, y - o.h + 4, o.w - 16, 14);

      if (o.phase === 'warning') {
        this._drawHeatLines(ctx, x + o.w * 0.5, y - o.h - 14);
      } else if (o.phase === 'erupting') {
        this._drawFlamePlume(ctx, x + o.w * 0.5, y - o.h + 2, 0, -1, 96, 30);
      }
      ctx.restore();
      return;
    }

    const isBrick = o.kind === 'brickOven';
    // Chimney flue
    ctx.fillStyle = PALETTE.castIron;
    ctx.fillRect(x + o.w - 28, y - o.h - 32, 20, 34);
    ctx.strokeRect(x + o.w - 28, y - o.h - 32, 20, 34);

    // Main oven body
    roundRectPath(ctx, x, y - o.h, o.w, o.h, 10);
    ctx.fillStyle = isBrick ? PALETTE.terracotta : PALETTE.castIron;
    ctx.fill();
    ctx.stroke();

    if (isBrick) {
      // Brick accent trim & iron mantle
      ctx.fillStyle = PALETTE.castIron;
      ctx.fillRect(x - 4, y - o.h, o.w + 8, 16);
      ctx.strokeRect(x - 4, y - o.h, o.w + 8, 16);
    }

    // Round top thermometer dial swinging into red zone
    const dialX = x + o.w * 0.42;
    const dialY = y - o.h - 16;
    ctx.fillStyle = PALETTE.parchment;
    ctx.beginPath();
    ctx.arc(dialX, dialY, 15, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // Red danger arc
    ctx.strokeStyle = PALETTE.flameRed;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(dialX, dialY, 10, -0.5, 0.7);
    ctx.stroke();
    // Thermometer needle
    const needleAngle = -2.3 + o.heatLevel * 2.85;
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(dialX, dialY);
    ctx.lineTo(dialX + Math.cos(needleAngle) * 11, dialY + Math.sin(needleAngle) * 11);
    ctx.stroke();

    // Arched fire mouth
    const mouthX = x + 14;
    const mouthY = y - o.h + 28;
    const mouthW = o.w - 28;
    const mouthH = o.h - 42;

    ctx.fillStyle = o.phase === 'erupting' ? PALETTE.emberYellow : o.phase === 'warning' ? PALETTE.emberOrange : '#6E2614';
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(mouthX, mouthY + mouthH);
    ctx.lineTo(mouthX, mouthY + 22);
    ctx.arc(mouthX + mouthW * 0.5, mouthY + 22, mouthW * 0.5, Math.PI, 0);
    ctx.lineTo(mouthX + mouthW, mouthY + mouthH);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Cast-iron grate bars
    ctx.lineWidth = 2.5;
    for (let g = 1; g <= 3; g++) {
      const gx = mouthX + (mouthW * g) / 4;
      ctx.beginPath();
      ctx.moveTo(gx, mouthY + 12);
      ctx.lineTo(gx, mouthY + mouthH);
      ctx.stroke();
    }

    // Swinging hinged iron door on left edge
    if (o.doorAngle > 0.04) {
      ctx.save();
      ctx.translate(mouthX, mouthY + mouthH * 0.5);
      ctx.fillStyle = PALETTE.castIronLight;
      ctx.fillRect(-10 - o.doorAngle * 14, -mouthH * 0.45, 12, mouthH * 0.9);
      ctx.strokeRect(-10 - o.doorAngle * 14, -mouthH * 0.45, 12, mouthH * 0.9);
      ctx.restore();
    }

    if (o.phase === 'warning') {
      this._drawHeatLines(ctx, x - 20, mouthY + mouthH * 0.5);
    } else if (o.phase === 'erupting') {
      // Blazing horizontal + rising flame cone out of open iron door
      this._drawFlamePlume(ctx, x + 8, mouthY + mouthH * 0.54, -1, -0.15, 96, 36);
    }

    ctx.restore();
  }

  _drawHeatLines(ctx, x, y) {
    ctx.save();
    ctx.strokeStyle = PALETTE.emberYellow;
    ctx.lineWidth = 3;
    for (let i = -1; i <= 1; i++) {
      const ox = x + i * 14;
      ctx.beginPath();
      ctx.moveTo(ox, y + 18);
      ctx.quadraticCurveTo(ox + Math.sin(this.time * 16 + i) * 7, y, ox, y - 20);
      ctx.stroke();
    }
    ctx.restore();
  }

  _drawFlamePlume(ctx, x, y, dx, dy, length, width) {
    ctx.save();
    const angle = Math.atan2(dy, dx);
    ctx.translate(x, y);
    ctx.rotate(angle);
    const pulse = 1 + Math.sin(this.time * 28) * 0.1;

    // Outer crimson-orange flame tongue
    ctx.fillStyle = PALETTE.flameRed;
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(0, -width * 0.55);
    ctx.quadraticCurveTo(length * 0.55, -width * 0.95 * pulse, length * pulse, 0);
    ctx.quadraticCurveTo(length * 0.55, width * 0.95 * pulse, 0, width * 0.55);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Middle ember orange layer
    ctx.fillStyle = PALETTE.emberOrange;
    ctx.beginPath();
    ctx.moveTo(4, -width * 0.36);
    ctx.quadraticCurveTo(length * 0.45, -width * 0.62 * pulse, length * 0.78 * pulse, 0);
    ctx.quadraticCurveTo(length * 0.45, width * 0.62 * pulse, 4, width * 0.36);
    ctx.closePath();
    ctx.fill();

    // Hot yellow core
    ctx.fillStyle = PALETTE.emberYellow;
    ctx.beginPath();
    ctx.moveTo(8, -width * 0.2);
    ctx.quadraticCurveTo(length * 0.3, -width * 0.32, length * 0.52 * pulse, 0);
    ctx.quadraticCurveTo(length * 0.3, width * 0.32, 8, width * 0.2);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  _drawKnife(ctx, k, camX) {
    const sx = k.x - camX;
    const sy = k.y;
    ctx.save();

    if (k.kind === 'thrown') {
      if (k.warnTimer > 0) {
        // Dotted glint trajectory preview
        ctx.strokeStyle = PALETTE.glintWhite;
        ctx.lineWidth = 3;
        ctx.setLineDash([8, 8]);
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.lineTo(sx + k.dir * 260, sy);
        ctx.stroke();
        ctx.setLineDash([]);
        this._drawGlintStar(ctx, sx + k.dir * 24, sy, 12);
      } else {
        // White crescent spin arc
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(sx, sy, 29, k.angle - 1.5, k.angle + 0.5);
        ctx.stroke();
        this._drawCarvingBlade(ctx, sx, sy, k.angle, 1.05);
      }
    } else if (k.kind === 'chopper') {
      // Butcher-block pivot mount
      ctx.fillStyle = PALETTE.castIron;
      ctx.strokeStyle = PALETTE.ink;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(sx, sy - 6, 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Chopping arc preview
      if (k.glint > 0) {
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.7)';
        ctx.lineWidth = 3;
        ctx.setLineDash([6, 6]);
        ctx.beginPath();
        ctx.arc(sx, sy - 6, 62, Math.PI, Math.PI * 1.48);
        ctx.stroke();
        ctx.setLineDash([]);
      }

      ctx.save();
      ctx.translate(sx, sy - 6);
      ctx.rotate(k.angle + Math.PI);
      this._drawCarvingBlade(ctx, 32, 0, 0, 1.2);
      ctx.restore();

      if (k.glint > 0.25) {
        this._drawGlintStar(ctx, sx - 38, sy - 58, 11 + k.glint * 8);
      }
    } else if (k.kind === 'dropper') {
      // Overhead rack bar
      ctx.fillStyle = PALETTE.castIron;
      ctx.fillRect(sx - 24, k.startY - 14, 48, 8);
      if (k.state === 'warning') {
        ctx.strokeStyle = PALETTE.glintWhite;
        ctx.lineWidth = 2.5;
        ctx.setLineDash([7, 7]);
        ctx.beginPath();
        ctx.moveTo(sx, sy + 18);
        ctx.lineTo(sx, CANVAS.groundY);
        ctx.stroke();
        ctx.setLineDash([]);
      }
      const jitter = k.state === 'warning' ? Math.sin(this.time * 48) * 3 : 0;
      this._drawCarvingBlade(ctx, sx + jitter, sy + 16, Math.PI * 0.5, 1.08);
      if (k.state === 'warning') {
        this._drawGlintStar(ctx, sx, sy + 24, 12);
      }
    }

    ctx.restore();
  }

  _drawCarvingBlade(ctx, x, y, rot, scale = 1) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot);
    ctx.scale(scale, scale);

    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 3;

    // Dark walnut handle with brass rivets
    roundRectPath(ctx, -32, -5.5, 22, 11, 4);
    ctx.fillStyle = '#4E2A1A';
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = PALETTE.harvestGold;
    ctx.beginPath();
    ctx.arc(-25, 0, 2, 0, Math.PI * 2);
    ctx.arc(-16, 0, 2, 0, Math.PI * 2);
    ctx.fill();

    // Long curved polished steel blade
    ctx.beginPath();
    ctx.moveTo(-10, -7);
    ctx.lineTo(30, -6);
    ctx.quadraticCurveTo(39, -3, 41, 2);
    ctx.quadraticCurveTo(22, 10, -10, 7);
    ctx.closePath();
    ctx.fillStyle = PALETTE.steelLight;
    ctx.fill();
    ctx.stroke();

    // Lower slate bevel shading
    ctx.beginPath();
    ctx.moveTo(-8, 1);
    ctx.lineTo(36, 1);
    ctx.quadraticCurveTo(20, 8, -8, 5.5);
    ctx.closePath();
    ctx.fillStyle = PALETTE.steelMid;
    ctx.fill();

    // Bright white edge specular highlight
    ctx.strokeStyle = PALETTE.glintWhite;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-5, -4);
    ctx.lineTo(30, -3.5);
    ctx.stroke();

    ctx.restore();
  }

  _drawGlintStar(ctx, x, y, r) {
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = PALETTE.glintWhite;
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const a = (Math.PI * i) / 4;
      const rad = i % 2 === 0 ? r : r * 0.28;
      const px = Math.cos(a) * rad;
      const py = Math.sin(a) * rad;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  _drawCollectible(ctx, item, sx) {
    const bob = Math.sin(this.time * 4.5 + item.bobPhase) * 5;
    const sy = item.y + bob;
    ctx.save();
    ctx.translate(sx, sy);
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 3;

    if (item.kind === 'corn') {
      // Golden corn cob with green husk leaves
      ctx.fillStyle = PALETTE.harvestGold;
      ctx.beginPath();
      ctx.ellipse(0, -2, 9, 15, 0.25, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Kernel lines
      ctx.strokeStyle = PALETTE.pumpkin;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(-4, -9);
      ctx.lineTo(5, -6);
      ctx.moveTo(-5, -2);
      ctx.lineTo(5, 1);
      ctx.moveTo(-4, 5);
      ctx.lineTo(4, 7);
      ctx.stroke();

      // Green husk
      ctx.fillStyle = PALETTE.emerald;
      ctx.strokeStyle = PALETTE.ink;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(-9, 2);
      ctx.quadraticCurveTo(-8, 16, 0, 14);
      ctx.quadraticCurveTo(8, 16, 9, 4);
      ctx.quadraticCurveTo(0, 9, -9, 2);
      ctx.fill();
      ctx.stroke();
    } else {
      // Ruby cranberry cluster
      ctx.fillStyle = PALETTE.emerald;
      ctx.beginPath();
      ctx.ellipse(-6, -12, 8, 4, -0.5, 0, Math.PI * 2);
      ctx.ellipse(6, -12, 8, 4, 0.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      const berries = [
        { x: -6, y: 0 },
        { x: 6, y: 0 },
        { x: 0, y: 8 },
        { x: 0, y: -4 },
      ];
      for (const b of berries) {
        ctx.fillStyle = PALETTE.crimson;
        ctx.beginPath();
        ctx.arc(b.x, b.y, 7.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#FF8C8C';
        ctx.beginPath();
        ctx.arc(b.x - 2.5, b.y - 2.5, 2.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  _drawLanternCone(ctx, farmer, camX) {
    const fx = farmer.x - camX;
    const fy = farmer.y - 46;
    const sweep = Math.sin(farmer.searchAngle) * 145;

    ctx.save();
    const grad = ctx.createRadialGradient(fx, fy, 8, fx + sweep, CANVAS.groundY - 24, 175);
    grad.addColorStop(0, 'rgba(255, 224, 102, 0.52)');
    grad.addColorStop(1, 'rgba(255, 196, 62, 0.04)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(fx, fy);
    ctx.lineTo(fx + sweep - 68, CANVAS.groundY + 6);
    ctx.lineTo(fx + sweep + 68, CANVAS.groundY + 6);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  drawTurkey(ctx, sx, sy, turkey, withCrown = false) {
    // Invulnerability blink
    if (turkey.invulnTimer > 0 && Math.floor(turkey.invulnTimer * 16) % 2 === 0) {
      return;
    }

    ctx.save();
    ctx.translate(sx, sy);

    if (turkey.hiding) {
      // Compact tucked crouching ball with peeking wide eyes
      ctx.strokeStyle = PALETTE.ink;
      ctx.lineWidth = 3.5;
      ctx.fillStyle = PALETTE.turkeyBronze;
      ctx.beginPath();
      ctx.ellipse(0, -18, 22, 16, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // Peeking eyes
      ctx.fillStyle = PALETTE.glintWhite;
      ctx.beginPath();
      ctx.arc(-6, -24, 6.5, 0, Math.PI * 2);
      ctx.arc(7, -24, 6.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = PALETTE.ink;
      ctx.beginPath();
      ctx.arc(-5, -24, 2.5, 0, Math.PI * 2);
      ctx.arc(8, -24, 2.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      return;
    }

    const dir = turkey.facing >= 0 ? 1 : -1;
    ctx.scale(dir, 1);

    const isDashing = turkey.dashTimer > 0;
    if (isDashing) {
      ctx.rotate(0.14);
    }

    const legSwing = turkey.onGround ? Math.sin(turkey.runCycle) * 11 : 7;

    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 3.5;

    // 5-feather autumn tail fan
    const tailColors = [
      PALETTE.crimson,
      PALETTE.pumpkin,
      PALETTE.harvestGold,
      PALETTE.pumpkin,
      PALETTE.sienna,
    ];
    for (let i = 0; i < 5; i++) {
      const angle = -2.45 + i * 0.34 + Math.sin(this.time * 10 + i) * 0.04;
      ctx.save();
      ctx.translate(-14, -26);
      ctx.rotate(angle);
      ctx.fillStyle = tailColors[i];
      ctx.beginPath();
      ctx.ellipse(18, 0, 19, 7.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // Cream feather tip
      ctx.fillStyle = PALETTE.turkeyCream;
      ctx.beginPath();
      ctx.arc(31, 0, 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Pumping orange drumsticks
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-4, -12);
    ctx.lineTo(-4 - legSwing, -2);
    ctx.lineTo(3 - legSwing, -1);
    ctx.moveTo(6, -12);
    ctx.lineTo(6 + legSwing, -2);
    ctx.lineTo(13 + legSwing, -1);
    ctx.stroke();

    ctx.strokeStyle = PALETTE.emberOrange;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(-4, -12);
    ctx.lineTo(-4 - legSwing, -2);
    ctx.moveTo(6, -12);
    ctx.lineTo(6 + legSwing, -2);
    ctx.stroke();

    // Plump bronze body
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 3.5;
    ctx.fillStyle = PALETTE.turkeyBronze;
    ctx.beginPath();
    ctx.ellipse(0, -24, 22, 18, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Warm lighter chest patch
    ctx.fillStyle = PALETTE.turkeyChest;
    ctx.beginPath();
    ctx.ellipse(6, -22, 12, 12, 0.2, 0, Math.PI * 2);
    ctx.fill();

    // Flapping wing
    const wingAngle = turkey.flutterActive
      ? Math.sin(turkey.wingPhase) * 0.95 - 0.35
      : !turkey.onGround
        ? -0.55
        : Math.sin(turkey.runCycle) * 0.25;
    ctx.save();
    ctx.translate(-3, -24);
    ctx.rotate(wingAngle);
    ctx.fillStyle = '#6E361B';
    ctx.beginPath();
    ctx.ellipse(-2, 4, 14, 9, -0.25, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    // Neck & expressive head
    ctx.fillStyle = PALETTE.turkeyBronze;
    ctx.beginPath();
    ctx.arc(16, -42, 13, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Crimson wattle & swinging snood
    ctx.fillStyle = PALETTE.crimson;
    ctx.beginPath();
    ctx.ellipse(23, -33, 5, 7, 0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Bright gold beak
    ctx.fillStyle = PALETTE.harvestGold;
    ctx.beginPath();
    ctx.moveTo(26, -44);
    ctx.lineTo(39, -39);
    ctx.lineTo(26, -35);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Snood draped over beak
    ctx.fillStyle = PALETTE.crimson;
    ctx.beginPath();
    ctx.ellipse(29, -43 + Math.sin(this.time * 12) * 1.5, 4.5, 6.5, -0.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Oversized cartoon eyes tracking threats
    const lookX = turkey.eyeTargetX !== undefined ? Math.sign((turkey.eyeTargetX - turkey.x) * dir) * 2.2 : 1.5;
    const lookY = turkey.eyeTargetY !== undefined ? Math.max(-2, Math.min(2, (turkey.eyeTargetY - (turkey.y - 42)) * 0.02)) : 0;

    ctx.fillStyle = PALETTE.glintWhite;
    ctx.beginPath();
    ctx.arc(17, -45, 7.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    if (turkey.dizzy) {
      // Comic dizzy X eye
      ctx.strokeStyle = PALETTE.ink;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(14, -48);
      ctx.lineTo(20, -42);
      ctx.moveTo(20, -48);
      ctx.lineTo(14, -42);
      ctx.stroke();
    } else {
      ctx.fillStyle = PALETTE.ink;
      ctx.beginPath();
      ctx.arc(17 + lookX, -45 + lookY, 3.1, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = PALETTE.glintWhite;
      ctx.beginPath();
      ctx.arc(16 + lookX, -46.5 + lookY, 1.2, 0, Math.PI * 2);
      ctx.fill();
    }

    // Autumn leaf crown on victory screen
    if (withCrown) {
      ctx.fillStyle = PALETTE.harvestGold;
      ctx.strokeStyle = PALETTE.ink;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(6, -53);
      ctx.lineTo(9, -66);
      ctx.lineTo(15, -58);
      ctx.lineTo(21, -68);
      ctx.lineTo(25, -54);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    ctx.restore();
  }

  drawFarmer(ctx, sx, sy, farmer) {
    ctx.save();
    ctx.translate(sx, sy);

    const dir = farmer.facing >= 0 ? 1 : -1;
    const lean =
      farmer.state === 'lunging'
        ? 0.24
        : farmer.state === 'chasing'
          ? 0.12
          : farmer.state === 'baffled'
            ? -0.06
            : 0.02;

    // Lunge telegraph red arrow in front of farmer
    if (farmer.state === 'lunging' && farmer.lungeWindup > 0) {
      ctx.save();
      ctx.fillStyle = PALETTE.flameRed;
      ctx.strokeStyle = PALETTE.ink;
      ctx.lineWidth = 3;
      const ax = dir * 48;
      const ay = -48;
      ctx.beginPath();
      ctx.moveTo(ax, ay - 11);
      ctx.lineTo(ax + dir * 32, ay - 11);
      ctx.lineTo(ax + dir * 32, ay - 21);
      ctx.lineTo(ax + dir * 56, ay);
      ctx.lineTo(ax + dir * 32, ay + 21);
      ctx.lineTo(ax + dir * 32, ay + 11);
      ctx.lineTo(ax, ay + 11);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    ctx.save();
    ctx.scale(dir, 1);
    ctx.rotate(lean);

    const stride = farmer.state === 'chasing' || farmer.state === 'lunging' ? Math.sin(farmer.runCycle) * 14 : 0;

    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 3.5;

    // Pumping boots & overalls legs
    ctx.fillStyle = '#3B4F6B';
    roundRectPath(ctx, -12 - stride * 0.5, -30, 13, 24, 5);
    ctx.fill();
    ctx.stroke();
    roundRectPath(ctx, 2 + stride * 0.5, -30, 13, 24, 5);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#3B2316';
    roundRectPath(ctx, -14 - stride * 0.5, -11, 18, 11, 4);
    ctx.fill();
    ctx.stroke();
    roundRectPath(ctx, 2 + stride * 0.5, -11, 18, 11, 4);
    ctx.fill();
    ctx.stroke();

    // Torso: plaid flannel (Stages 1-2) or white kitchen chef apron (Stage 3)
    roundRectPath(ctx, -18, -68, 36, 44, 10);
    ctx.fillStyle = farmer.chefMode ? PALETTE.parchment : PALETTE.crimson;
    ctx.fill();
    ctx.stroke();

    if (farmer.chefMode) {
      // Red-checked kitchen apron sash & buttons
      ctx.fillStyle = PALETTE.crimson;
      ctx.fillRect(-16, -42, 32, 7);
      ctx.fillStyle = PALETTE.ink;
      ctx.beginPath();
      ctx.arc(4, -58, 2.4, 0, Math.PI * 2);
      ctx.arc(4, -50, 2.4, 0, Math.PI * 2);
      ctx.fill();
    } else {
      // Ochre plaid stripes & denim overall straps
      ctx.fillStyle = PALETTE.harvestGold;
      ctx.fillRect(-16, -54, 32, 6);
      ctx.fillRect(-2, -66, 6, 40);
      ctx.fillStyle = '#3B4F6B';
      ctx.fillRect(-14, -42, 28, 18);
      ctx.strokeRect(-14, -42, 28, 18);
    }

    // Head (flushes red during lunge)
    ctx.fillStyle = farmer.state === 'lunging' ? '#F2937B' : '#F4C29B';
    ctx.beginPath();
    ctx.arc(2, -82, 16, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Eyes & bushy furrowed eyebrows
    ctx.fillStyle = PALETTE.glintWhite;
    ctx.beginPath();
    ctx.arc(9, -84, 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = PALETTE.ink;
    ctx.beginPath();
    ctx.arc(10.5, -84, 2, 0, Math.PI * 2);
    ctx.fill();

    // Furrowed auburn brow
    ctx.strokeStyle = '#6E2D12';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(2, -91);
    ctx.lineTo(15, -87);
    ctx.stroke();

    // Bouncing auburn mustache
    ctx.fillStyle = '#8C3B17';
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.ellipse(11, -74, 11, 5, 0.1, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Hat: wide-brimmed straw hat (Stages 1-2) or tall puffed chef's toque (Stage 3)
    if (farmer.chefMode) {
      ctx.fillStyle = PALETTE.glintWhite;
      ctx.strokeStyle = PALETTE.ink;
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.arc(-6, -112, 13, 0, Math.PI * 2);
      ctx.arc(5, -117, 15, 0, Math.PI * 2);
      ctx.arc(15, -110, 12, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      roundRectPath(ctx, -14, -108, 32, 16, 4);
      ctx.fill();
      ctx.stroke();
    } else {
      // Straw hat brim & crown
      ctx.fillStyle = PALETTE.harvestGold;
      ctx.strokeStyle = PALETTE.ink;
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.ellipse(2, -95, 29, 7, -0.06, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      roundRectPath(ctx, -13, -112, 30, 18, 7);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = PALETTE.crimson;
      ctx.fillRect(-13, -100, 30, 5);
    }

    // Extended prop arm: lantern when searching, roasting net/pan when lunging, carving knife when chasing
    ctx.save();
    ctx.translate(10, -54);
    if (farmer.state === 'searching') {
      ctx.rotate(-0.15);
      // Warm brass lantern
      ctx.fillStyle = PALETTE.harvestGold;
      ctx.strokeStyle = PALETTE.ink;
      ctx.lineWidth = 3;
      ctx.fillRect(14, -2, 16, 22);
      ctx.strokeRect(14, -2, 16, 22);
      ctx.fillStyle = PALETTE.emberYellow;
      ctx.fillRect(17, 2, 10, 14);
    } else if (farmer.state === 'lunging') {
      ctx.rotate(-0.25);
      // Roasting pan / net
      ctx.fillStyle = PALETTE.castIron;
      ctx.strokeStyle = PALETTE.ink;
      ctx.lineWidth = 3;
      ctx.fillRect(8, -4, 30, 8);
      ctx.strokeRect(8, -4, 30, 8);
      ctx.fillStyle = PALETTE.steelMid;
      ctx.beginPath();
      ctx.ellipse(42, 0, 16, 12, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else {
      ctx.rotate(Math.sin(farmer.runCycle) * 0.3 - 0.35);
      this._drawCarvingBlade(ctx, 26, -6, -0.2, 0.85);
    }
    ctx.restore();

    ctx.restore();

    // Floating alert badge (! or ?) and suspicion fill bar above hat
    const badgeY = farmer.chefMode ? -144 : -134;
    if (farmer.alertBadge) {
      const isExclaim = farmer.alertBadge === '!';
      ctx.fillStyle = isExclaim ? PALETTE.flameRed : PALETTE.harvestGold;
      ctx.strokeStyle = PALETTE.ink;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, badgeY, 16, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = isExclaim ? PALETTE.glintWhite : PALETTE.ink;
      ctx.font = '900 22px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(farmer.alertBadge, 0, badgeY + 1);
    }

    if (farmer.state === 'searching' && farmer.suspicion > 0.02) {
      const bw = 54;
      const bh = 9;
      ctx.fillStyle = PALETTE.ink;
      ctx.fillRect(-bw * 0.5 - 2, badgeY + 20, bw + 4, bh + 4);
      ctx.fillStyle = farmer.suspicion > 0.65 ? PALETTE.flameRed : PALETTE.emberOrange;
      ctx.fillRect(-bw * 0.5, badgeY + 22, bw * Math.min(1, farmer.suspicion), bh);
    }

    ctx.restore();
  }

  _drawParticles(ctx, particles, camX, screenSpaceOnly) {
    ctx.save();
    for (const p of particles.particles) {
      const isScreen = Boolean(p.screenSpace);
      if (isScreen !== screenSpaceOnly) continue;
      const sx = isScreen ? p.x : p.x - camX;
      const sy = p.y;
      const alpha = Math.max(0, Math.min(1, p.life / Math.min(0.45, p.maxLife)));

      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(sx, sy);

      if (p.kind === 'feather') {
        ctx.rotate(p.rot);
        ctx.fillStyle = p.color;
        ctx.strokeStyle = PALETTE.ink;
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.ellipse(0, 0, p.size, p.size * 0.42, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      } else if (p.kind === 'leaf') {
        ctx.rotate(p.rot);
        ctx.fillStyle = p.color;
        ctx.strokeStyle = PALETTE.ink;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(-p.size, 0);
        ctx.quadraticCurveTo(0, -p.size * 0.85, p.size, 0);
        ctx.quadraticCurveTo(0, p.size * 0.85, -p.size, 0);
        ctx.fill();
        ctx.stroke();
      } else if (p.kind === 'ember') {
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(0, 0, p.size, 0, Math.PI * 2);
        ctx.fill();
      } else if (p.kind === 'steam') {
        ctx.fillStyle = 'rgba(255, 244, 220, 0.55)';
        ctx.beginPath();
        ctx.arc(0, 0, p.size, 0, Math.PI * 2);
        ctx.fill();
      } else if (p.kind === 'streak') {
        ctx.strokeStyle = p.color;
        ctx.lineWidth = 3.5;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(-p.size, 0);
        ctx.stroke();
      } else if (p.kind === 'spark') {
        this._drawGlintStar(ctx, 0, 0, p.size);
      }
      ctx.restore();
    }
    ctx.restore();
  }

  _drawCallouts(ctx, particles, camX) {
    ctx.save();
    for (const c of particles.callouts) {
      const progress = c.age / c.duration;
      const scale = progress < 0.16 ? 0.65 + (progress / 0.16) * 0.48 : 1.04 - progress * 0.08;
      const alpha = progress > 0.72 ? (1 - progress) / 0.28 : 1;
      const sx = Math.max(96, Math.min(CANVAS.width - 96, c.x - camX));
      const sy = Math.max(CANVAS.hudHeight + 28, c.y);

      ctx.save();
      ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
      ctx.translate(sx, sy);
      ctx.scale(scale, scale);
      ctx.font = '900 22px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineJoin = 'round';
      ctx.miterLimit = 2;
      ctx.lineWidth = 6;
      ctx.strokeStyle = PALETTE.ink;
      ctx.strokeText(c.text, 0, 0);
      ctx.fillStyle = c.color;
      ctx.fillText(c.text, 0, 0);
      ctx.restore();
    }
    ctx.restore();
  }
}
