import { CANVAS, WORLD } from './config.js';

export function createRng(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6D2B79F5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export class World {
  constructor(seed = 202611, endless = false) {
    this.seed = seed;
    this.endless = endless;
    this.reset(seed, endless);
  }

  reset(seed = this.seed, endless = false) {
    this.seed = seed;
    this.endless = endless;
    this.rng = createRng(seed);
    this.cameraX = 0;
    this.distanceMeters = 0;
    this.stageIndex = 0;
    this.lastAnnouncedStage = 0;
    this.lap = 0;

    this.platforms = [];
    this.covers = [];
    this.collectibles = [];
    this.props = [];
    this.hazardSpecs = [];

    this.startX = 260;
    this.generatedUntilX = 520;
    this.goalX = this.startX + WORLD.totalDistance * WORLD.pixelsPerMeter;
    this.chunkCount = 0;

    this._seedStarterZone();
    this.ensureGenerated(2400);
  }

  _seedStarterZone() {
    const gy = CANVAS.groundY;
    this.covers.push({
      x: 560,
      y: gy - 58,
      w: 84,
      h: 58,
      kind: 'hay',
      stage: 0,
    });
    this._addCornArc(660, gy - 44, 4, 46, 54);
    this.platforms.push({
      x: 880,
      y: gy - 72,
      w: 132,
      h: 22,
      kind: 'fence',
      stage: 0,
    });
    this.collectibles.push({
      x: 946,
      y: gy - 114,
      kind: 'cranberry',
      collected: false,
      bobPhase: 0.4,
    });
    this.generatedUntilX = 1120;
  }

  _addCornArc(startX, baseY, count, stepX, arcHeight) {
    for (let i = 0; i < count; i++) {
      const t = count > 1 ? i / (count - 1) : 0.5;
      const arc = Math.sin(t * Math.PI) * arcHeight;
      this.collectibles.push({
        x: startX + i * stepX,
        y: baseY - arc,
        kind: 'corn',
        collected: false,
        bobPhase: i * 0.65,
      });
    }
  }

  getStageForX(worldX) {
    const meters = Math.max(0, (worldX - this.startX) / WORLD.pixelsPerMeter);
    const wrapped = this.endless ? meters % WORLD.totalDistance : Math.min(meters, WORLD.totalDistance - 0.1);
    if (wrapped < 400) return 0;
    if (wrapped < 800) return 1;
    return 2;
  }

  getStageBlend(worldX) {
    const meters = Math.max(0, (worldX - this.startX) / WORLD.pixelsPerMeter);
    const modM = this.endless ? meters % WORLD.totalDistance : meters;
    if (modM >= 375 && modM <= 425) {
      return { from: 0, to: 1, t: (modM - 375) / 50 };
    }
    if (modM >= 775 && modM <= 825) {
      return { from: 1, to: 2, t: (modM - 775) / 50 };
    }
    const idx = this.getStageForX(worldX);
    return { from: idx, to: idx, t: 0 };
  }

  ensureGenerated(targetX) {
    const maxStop = this.endless ? targetX : Math.min(targetX, this.goalX - 240);
    while (this.generatedUntilX < maxStop) {
      this._buildNextChunk();
    }
  }

  _buildNextChunk() {
    const x = this.generatedUntilX;
    const stage = this.getStageForX(x);
    const meters = x / WORLD.pixelsPerMeter;
    const gy = CANVAS.groundY;
    const r = this.rng();
    this.chunkCount++;

    const chunkWidth = stage === 0 ? 540 : stage === 1 ? 510 : 480;

    // Early farmyard outdoor roasting pit near 250m-360m so oven mechanic is introduced in Stage 1
    if (stage === 0 && meters > 240 && meters < 375 && this.chunkCount % 2 === 0) {
      this.hazardSpecs.push({
        type: 'oven',
        kind: 'pit',
        x: x + 230,
        y: gy,
        phaseOffset: this.rng() * 3.5,
      });
      this.platforms.push({
        x: x + 70,
        y: gy - 78,
        w: 118,
        h: 22,
        kind: 'haystack',
        stage: 0,
      });
      this._addCornArc(x + 170, gy - 110, 4, 48, 52);
      this.covers.push({
        x: x + 390,
        y: gy - 58,
        w: 84,
        h: 58,
        kind: 'hay',
        stage: 0,
      });
      this.generatedUntilX = x + chunkWidth;
      return;
    }

    if (stage === 0) {
      if (r < 0.38) {
        this.platforms.push({
          x: x + 90,
          y: gy - 84,
          w: 138,
          h: 22,
          kind: 'haystack',
          stage: 0,
        });
        this._addCornArc(x + 95, gy - 122, 3, 48, 28);
        this.covers.push({
          x: x + 315,
          y: gy - 58,
          w: 86,
          h: 58,
          kind: 'hay',
          stage: 0,
        });
      } else if (r < 0.72) {
        this.platforms.push({
          x: x + 80,
          y: gy - 72,
          w: 118,
          h: 20,
          kind: 'fence',
          stage: 0,
        });
        this.platforms.push({
          x: x + 255,
          y: gy - 134,
          w: 134,
          h: 22,
          kind: 'haystack',
          stage: 0,
        });
        this.collectibles.push({
          x: x + 322,
          y: gy - 178,
          kind: 'cranberry',
          collected: false,
          bobPhase: this.rng() * 6,
        });
        this._addCornArc(x + 85, gy - 108, 3, 46, 22);
      } else {
        this.covers.push({
          x: x + 115,
          y: gy - 58,
          w: 84,
          h: 58,
          kind: 'hay',
          stage: 0,
        });
        this.platforms.push({
          x: x + 285,
          y: gy - 92,
          w: 140,
          h: 22,
          kind: 'fence',
          stage: 0,
        });
        this._addCornArc(x + 265, gy - 130, 4, 44, 34);
      }
    } else if (stage === 1) {
      if (r < 0.4) {
        this.hazardSpecs.push({
          type: 'oven',
          kind: 'stove',
          x: x + 225,
          y: gy,
          phaseOffset: this.rng() * 3.8,
        });
        this.platforms.push({
          x: x + 65,
          y: gy - 98,
          w: 126,
          h: 22,
          kind: 'crate',
          stage: 1,
        });
        this.platforms.push({
          x: x + 250,
          y: gy - 166,
          w: 146,
          h: 20,
          kind: 'loft',
          stage: 1,
        });
        this.collectibles.push({
          x: x + 322,
          y: gy - 208,
          kind: 'cranberry',
          collected: false,
          bobPhase: this.rng() * 6,
        });
        this._addCornArc(x + 150, gy - 135, 3, 46, 36);
      } else if (r < 0.72) {
        this.covers.push({
          x: x + 95,
          y: gy - 64,
          w: 76,
          h: 64,
          kind: 'barrel',
          stage: 1,
        });
        this.hazardSpecs.push({
          type: 'dropper',
          x: x + 275,
          y: 112,
        });
        this.platforms.push({
          x: x + 335,
          y: gy - 92,
          w: 132,
          h: 22,
          kind: 'crate',
          stage: 1,
        });
        this._addCornArc(x + 220, gy - 58, 4, 44, 48);
      } else {
        this.platforms.push({
          x: x + 70,
          y: gy - 84,
          w: 116,
          h: 22,
          kind: 'crate',
          stage: 1,
        });
        this.platforms.push({
          x: x + 230,
          y: gy - 150,
          w: 155,
          h: 20,
          kind: 'loft',
          stage: 1,
        });
        this.covers.push({
          x: x + 370,
          y: gy - 64,
          w: 76,
          h: 64,
          kind: 'barrel',
          stage: 1,
        });
        this._addCornArc(x + 238, gy - 186, 4, 42, 24);
      }
    } else {
      // Stage 3: Thanksgiving Kitchen
      if (r < 0.36) {
        this.hazardSpecs.push({
          type: 'oven',
          kind: 'brickOven',
          x: x + 215,
          y: gy,
          phaseOffset: this.rng() * 3.5,
        });
        this.platforms.push({
          x: x + 55,
          y: gy - 96,
          w: 138,
          h: 22,
          kind: 'counter',
          stage: 2,
        });
        this.platforms.push({
          x: x + 260,
          y: gy - 168,
          w: 136,
          h: 18,
          kind: 'shelf',
          stage: 2,
        });
        this.collectibles.push({
          x: x + 328,
          y: gy - 210,
          kind: 'cranberry',
          collected: false,
          bobPhase: this.rng() * 6,
        });
        this._addCornArc(x + 150, gy - 140, 3, 48, 44);
      } else if (r < 0.68) {
        this.platforms.push({
          x: x + 85,
          y: gy - 94,
          w: 175,
          h: 24,
          kind: 'counter',
          stage: 2,
        });
        this.hazardSpecs.push({
          type: 'chopper',
          x: x + 175,
          y: gy - 94,
          phaseOffset: this.rng() * 3.0,
        });
        this.hazardSpecs.push({
          type: 'gravy',
          x: x + 315,
          y: gy,
          w: 96,
        });
        this.covers.push({
          x: x + 390,
          y: gy - 62,
          w: 78,
          h: 62,
          kind: 'sack',
          stage: 2,
        });
        this._addCornArc(x + 275, gy - 66, 3, 46, 54);
      } else {
        this.covers.push({
          x: x + 85,
          y: gy - 62,
          w: 78,
          h: 62,
          kind: 'sack',
          stage: 2,
        });
        this.hazardSpecs.push({
          type: 'dropper',
          x: x + 215,
          y: 108,
        });
        this.hazardSpecs.push({
          type: 'oven',
          kind: 'brickOven',
          x: x + 340,
          y: gy,
          phaseOffset: this.rng() * 3.5,
        });
        this.platforms.push({
          x: x + 235,
          y: gy - 134,
          w: 132,
          h: 20,
          kind: 'shelf',
          stage: 2,
        });
        this._addCornArc(x + 240, gy - 172, 3, 44, 28);
      }
    }

    this.generatedUntilX = x + chunkWidth;
  }

  consumeHazardSpecs(upToX) {
    const out = [];
    for (let i = this.hazardSpecs.length - 1; i >= 0; i--) {
      if (this.hazardSpecs[i].x <= upToX) {
        out.push(this.hazardSpecs[i]);
        this.hazardSpecs.splice(i, 1);
      }
    }
    return out;
  }

  pruneBehind(minX) {
    this.platforms = this.platforms.filter((p) => p.x + p.w > minX);
    this.covers = this.covers.filter((c) => c.x + c.w > minX);
    this.collectibles = this.collectibles.filter((c) => !c.collected && c.x > minX);
  }

  updateCamera(turkeyX, dt) {
    const desired = Math.max(0, turkeyX - CANVAS.cameraLead);
    const maxCam = this.endless ? desired : Math.min(desired, this.goalX - CANVAS.width + 240);
    this.cameraX += (maxCam - this.cameraX) * Math.min(1, dt * 8.5);
    this.distanceMeters = Math.max(0, (turkeyX - this.startX) / WORLD.pixelsPerMeter);
    this.stageIndex = this.getStageForX(turkeyX);
    if (this.endless) {
      this.lap = Math.floor(this.distanceMeters / WORLD.totalDistance);
    }
    this.ensureGenerated(this.cameraX + CANVAS.width + 1100);
    this.pruneBehind(this.cameraX - 420);
  }
}
