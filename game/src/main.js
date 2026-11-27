import { AudioEngine } from './audio.js';
import { CANVAS, PALETTE, PHYSICS, SCORING, WORLD } from './config.js';
import { Farmer } from './farmer.js';
import { HazardManager } from './hazards.js';
import { HudPainter } from './hud.js';
import { InputController } from './input.js';
import { ParticleSystem } from './particles.js';
import { Renderer } from './renderer.js';
import { Turkey } from './turkey.js';
import { World } from './world.js';

const STORAGE_KEY = 'gobble_break_records_v1';

class SafeStore {
  constructor() {
    this.mem = { bestScore: 0, bestTime: null, bestStars: 0 };
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') {
          this.mem.bestScore = Number(parsed.bestScore) || 0;
          this.mem.bestTime = typeof parsed.bestTime === 'number' ? parsed.bestTime : null;
          this.mem.bestStars = Number(parsed.bestStars) || 0;
        }
      }
    } catch {
      // Restricted browser storage falls back to in-memory records
    }
  }

  get() {
    return { ...this.mem };
  }

  save(score, elapsedSec, stars) {
    let changed = false;
    if (score > this.mem.bestScore) {
      this.mem.bestScore = Math.floor(score);
      changed = true;
    }
    if (elapsedSec !== null && (this.mem.bestTime === null || elapsedSec < this.mem.bestTime)) {
      this.mem.bestTime = elapsedSec;
      changed = true;
    }
    if (stars > this.mem.bestStars) {
      this.mem.bestStars = stars;
      changed = true;
    }
    if (changed) {
      try {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(this.mem));
      } catch {
        // Ignore storage write errors
      }
    }
    return this.get();
  }
}

class GobbleBreakGame {
  constructor(canvas, srStatus) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.srStatus = srStatus;

    this.store = new SafeStore();
    this.input = new InputController(canvas);
    this.audio = new AudioEngine();
    this.world = new World(202611, false);
    this.turkey = new Turkey();
    this.farmer = new Farmer();
    this.hazards = new HazardManager();
    this.particles = new ParticleSystem();
    this.renderer = new Renderer();
    this.hud = new HudPainter();

    this.input.onFirstGesture = () => this.audio.unlock();

    this.screen = 'title';
    this.paused = false;
    this.sceneFreeze = false;

    this.score = 0;
    this.combo = 1;
    this.comboTimer = 0;
    this.maxDistance = 0;
    this.elapsedSec = 0;
    this.closeShaves = 0;
    this.stagesCleared = 0;
    this.titleTime = 0;
    this.leafSpawnTimer = 0;

    this.summary = {
      score: 0,
      distance: 0,
      elapsedSec: 0,
      closeShaves: 0,
      lives: 3,
      stars: 1,
      stageIndex: 0,
      bestScore: this.store.get().bestScore,
    };

    this.baseSeed = 202611;
    this.accumulator = 0;
    this.lastTs = 0;

