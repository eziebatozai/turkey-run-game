import { CANVAS, PALETTE, PHYSICS, WORLD } from './config.js';

function roundRect(ctx, x, y, w, h, r) {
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

function formatNumber(n) {
  return Math.floor(n).toLocaleString('en-US');
}

function formatTime(sec) {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${s < 10 ? '0' : ''}${s}`;
}

export class HudPainter {
  drawGameplayHud(ctx, state, input) {
    const buttons = [];
    const h = CANVAS.hudHeight;

    // Warm barnwood backing bar
    ctx.save();
    ctx.fillStyle = PALETTE.barnWoodDark;
    ctx.fillRect(0, 0, CANVAS.width, h);
    ctx.fillStyle = PALETTE.barnWood;
    ctx.fillRect(0, 0, CANVAS.width, h - 5);
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(0, h);
    ctx.lineTo(CANVAS.width, h);
    ctx.stroke();

    // Left parchment plaque: Score, Combo, Stage Name
    roundRect(ctx, 12, 8, 232, 50, 10);
    ctx.fillStyle = PALETTE.parchment;
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = PALETTE.ink;
    ctx.font = '900 22px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText(formatNumber(state.score), 24, 12);

    if (state.combo > 1) {
      roundRect(ctx, 148, 12, 54, 22, 11);
      ctx.fillStyle = PALETTE.pumpkin;
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.fillStyle = PALETTE.parchment;
      ctx.font = '900 13px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(`x${state.combo}`, 175, 23);
    }

    const stage = WORLD.stages[Math.min(2, state.world.stageIndex)];
    ctx.fillStyle = PALETTE.sienna;
    ctx.font = '800 12px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'bottom';
    const stageText = state.world.endless
      ? `ENCORE LAP ${state.world.lap + 1} · ${stage.shortName}`
      : `STAGE ${stage.id + 1} · ${stage.shortName}`;
    ctx.fillText(stageText, 24, 54);

    // Center cluster: Distance-to-Freedom track
    const trackX = 264;
    const trackW = 342;
    const trackY = 34;

    roundRect(ctx, trackX - 10, 8, trackW + 20, 50, 10);
    ctx.fillStyle = PALETTE.parchment;
    ctx.lineWidth = 3;
    ctx.fill();
    ctx.stroke();

    const dist = Math.min(WORLD.totalDistance, Math.floor(state.world.distanceMeters));
    const displayDist = state.world.endless ? Math.floor(state.world.distanceMeters) : dist;
    ctx.fillStyle = PALETTE.ink;
    ctx.font = '900 14px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillText(
      state.world.endless ? `DISTANCE ${displayDist}m` : `${displayDist}m / ${WORLD.totalDistance}m TO FREEDOM`,
      trackX + trackW * 0.5,
      11,
    );

    // Track groove
    roundRect(ctx, trackX + 8, trackY, trackW - 34, 14, 7);
    ctx.fillStyle = PALETTE.parchmentDark;
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.stroke();

    const progress = state.world.endless
      ? (state.world.distanceMeters % WORLD.totalDistance) / WORLD.totalDistance
      : Math.min(1, state.world.distanceMeters / WORLD.totalDistance);

    // Filled track bar
    const barW = Math.max(10, (trackW - 34) * progress);
    roundRect(ctx, trackX + 8, trackY, barW, 14, 7);
    ctx.fillStyle = PALETTE.emerald;
    ctx.fill();

    // Stage division ticks (400m & 800m)
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 2;
    for (const frac of [1 / 3, 2 / 3]) {
      const tx = trackX + 8 + (trackW - 34) * frac;
      ctx.beginPath();
      ctx.moveTo(tx, trackY - 2);
      ctx.lineTo(tx, trackY + 16);
      ctx.stroke();
    }

    // Freedom Window emerald badge at right end
    ctx.fillStyle = PALETTE.emerald;
    ctx.fillRect(trackX + trackW - 22, trackY - 3, 18, 20);
    ctx.strokeRect(trackX + trackW - 22, trackY - 3, 18, 20);
    ctx.fillStyle = PALETTE.mint;
    ctx.fillRect(trackX + trackW - 18, trackY + 1, 10, 12);

    // Farmer pursuer pin & Turkey runner pin
    const farmerDist = Math.max(0, state.farmer.x / WORLD.pixelsPerMeter);
    const farmerProg = state.world.endless
      ? (farmerDist % WORLD.totalDistance) / WORLD.totalDistance
      : Math.min(1, farmerDist / WORLD.totalDistance);
    const farmerPinX = trackX + 8 + (trackW - 34) * farmerProg;
    const turkeyPinX = trackX + 8 + (trackW - 34) * progress;

    ctx.fillStyle = PALETTE.crimson;
    ctx.beginPath();
    ctx.arc(farmerPinX, trackY + 7, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = PALETTE.harvestGold;
    ctx.beginPath();
    ctx.arc(turkeyPinX, trackY + 7, 8.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Right cluster: Lives, Dash Stamina, Pause & Mute buttons
    roundRect(ctx, 626, 8, 224, 50, 10);
    ctx.fillStyle = PALETTE.parchment;
    ctx.lineWidth = 3;
    ctx.fill();
    ctx.stroke();

    // 3 Feather-Heart Lives
    for (let i = 0; i < PHYSICS.maxLives; i++) {
      this._drawHeart(ctx, 650 + i * 32, 26, i < state.turkey.lives);
    }

    // Dash Stamina gauge
    ctx.fillStyle = PALETTE.ink;
    ctx.font = '900 11px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText('DASH', 746, 13);

    const stamW = 90;
    const stamFrac = Math.max(0, Math.min(1, state.turkey.stamina / PHYSICS.staminaMax));
    roundRect(ctx, 746, 30, stamW, 16, 7);
    ctx.fillStyle = PALETTE.parchmentDark;
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.stroke();
    if (stamFrac > 0.02) {
      roundRect(ctx, 746, 30, Math.max(8, stamW * stamFrac), 16, 7);
      ctx.fillStyle = state.turkey.stamina >= PHYSICS.dashCost ? PALETTE.emberOrange : '#B58963';
      ctx.fill();
    }

    // Pause & Mute buttons
    const pauseBtn = { id: 'pause', x: 862, y: 12, w: 40, h: 42 };
    const muteBtn = { id: 'mute', x: 908, y: 12, w: 40, h: 42 };
    buttons.push(pauseBtn, muteBtn);

    this._drawIconBtn(ctx, pauseBtn, state.paused ? '▶' : '❚❚', input.hoveredButtonId === 'pause');
    this._drawIconBtn(ctx, muteBtn, state.audio.muted ? '✕♪' : '♪', input.hoveredButtonId === 'mute');

    ctx.restore();
    return buttons;
  }

  _drawHeart(ctx, x, y, filled) {
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = filled ? PALETTE.crimson : '#D6C3A5';
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(0, 11);
    ctx.bezierCurveTo(-15, 1, -14, -13, -5, -13);
    ctx.bezierCurveTo(-1, -13, 0, -9, 0, -7);
    ctx.bezierCurveTo(0, -9, 1, -13, 5, -13);
    ctx.bezierCurveTo(14, -13, 15, 1, 0, 11);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    if (filled) {
      ctx.fillStyle = PALETTE.harvestGold;
      ctx.beginPath();
      ctx.arc(-4.5, -5.5, 2.5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  _drawIconBtn(ctx, btn, label, hovered) {
    ctx.save();
    roundRect(ctx, btn.x, btn.y, btn.w, btn.h, 9);
    ctx.fillStyle = hovered ? PALETTE.harvestGold : PALETTE.parchment;
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 3;
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = PALETTE.ink;
    ctx.font = label.includes('♪') ? '900 22px system-ui, sans-serif' : '900 17px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, btn.x + btn.w * 0.5, btn.y + btn.h * 0.52);
    ctx.restore();
  }

  drawTitleOverlay(ctx, bestScore, input) {
    const buttons = [];
    ctx.save();

    // Woodcut ribbon title banner in upper third
    const bx = 175;
    const by = 24;
    const bw = 610;
    const bh = 114;

    // Ribbon side tails
    ctx.fillStyle = PALETTE.crimson;
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(bx - 36, by + 28);
    ctx.lineTo(bx + 10, by + 28);
    ctx.lineTo(bx + 10, by + 84);
    ctx.lineTo(bx - 36, by + 84);
    ctx.lineTo(bx - 18, by + 56);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(bx + bw + 36, by + 28);
    ctx.lineTo(bx + bw - 10, by + 28);
    ctx.lineTo(bx + bw - 10, by + 84);
    ctx.lineTo(bx + bw + 36, by + 84);
    ctx.lineTo(bx + bw + 18, by + 56);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Wooden banner plaque
    roundRect(ctx, bx, by, bw, bh, 18);
    ctx.fillStyle = PALETTE.barnWood;
    ctx.fill();
    ctx.stroke();

    roundRect(ctx, bx + 8, by + 8, bw - 16, bh - 16, 12);
    ctx.strokeStyle = PALETTE.harvestGold;
    ctx.lineWidth = 2.5;
    ctx.stroke();

    // Bold GOBBLE BREAK title
    ctx.font = '900 60px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.miterLimit = 2;
    ctx.lineWidth = 9;
    ctx.strokeStyle = PALETTE.ink;
    ctx.strokeText('GOBBLE BREAK', CANVAS.width * 0.5, by + 52);
    const titleGrad = ctx.createLinearGradient(0, by + 22, 0, by + 76);
    titleGrad.addColorStop(0, PALETTE.parchment);
    titleGrad.addColorStop(1, PALETTE.harvestGold);
    ctx.fillStyle = titleGrad;
    ctx.fillText('GOBBLE BREAK', CANVAS.width * 0.5, by + 52);

    // Subtitle
    ctx.font = '800 18px system-ui, sans-serif';
    ctx.fillStyle = PALETTE.parchment;
    ctx.fillText('Escape the Farmer, the Oven & the Carving Knife', CANVAS.width * 0.5, by + 95);

    // Compact best score ribbon when present
    if (bestScore > 0) {
      roundRect(ctx, CANVAS.width * 0.5 - 105, by + bh + 8, 210, 28, 14);
      ctx.fillStyle = PALETTE.parchment;
      ctx.strokeStyle = PALETTE.ink;
      ctx.lineWidth = 2.5;
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = PALETTE.barnWoodDark;
      ctx.font = '900 14px system-ui, sans-serif';
      ctx.fillText(`BEST SCORE: ${formatNumber(bestScore)}`, CANVAS.width * 0.5, by + bh + 22);
    }

    // Glowing forest-green START ESCAPE button in lower third
    const startBtn = { id: 'start', x: 332, y: 454, w: 296, h: 64 };
    buttons.push(startBtn);
    this._drawActionButton(
      ctx,
      startBtn,
      'START ESCAPE  ▶',
      PALETTE.emerald,
      PALETTE.mint,
      input.hoveredButtonId === 'start',
    );

    // Uncluttered bottom parchment control strip
    roundRect(ctx, 48, 532, 864, 50, 12);
    ctx.fillStyle = 'rgba(255, 244, 220, 0.95)';
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 3.5;
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = PALETTE.ink;
    ctx.font = '800 14px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(
      'KEYBOARD:  A/D or Arrows Move  ·  Space/W Jump & Hold Flutter  ·  S/Down Hide  ·  Shift/E Feather-Dash',
      CANVAS.width * 0.5,
      548,
    );
    ctx.fillStyle = PALETTE.barnWood;
    ctx.font = '800 13px system-ui, sans-serif';
    ctx.fillText(
      'MOUSE:  Move Pointer to Steer  ·  Left-Click Jump & Hold Flutter  ·  Right-Click Dash or Hide in Cover',
      CANVAS.width * 0.5,
      569,
    );

    ctx.restore();
    return buttons;
  }

  drawPauseOverlay(ctx, input) {
    const buttons = [];
    ctx.save();
    ctx.fillStyle = 'rgba(42, 23, 16, 0.62)';
    ctx.fillRect(0, 0, CANVAS.width, CANVAS.height);

    roundRect(ctx, 295, 165, 370, 270, 18);
    ctx.fillStyle = PALETTE.parchment;
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 4.5;
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = PALETTE.ink;
    ctx.font = '900 42px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('PAUSED', CANVAS.width * 0.5, 222);

    const resumeBtn = { id: 'resume', x: 350, y: 266, w: 260, h: 56 };
    const restartBtn = { id: 'restart', x: 350, y: 340, w: 260, h: 56 };
    buttons.push(resumeBtn, restartBtn);

    this._drawActionButton(ctx, resumeBtn, 'RESUME (P)', PALETTE.emerald, PALETTE.mint, input.hoveredButtonId === 'resume');
    this._drawActionButton(ctx, restartBtn, 'RESTART (R)', PALETTE.pumpkin, PALETTE.harvestGold, input.hoveredButtonId === 'restart');
    ctx.restore();
    return buttons;
  }

  drawEscapedOverlay(ctx, summary, renderer, input) {
    const buttons = [];
    ctx.save();
    ctx.fillStyle = 'rgba(42, 23, 16, 0.42)';
    ctx.fillRect(0, 0, CANVAS.width, CANVAS.height);

    // Centerpiece parchment victory card
    const cx = 148;
    const cy = 62;
    const cw = 664;
    const ch = 480;

    roundRect(ctx, cx, cy, cw, ch, 22);
    ctx.fillStyle = PALETTE.parchment;
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 5;
    ctx.fill();
    ctx.stroke();

    // Harvest-gold ribbon banner
    roundRect(ctx, cx + 68, cy - 28, cw - 136, 68, 16);
    ctx.fillStyle = PALETTE.harvestGold;
    ctx.fill();
    ctx.stroke();

    ctx.font = '900 42px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.miterLimit = 2;
    ctx.lineWidth = 7;
    ctx.strokeStyle = PALETTE.ink;
    ctx.strokeText('ESCAPED! FREEDOM!', CANVAS.width * 0.5, cy + 7);
    ctx.fillStyle = PALETTE.parchment;
    ctx.fillText('ESCAPED! FREEDOM!', CANVAS.width * 0.5, cy + 7);

    // 3 Harvest Stars
    for (let i = 0; i < 3; i++) {
      this._drawStar(ctx, CANVAS.width * 0.5 + (i - 1) * 64, cy + 74, 24, i < summary.stars);
    }

    // Left portrait medallion of crowned Barnaby
    roundRect(ctx, cx + 32, cy + 114, 188, 226, 16);
    ctx.fillStyle = '#FFE8B0';
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 3.5;
    ctx.fill();
    ctx.stroke();

    ctx.save();
    ctx.translate(cx + 124, cy + 280);
    ctx.scale(2.05, 2.05);
    renderer.drawTurkey(
      ctx,
      0,
      0,
      {
        x: 0,
        y: 0,
        facing: 1,
        onGround: true,
        flutterActive: false,
        hiding: false,
        dashTimer: 0,
        invulnTimer: 0,
        runCycle: 0.4,
        wingPhase: 0.3,
        dizzy: false,
      },
      true,
    );
    ctx.restore();

    ctx.fillStyle = PALETTE.emeraldDark;
    ctx.font = '900 15px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('BARNABY LIVES!', cx + 126, cy + 322);

    // Right ultra-readable stat tiles
    const stats = [
      { label: 'FINAL SCORE', value: formatNumber(summary.score), accent: PALETTE.sienna },
      { label: 'DISTANCE', value: `${Math.min(1200, Math.floor(summary.distance))}m / 1200m`, accent: PALETTE.emeraldDark },
      { label: 'ESCAPE TIME', value: formatTime(summary.elapsedSec), accent: PALETTE.ink },
      { label: 'CLOSE SHAVES', value: `${summary.closeShaves}`, accent: PALETTE.pumpkin },
      { label: 'BEST SCORE', value: formatNumber(summary.bestScore), accent: PALETTE.barnWood },
      { label: 'LIVES LEFT', value: `${summary.lives} / 3`, accent: PALETTE.crimson },
    ];

    for (let i = 0; i < stats.length; i++) {
      const col = i % 2;
      const row = Math.floor(i / 2);
      const tx = cx + 236 + col * 204;
      const ty = cy + 114 + row * 78;
      roundRect(ctx, tx, ty, 194, 66, 12);
      ctx.fillStyle = '#FFF9EC';
      ctx.strokeStyle = PALETTE.ink;
      ctx.lineWidth = 3;
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = PALETTE.barnWood;
      ctx.font = '800 12px system-ui, sans-serif';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillText(stats[i].label, tx + 13, ty + 10);

      ctx.fillStyle = stats[i].accent;
      ctx.font = '900 21px system-ui, sans-serif';
      ctx.fillText(stats[i].value, tx + 13, ty + 32);
    }

    // Play Again & Endless Encore buttons
    const playAgainBtn = { id: 'restart', x: cx + 44, y: cy + 372, w: 300, h: 68 };
    const endlessBtn = { id: 'endless', x: cx + 364, y: cy + 372, w: 256, h: 68 };
    buttons.push(playAgainBtn, endlessBtn);

    this._drawActionButton(
      ctx,
      playAgainBtn,
      'PLAY AGAIN (R)',
      PALETTE.emerald,
      PALETTE.mint,
      input.hoveredButtonId === 'restart',
    );
    this._drawActionButton(
      ctx,
      endlessBtn,
      'ENDLESS ENCORE',
      PALETTE.pumpkin,
      PALETTE.harvestGold,
      input.hoveredButtonId === 'endless',
    );

    ctx.restore();
    return buttons;
  }

  drawCaughtOverlay(ctx, summary, renderer, input) {
    const buttons = [];
    ctx.save();
    ctx.fillStyle = 'rgba(42, 23, 16, 0.65)';
    ctx.fillRect(0, 0, CANVAS.width, CANVAS.height);

    const cx = 170;
    const cy = 78;
    const cw = 620;
    const ch = 446;

    roundRect(ctx, cx, cy, cw, ch, 22);
    ctx.fillStyle = PALETTE.parchment;
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 5;
    ctx.fill();
    ctx.stroke();

    // Crimson header ribbon
    roundRect(ctx, cx + 60, cy - 26, cw - 120, 68, 16);
    ctx.fillStyle = PALETTE.crimson;
    ctx.fill();
    ctx.stroke();

    ctx.font = '900 38px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.miterLimit = 2;
    ctx.lineWidth = 7;
    ctx.strokeStyle = PALETTE.ink;
    ctx.strokeText('CAUGHT! ALMOST DINNER!', CANVAS.width * 0.5, cy + 9);
    ctx.fillStyle = PALETTE.parchment;
    ctx.fillText('CAUGHT! ALMOST DINNER!', CANVAS.width * 0.5, cy + 9);

    // Comic vignette: dizzy Barnaby beside a gleaming silver serving cloche
    roundRect(ctx, cx + 32, cy + 72, 206, 236, 16);
    ctx.fillStyle = '#F3D6B3';
    ctx.lineWidth = 3.5;
    ctx.fill();
    ctx.stroke();

    // Silver serving cloche dome
    ctx.fillStyle = PALETTE.steelLight;
    ctx.beginPath();
    ctx.arc(cx + 168, cy + 258, 44, Math.PI, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = PALETTE.steelMid;
    ctx.fillRect(cx + 116, cy + 258, 104, 12);
    ctx.strokeRect(cx + 116, cy + 258, 104, 12);
    ctx.fillStyle = PALETTE.harvestGold;
    ctx.beginPath();
    ctx.arc(cx + 168, cy + 210, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Dizzy Barnaby
    ctx.save();
    ctx.translate(cx + 96, cy + 272);
    ctx.scale(1.65, 1.65);
    renderer.drawTurkey(
      ctx,
      0,
      0,
      {
        x: 0,
        y: 0,
        facing: 1,
        onGround: true,
        flutterActive: false,
        hiding: false,
        dashTimer: 0,
        invulnTimer: 0,
        runCycle: 0,
        wingPhase: 0,
        dizzy: true,
      },
      false,
    );
    ctx.restore();

    // Stats grid
    const stageName = WORLD.stages[Math.min(2, summary.stageIndex)].name;
    const rows = [
      { label: 'FINAL SCORE', value: formatNumber(summary.score) },
      { label: 'DISTANCE REACHED', value: `${Math.floor(summary.distance)}m / 1200m` },
      { label: 'STAGE', value: stageName },
      { label: 'BEST SCORE', value: formatNumber(summary.bestScore) },
    ];
    for (let i = 0; i < rows.length; i++) {
      const ty = cy + 74 + i * 59;
      roundRect(ctx, cx + 258, ty, 328, 50, 10);
      ctx.fillStyle = '#FFF9EC';
      ctx.lineWidth = 2.8;
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = PALETTE.barnWood;
      ctx.font = '800 12px system-ui, sans-serif';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(rows[i].label, cx + 274, ty + 25);

      ctx.fillStyle = PALETTE.ink;
      ctx.font = '900 20px system-ui, sans-serif';
      ctx.textAlign = 'right';
      ctx.fillText(rows[i].value, cx + 572, ty + 25);
    }

    const retryBtn = { id: 'restart', x: CANVAS.width * 0.5 - 165, y: cy + 340, w: 330, h: 68 };
    buttons.push(retryBtn);
    this._drawActionButton(
      ctx,
      retryBtn,
      'TRY AGAIN (R)',
      PALETTE.emerald,
      PALETTE.mint,
      input.hoveredButtonId === 'restart',
    );

    ctx.restore();
    return buttons;
  }

  _drawActionButton(ctx, btn, label, baseColor, hiColor, hovered) {
    ctx.save();
    const lift = hovered ? -2 : 0;
    // Drop shadow
    roundRect(ctx, btn.x, btn.y + 5, btn.w, btn.h, 15);
    ctx.fillStyle = PALETTE.ink;
    ctx.fill();

    // Button fill
    roundRect(ctx, btn.x, btn.y + lift, btn.w, btn.h, 15);
    const grad = ctx.createLinearGradient(0, btn.y + lift, 0, btn.y + lift + btn.h);
    grad.addColorStop(0, hovered ? hiColor : baseColor);
    grad.addColorStop(1, baseColor);
    ctx.fillStyle = grad;
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 4;
    ctx.fill();
    ctx.stroke();

    // Gloss highlight
    roundRect(ctx, btn.x + 8, btn.y + lift + 5, btn.w - 16, 14, 7);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.25)';
    ctx.fill();

    ctx.font = '900 25px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.miterLimit = 2;
    ctx.lineWidth = 5;
    ctx.strokeStyle = PALETTE.ink;
    ctx.strokeText(label, btn.x + btn.w * 0.5, btn.y + lift + btn.h * 0.52);
    ctx.fillStyle = PALETTE.parchment;
    ctx.fillText(label, btn.x + btn.w * 0.5, btn.y + lift + btn.h * 0.52);
    ctx.restore();
  }

  _drawStar(ctx, x, y, r, earned) {
    ctx.save();
    ctx.translate(x, y);
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = -Math.PI * 0.5 + (i * Math.PI) / 5;
      const rad = i % 2 === 0 ? r : r * 0.46;
      const px = Math.cos(a) * rad;
      const py = Math.sin(a) * rad;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fillStyle = earned ? PALETTE.harvestGold : '#D9C8AA';
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 3;
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }
}