    this._configureCanvas();
    window.addEventListener('resize', () => this._configureCanvas());
    this._applyQueryParams();
  }

  _configureCanvas() {
    const dpr = Math.max(1, Math.min(2, window.devicePixelRatio || 1));
    this.canvas.width = Math.round(CANVAS.width * dpr);
    this.canvas.height = Math.round(CANVAS.height * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  _announce(msg) {
    if (this.srStatus) {
      this.srStatus.textContent = msg;
    }
  }

  _applyQueryParams() {
    const params = new URLSearchParams(window.location.search);
    const seedParam = Number(params.get('seed'));
    if (Number.isFinite(seedParam) && seedParam > 0) {
      this.baseSeed = Math.floor(seedParam);
    }

    const scene = params.get('scene');
    if (!scene) {
      this._seedTitleParticles();
      return;
    }

    if (scene === 'title') {
      this.screen = 'title';
      this.titleTime = 0.52;
      this._seedTitleParticles();
      this.sceneFreeze = true;
    } else if (scene === 'farmyard') {
      this._setupFarmyardPreview();
    } else if (scene === 'kitchen') {
      this._setupKitchenPreview();
    } else if (scene === 'escaped') {
      this._setupEscapedPreview();
    } else if (scene === 'caught') {
      this._setupCaughtPreview();
    }
  }

  _seedTitleParticles() {
    this.particles.reset();
    for (let i = 0; i < 8; i++) {
      this.particles.spawnLeaf(110 + i * 112, 70 + (i % 3) * 90, true);
    }
    this.particles.spawnFeathers(420, 412, 7, 90, -45);
    this.particles.spawnEmbers(762, 436, 9, -1);
  }

  _setupFarmyardPreview() {
    this.startRun(false, this.baseSeed);
    const baseM = 290;
    const tx = baseM * WORLD.pixelsPerMeter;
    this.world.cameraX = tx - 395;
    this.world.distanceMeters = baseM;
    this.world.stageIndex = 0;
    this.world.platforms = [
      { x: tx - 210, y: CANVAS.groundY - 76, w: 124, h: 20, kind: 'fence', stage: 0 },
      { x: tx + 210, y: CANVAS.groundY - 84, w: 140, h: 22, kind: 'haystack', stage: 0 },
    ];
    this.world.covers = [
      { x: tx + 110, y: CANVAS.groundY - 58, w: 86, h: 58, kind: 'hay', stage: 0 },
    ];
    this.world.collectibles = [
      { x: tx + 60, y: CANVAS.groundY - 122, kind: 'corn', collected: false, bobPhase: 0.2 },
      { x: tx + 106, y: CANVAS.groundY - 154, kind: 'corn', collected: false, bobPhase: 0.7 },
      { x: tx + 154, y: CANVAS.groundY - 166, kind: 'corn', collected: false, bobPhase: 1.2 },
      { x: tx + 202, y: CANVAS.groundY - 148, kind: 'corn', collected: false, bobPhase: 1.7 },
      { x: tx + 278, y: CANVAS.groundY - 126, kind: 'cranberry', collected: false, bobPhase: 0.5 },
    ];

    this.turkey.x = tx;
    this.turkey.y = CANVAS.groundY - 122;
    this.turkey.vx = 325;
    this.turkey.vy = 60;
    this.turkey.onGround = false;
    this.turkey.flutterActive = true;
    this.turkey.wingPhase = 1.1;
    this.turkey.lives = 3;
    this.turkey.stamina = 84;
    this.turkey.eyeTargetX = tx - 210;
    this.turkey.eyeTargetY = CANVAS.groundY - 70;

    this.farmer.x = tx - 228;
    this.farmer.y = CANVAS.groundY;
    this.farmer.state = 'chasing';
    this.farmer.chefMode = false;
    this.farmer.runCycle = 1.2;
    this.farmer.alertBadge = '!';
    this.farmer.alertTimer = 1.0;

    this.hazards.reset();
    this.hazards.ovens.push({
      kind: 'pit',
      x: tx - 38,
      y: CANVAS.groundY,
      w: 84,
      h: 44,
      timer: 3.1,
      phase: 'erupting',
      doorAngle: 0,
      heatLevel: 1,
    });
    this.hazards.knives.push({
      kind: 'thrown',
      x: tx + 34,
      y: CANVAS.groundY - 196,
      vx: 390,
      dir: 1,
      warnTimer: 0,
      angle: 0.65,
      life: 2,
    });

    this.particles.reset();
    this.particles.spawnFeathers(tx - 24, CANVAS.groundY - 108, 6, 85, -40);
    this.particles.spawnEmbers(tx + 4, CANVAS.groundY - 62, 10, 0);
    this.particles.spawnLeaf(180, 145, true);
    this.particles.spawnLeaf(690, 130, true);
    this.particles.spawnLeaf(835, 220, true);

    this.score = 1450;
    this.combo = 3;
    this.comboTimer = 3.5;
    this.maxDistance = baseM;
    this.sceneFreeze = true;
  }

  _setupKitchenPreview() {
    this.startRun(false, this.baseSeed);
    const baseM = 980;
    const tx = baseM * WORLD.pixelsPerMeter;
    this.world.cameraX = tx - 435;
    this.world.distanceMeters = baseM;
    this.world.stageIndex = 2;
    this.world.platforms = [
      { x: tx - 105, y: CANVAS.groundY - 122, w: 205, h: 24, kind: 'counter', stage: 2 },
      { x: tx + 195, y: CANVAS.groundY - 178, w: 144, h: 18, kind: 'shelf', stage: 2 },
    ];
    this.world.covers = [
      { x: tx + 310, y: CANVAS.groundY - 62, w: 78, h: 62, kind: 'sack', stage: 2 },
    ];
    this.world.collectibles = [
      { x: tx + 165, y: CANVAS.groundY - 172, kind: 'corn', collected: false, bobPhase: 0.4 },
      { x: tx + 215, y: CANVAS.groundY - 216, kind: 'cranberry', collected: false, bobPhase: 1.0 },
      { x: tx + 266, y: CANVAS.groundY - 216, kind: 'corn', collected: false, bobPhase: 1.5 },
    ];

    this.turkey.x = tx;
    this.turkey.y = CANVAS.groundY - 146;
    this.turkey.vx = 600;
    this.turkey.vy = -40;
    this.turkey.onGround = false;
    this.turkey.dashTimer = 0.2;
    this.turkey.lives = 2;
    this.turkey.stamina = 48;
    this.turkey.eyeTargetX = tx + 110;
    this.turkey.eyeTargetY = CANVAS.groundY - 95;

    this.farmer.x = tx - 265;
    this.farmer.y = CANVAS.groundY;
    this.farmer.state = 'lunging';
    this.farmer.lungeWindup = 0.35;
    this.farmer.lungeDir = 1;
    this.farmer.chefMode = true;
    this.farmer.alertBadge = '!';
    this.farmer.alertTimer = 1.0;

    this.hazards.reset();
    this.hazards.ovens.push({
      kind: 'brickOven',
      x: tx + 132,
      y: CANVAS.groundY,
      w: 110,
      h: 116,
      timer: 3.1,
      phase: 'erupting',
      doorAngle: 0.96,
      heatLevel: 1,
    });
    this.hazards.knives.push({
      kind: 'chopper',
      x: tx - 28,
      y: CANVAS.groundY - 122,
      baseY: CANVAS.groundY - 122,
      timer: 1.35,
      angle: -0.78,
      glint: 0.9,
      active: true,
    });
    this.hazards.knives.push({
      kind: 'thrown',
      x: tx + 265,
      y: CANVAS.groundY - 255,
      vx: -380,
      dir: -1,
      warnTimer: 0,
      angle: -0.9,
      life: 2,
    });
    this.hazards.gravySpills.push({
      x: tx - 140,
      y: CANVAS.groundY,
      w: 100,
      h: 14,
    });

    this.particles.reset();
    this.particles.spawnFeathers(tx - 46, CANVAS.groundY - 166, 10, 115, -80);
    this.particles.spawnStreak(tx - 38, CANVAS.groundY - 160, 62, PALETTE.harvestGold);
    this.particles.spawnStreak(tx - 54, CANVAS.groundY - 178, 48, PALETTE.glintWhite);
    this.particles.spawnEmbers(tx + 96, CANVAS.groundY - 62, 12, -1);
    this.particles.spawnCallout(tx + 12, CANVAS.groundY - 242, 'CLOSE SHAVE! +100', PALETTE.harvestGold);

    this.score = 5280;
    this.combo = 4;
    this.comboTimer = 3.2;
    this.maxDistance = baseM;
    this.sceneFreeze = true;
  }

  _setupEscapedPreview() {
    this.screen = 'escaped';
    this.summary = {
      score: 7450,
      distance: WORLD.totalDistance,
      elapsedSec: 68,
      closeShaves: 9,
      lives: 3,
      stars: 3,
      stageIndex: 2,
      bestScore: 7450,
    };
    this.particles.reset();
    for (let i = 0; i < 12; i++) {
      this.particles.spawnLeaf(65 + i * 78, 48 + (i % 4) * 118, true);
    }
    this.sceneFreeze = true;
  }

  _setupCaughtPreview() {
    this.screen = 'caught';
    this.summary = {
      score: 3120,
      distance: 642,
      elapsedSec: 41,
      closeShaves: 4,
      lives: 0,
      stars: 0,
      stageIndex: 1,
      bestScore: Math.max(3120, this.store.get().bestScore),
    };
    this.sceneFreeze = true;
  }

  startRun(endless = false, seed = this.baseSeed) {
    this.sceneFreeze = false;
    this.screen = 'playing';
    this.paused = false;

    this.world.reset(seed, endless);
    this.turkey.reset(260);
    this.farmer.reset(64);
    this.hazards.reset();
    this.particles.reset();

    this.score = 0;
    this.combo = 1;
    this.comboTimer = 0;
    this.maxDistance = 0;
    this.elapsedSec = 0;
    this.closeShaves = 0;
    this.stagesCleared = 0;

    this.audio.setMusicState(true, 0);
    this._announce(endless ? 'Endless Encore started' : 'Escape run started in Pumpkin Farmyard');
  }

  _awardSkillBonus(basePoints, label, x, y, color) {
    const earned = basePoints * this.combo;
    this.score += earned;
    this.combo = Math.min(SCORING.maxCombo, this.combo + 1);
    this.comboTimer = SCORING.comboDecay;
    this.particles.spawnCallout(x, y, `${label} +${earned}`, color);
    this.particles.spawnSparkles(x, y + 18, color, 6);
  }

  _finishCaught() {
    this.screen = 'caught';
    this.turkey.dizzy = true;
    const records = this.store.save(this.score, null, 0);
    this.summary = {
      score: Math.floor(this.score),
      distance: this.world.distanceMeters,
      elapsedSec: this.elapsedSec,
      closeShaves: this.closeShaves,
      lives: 0,
      stars: 0,
      stageIndex: this.world.stageIndex,
      bestScore: records.bestScore,
    };
    this.audio.setMusicState(false, 0);
    this.audio.playCaught();
    this._announce(`Caught at ${Math.floor(this.world.distanceMeters)} meters. Score ${Math.floor(this.score)}.`);
  }

  _finishEscaped() {
    this.screen = 'escaped';
    const lifeBonus = this.turkey.lives * SCORING.lifeRemainingBonus;
    this.score += SCORING.stageClearBonus + lifeBonus;

    let stars = 1;
    if (this.score >= SCORING.starThresholds.threeStarScore && this.turkey.lives >= 2) {
      stars = 3;
    } else if (this.score >= SCORING.starThresholds.twoStarScore || this.turkey.lives >= 2) {
      stars = 2;
    }

    const records = this.store.save(this.score, this.elapsedSec, stars);
    this.summary = {
      score: Math.floor(this.score),
      distance: WORLD.totalDistance,
      elapsedSec: this.elapsedSec,
      closeShaves: this.closeShaves,
      lives: this.turkey.lives,
      stars,
      stageIndex: 2,
      bestScore: records.bestScore,
    };

    for (let i = 0; i < 14; i++) {
      this.particles.spawnLeaf(60 + Math.random() * 840, Math.random() * 240, true);
    }
    this.audio.setMusicState(false, 2);
    this.audio.playVictory();
    this._announce(`Escaped to Freedom! Final score ${Math.floor(this.score)} with ${stars} stars.`);
  }

  _handleGlobalInputs() {
    if (this.input.wasPressed('KeyM') || this.input.consumeClick('mute')) {
      const muted = this.audio.toggleMute();
      this._announce(muted ? 'Audio muted' : 'Audio unmuted');
    }

    if (this.screen === 'title') {
      if (
        this.input.consumeClick('start') ||
        this.input.wasPressed('Enter') ||
        this.input.wasPressed('Space')
      ) {
        this.startRun(false, this.baseSeed);
      }
      return;
    }

    if (this.screen === 'playing') {
      if (
        this.input.wasPressed('KeyP') ||
        this.input.wasPressed('Escape') ||
        this.input.consumeClick('pause')
      ) {
        this.paused = !this.paused;
        this.audio.setMusicState(!this.paused, this.world.stageIndex);
        this._announce(this.paused ? 'Game paused' : 'Game resumed');
      }
      if (this.paused) {
        if (this.input.consumeClick('resume')) {
          this.paused = false;
          this.audio.setMusicState(true, this.world.stageIndex);
        } else if (this.input.consumeClick('restart') || this.input.wasPressed('KeyR')) {
          this.startRun(this.world.endless, this.baseSeed);
        }
      }
      return;
    }

    if (this.screen === 'caught' || this.screen === 'escaped') {
      if (
        this.input.consumeClick('restart') ||
        this.input.wasPressed('KeyR') ||
        this.input.wasPressed('Enter')
      ) {
        this.startRun(false, this.baseSeed);
      } else if (this.screen === 'escaped' && this.input.consumeClick('endless')) {
        this.startRun(true, this.baseSeed + 7);
      }
    }
  }

  step(dt) {
    this.input.stepTimers(dt);
    this._handleGlobalInputs();

    if (this.sceneFreeze) {
      this.input.endFrame();
      return;
    }

    if (this.screen === 'title') {
      this.titleTime += dt;
      this.leafSpawnTimer += dt;
      if (this.leafSpawnTimer > 0.65) {
        this.leafSpawnTimer = 0;
        this.particles.spawnLeaf(CANVAS.width + 20, 40 + Math.random() * 260, true);
      }
      if (Math.random() < 0.25) {
        this.particles.spawnEmbers(775, 446, 1, -1);
      }
      this.particles.update(dt);
      this.input.endFrame();
      return;
    }

    if (this.screen === 'escaped' || this.screen === 'caught') {
      if (this.screen === 'escaped') {
        this.leafSpawnTimer += dt;
        if (this.leafSpawnTimer > 0.4) {
          this.leafSpawnTimer = 0;
          this.particles.spawnLeaf(Math.random() * CANVAS.width, -14, true);
        }
      }
      this.particles.update(dt);
      this.input.endFrame();
      return;
    }

    if (this.paused) {
      this.input.endFrame();
      return;
    }

    // Active gameplay update
    if (this.particles.hitStop > 0) {
      this.particles.hitStop = Math.max(0, this.particles.hitStop - dt);
      this.particles.update(dt * 0.35);
      this.input.endFrame();
      return;
    }

    this.elapsedSec += dt;

    // Combo decay
    if (this.combo > 1) {
      this.comboTimer -= dt;
      if (this.comboTimer <= 0) {
        this.combo = 1;
      }
    }

    // Spawn scheduled hazards from world chunks
    const newSpecs = this.world.consumeHazardSpecs(this.world.cameraX + CANVAS.width + 240);
    if (newSpecs.length > 0) {
      this.hazards.ingestSpecs(newSpecs);
    }

    const prevLives = this.turkey.lives;

    // Update Barnaby
    this.turkey.update(dt, this.input, this.world, this.particles, this.audio, {
      onExitHide: () => {
        if (this.farmer.state === 'searching' && !this.farmer.isBeamOnTurkey(this.turkey)) {
          this._awardSkillBonus(
            SCORING.stealthSlipPoints,
            'SLIPPED PAST!',
            this.turkey.x,
            this.turkey.y - 72,
            PALETTE.mint,
          );
          this.farmer.triggerBaffled(this.particles);
          this.audio.playStealthSlip();
        }
      },
    });

    // Update world camera & stage transitions
    this.world.updateCamera(this.turkey.x, dt);
    if (this.world.distanceMeters > this.maxDistance) {
      const gained = this.world.distanceMeters - this.maxDistance;
      this.score += gained * SCORING.distanceRate;
      this.maxDistance = this.world.distanceMeters;
    }

    // Stage clear bonuses
    const stageCount = Math.floor(this.world.distanceMeters / WORLD.stageLength);
    if (stageCount > this.stagesCleared && (this.world.endless || stageCount < 3)) {
      this.stagesCleared = stageCount;
      this.score += SCORING.stageClearBonus;
      const stageName = WORLD.stages[this.world.stageIndex].name;
      this.particles.spawnCallout(
        this.turkey.x,
        this.turkey.y - 90,
        `${stageName.toUpperCase()}! +${SCORING.stageClearBonus}`,
        PALETTE.mint,
      );
      this._announce(`Entered ${stageName}`);
    }
    this.audio.setMusicState(true, this.world.stageIndex);

    // Collectibles pickup
    const tb = this.turkey.getHitbox();
    for (const item of this.world.collectibles) {
      if (item.collected) continue;
      const dx = Math.abs(item.x - (tb.x + tb.w * 0.5));
      const dy = Math.abs(item.y - (tb.y + tb.h * 0.5));
      if (dx < 32 && dy < 34) {
        item.collected = true;
        const isCran = item.kind === 'cranberry';
        const pts = (isCran ? SCORING.cranberryPoints : SCORING.cornPoints) * this.combo;
        this.score += pts;
        this.turkey.stamina = Math.min(
          PHYSICS.staminaMax,
          this.turkey.stamina + (isCran ? SCORING.cranberryStamina : SCORING.cornStamina),
        );
        this.particles.spawnSparkles(item.x, item.y, isCran ? PALETTE.crimson : PALETTE.harvestGold, 6);
        if (isCran) {
          this.particles.spawnCallout(item.x, item.y - 24, `+${pts}`, PALETTE.harvestGold);
        }
        this.audio.playPickup(isCran, this.combo);
      }
    }

    // Update Farmer Bramble & Hazards
    this.farmer.update(dt, this.turkey, this.world, this.hazards, this.particles, this.audio);
    this.hazards.update(dt, this.turkey, this.world, this.particles, this.audio, (gx, gy) => {
      this.closeShaves++;
      this._awardSkillBonus(SCORING.closeShavePoints, 'CLOSE SHAVE!', gx, gy, PALETTE.harvestGold);
      this.audio.playCloseShave();
    });

    // Dynamic eye tracking toward nearest hazard or farmer
    const threat = this.hazards.getNearestThreatPoint(this.turkey);
    if (threat) {
      this.turkey.eyeTargetX = threat.x;
      this.turkey.eyeTargetY = threat.y;
    } else {
      this.turkey.eyeTargetX = this.farmer.x;
      this.turkey.eyeTargetY = this.farmer.y - 68;
    }

    // Ambient outdoor autumn leaves in Stage 1
    if (this.world.stageIndex === 0) {
      this.leafSpawnTimer += dt;
      if (this.leafSpawnTimer > 0.85) {
        this.leafSpawnTimer = 0;
        this.particles.spawnLeaf(CANVAS.width + 20, 72 + Math.random() * 240, true);
      }
    }

    this.particles.update(dt);
    this.audio.update();

    if (this.turkey.lives < prevLives) {
      this.combo = 1;
      this._announce(`Hit taken! ${this.turkey.lives} lives remaining.`);
    }

    if (this.turkey.lives <= 0) {
      this._finishCaught();
    } else if (!this.world.endless && this.world.distanceMeters >= WORLD.totalDistance) {
      this._finishEscaped();
    }

    this.input.endFrame();
  }

  render() {
    const ctx = this.ctx;
    ctx.clearRect(0, 0, CANVAS.width, CANVAS.height);

    let buttons = [];
    if (this.screen === 'title') {
      this.renderer.renderTitleDiorama(ctx, this.titleTime, this.particles);
      buttons = this.hud.drawTitleOverlay(ctx, this.store.get().bestScore, this.input);
    } else if (this.screen === 'escaped') {
      this.renderer.renderFreedomMeadowBackdrop(ctx, this.titleTime + this.elapsedSec, this.particles);
      buttons = this.hud.drawEscapedOverlay(ctx, this.summary, this.renderer, this.input);
    } else {
      this.renderer.time = this.sceneFreeze ? 1.25 : this.elapsedSec;
      this.renderer.renderWorld(
        ctx,
        this.world,
        this.turkey,
        this.farmer,
        this.hazards,
        this.particles,
        0,
      );
      buttons = this.hud.drawGameplayHud(ctx, this, this.input);
      if (this.screen === 'caught') {
        buttons = this.hud.drawCaughtOverlay(ctx, this.summary, this.renderer, this.input);
      } else if (this.paused) {
        buttons = this.hud.drawPauseOverlay(ctx, this.input);
      }
    }

    this.input.setButtons(buttons);
  }

  getDebugSnapshot() {
    return {
      screen: this.screen,
      paused: this.paused,
      score: Math.floor(this.score),
      combo: this.combo,
      distance: Number(this.world.distanceMeters.toFixed(1)),
      stageIndex: this.world.stageIndex,
      endless: this.world.endless,
      muted: this.audio.muted,
      lives: this.turkey.lives,
      stamina: Math.round(this.turkey.stamina),
      hiding: this.turkey.hiding,
      flutterActive: this.turkey.flutterActive,
      dashTimer: Number(this.turkey.dashTimer.toFixed(3)),
      turkeyX: Math.round(this.turkey.x),
      turkeyY: Math.round(this.turkey.y),
      farmerState: this.farmer.state,
      farmerX: Math.round(this.farmer.x),
      ovensCount: this.hazards.ovens.length,
      knivesCount: this.hazards.knives.length,
    };
  }

  loop(ts) {
    if (!this.lastTs) this.lastTs = ts;
    const rawDt = Math.min(0.1, Math.max(0, (ts - this.lastTs) / 1000));
    this.lastTs = ts;

    this.accumulator += rawDt;
    while (this.accumulator >= PHYSICS.dt) {
      this.step(PHYSICS.dt);
      this.accumulator -= PHYSICS.dt;
    }

    this.render();
    requestAnimationFrame((next) => this.loop(next));
  }

  start() {
    this.render();
    requestAnimationFrame((ts) => this.loop(ts));
  }
}

const canvas = document.getElementById('game-canvas');
const srStatus = document.getElementById('sr-status');
const game = new GobbleBreakGame(canvas, srStatus);

Object.defineProperty(window, '__gobbleState', {
  get: () => game.getDebugSnapshot(),
  configurable: false,
});

game.start();
