import { CANVAS, PHYSICS } from './config.js';

const PREVENT_KEYS = new Set([
  'ArrowUp',
  'ArrowDown',
  'ArrowLeft',
  'ArrowRight',
  'Space',
]);

export class InputController {
  constructor(canvas) {
    this.canvas = canvas;
    this.keys = new Set();
    this.pressed = new Set();

    this.pointerX = CANVAS.width * 0.5;
    this.pointerY = CANVAS.height * 0.5;
    this.pointerInside = false;
    this.mouseSteering = false;
    this.mouseLeftDown = false;
    this.mouseRightDown = false;

    this.jumpBuffer = 0;
    this.dashBuffer = 0;
    this.buttons = [];
    this.hoveredButtonId = null;
    this.pendingClicks = [];
    this.onFirstGesture = null;
    this._gestureFired = false;

    this._onKeyDown = this._handleKeyDown.bind(this);
    this._onKeyUp = this._handleKeyUp.bind(this);
    this._onMouseMove = this._handleMouseMove.bind(this);
    this._onMouseDown = this._handleMouseDown.bind(this);
    this._onMouseUp = this._handleMouseUp.bind(this);
    this._onMouseLeave = this._handleMouseLeave.bind(this);
    this._onContextMenu = (e) => e.preventDefault();
    this._onBlur = this._handleBlur.bind(this);

    window.addEventListener('keydown', this._onKeyDown, { passive: false });
    window.addEventListener('keyup', this._onKeyUp);
    window.addEventListener('blur', this._onBlur);
    canvas.addEventListener('mousemove', this._onMouseMove);
    canvas.addEventListener('mousedown', this._onMouseDown);
    window.addEventListener('mouseup', this._onMouseUp);
    canvas.addEventListener('mouseleave', this._onMouseLeave);
    canvas.addEventListener('contextmenu', this._onContextMenu);
  }

  _triggerGesture() {
    if (!this._gestureFired) {
      this._gestureFired = true;
      if (this.onFirstGesture) this.onFirstGesture();
    }
  }

  _toLogical(clientX, clientY) {
    const rect = this.canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) {
      return { x: this.pointerX, y: this.pointerY };
    }
    return {
      x: ((clientX - rect.left) / rect.width) * CANVAS.width,
      y: ((clientY - rect.top) / rect.height) * CANVAS.height,
    };
  }

  _handleKeyDown(e) {
    this._triggerGesture();
    if (PREVENT_KEYS.has(e.code)) {
      e.preventDefault();
    }
    if (!this.keys.has(e.code)) {
      this.pressed.add(e.code);
      if (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'KeyW') {
        this.jumpBuffer = PHYSICS.jumpBuffer;
      }
      if (e.code === 'ShiftLeft' || e.code === 'ShiftRight' || e.code === 'KeyE') {
        this.dashBuffer = PHYSICS.dashBuffer;
      }
    }
    if (
      e.code === 'ArrowLeft' ||
      e.code === 'ArrowRight' ||
      e.code === 'KeyA' ||
      e.code === 'KeyD'
    ) {
      this.mouseSteering = false;
    }
    this.keys.add(e.code);
  }

  _handleKeyUp(e) {
    this.keys.delete(e.code);
  }

  _handleMouseMove(e) {
    const pt = this._toLogical(e.clientX, e.clientY);
    this.pointerX = pt.x;
    this.pointerY = pt.y;
    this.pointerInside = true;
    this.mouseSteering = true;
    this._updateHover();
  }

  _handleMouseDown(e) {
    this._triggerGesture();
    const pt = this._toLogical(e.clientX, e.clientY);
    this.pointerX = pt.x;
    this.pointerY = pt.y;
    this.pointerInside = true;
    this._updateHover();

    if (e.button === 0) {
      const hit = this._hitButton(pt.x, pt.y);
      if (hit) {
        this.pendingClicks.push(hit.id);
        return;
      }
      this.mouseLeftDown = true;
      this.mouseSteering = true;
      this.jumpBuffer = PHYSICS.jumpBuffer;
    } else if (e.button === 2) {
      this.mouseRightDown = true;
      this.mouseSteering = true;
      this.dashBuffer = PHYSICS.dashBuffer;
    }
  }

  _handleMouseUp(e) {
    if (e.button === 0) this.mouseLeftDown = false;
    if (e.button === 2) this.mouseRightDown = false;
  }

  _handleMouseLeave() {
    this.pointerInside = false;
    this.hoveredButtonId = null;
    this.canvas.style.cursor = 'default';
  }

  _handleBlur() {
    this.keys.clear();
    this.pressed.clear();
    this.mouseLeftDown = false;
    this.mouseRightDown = false;
  }

  setButtons(buttons) {
    this.buttons = buttons;
    this._updateHover();
  }

  _hitButton(x, y) {
    for (let i = this.buttons.length - 1; i >= 0; i--) {
      const b = this.buttons[i];
      if (x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) {
        return b;
      }
    }
    return null;
  }

  _updateHover() {
    const hit = this.pointerInside ? this._hitButton(this.pointerX, this.pointerY) : null;
    this.hoveredButtonId = hit ? hit.id : null;
    this.canvas.style.cursor = hit ? 'pointer' : 'default';
  }

  stepTimers(dt) {
    if (this.jumpBuffer > 0) this.jumpBuffer = Math.max(0, this.jumpBuffer - dt);
    if (this.dashBuffer > 0) this.dashBuffer = Math.max(0, this.dashBuffer - dt);
  }

  consumeJumpBuffer() {
    if (this.jumpBuffer > 0) {
      this.jumpBuffer = 0;
      return true;
    }
    return false;
  }

  consumeDashBuffer() {
    if (this.dashBuffer > 0) {
      this.dashBuffer = 0;
      return true;
    }
    return false;
  }

  wasPressed(code) {
    return this.pressed.has(code);
  }

  consumeClick(id) {
    const idx = this.pendingClicks.indexOf(id);
    if (idx !== -1) {
      this.pendingClicks.splice(idx, 1);
      return true;
    }
    return false;
  }

  endFrame() {
    this.pressed.clear();
    this.pendingClicks.length = 0;
  }

  isJumpHeld() {
    return (
      this.keys.has('Space') ||
      this.keys.has('ArrowUp') ||
      this.keys.has('KeyW') ||
      this.mouseLeftDown
    );
  }

  isHideHeld(nearCover) {
    if (this.keys.has('ArrowDown') || this.keys.has('KeyS')) return true;
    if (this.mouseRightDown && nearCover) return true;
    return false;
  }

  getMoveAxis(turkeyScreenX) {
    let dir = 0;
    if (this.keys.has('ArrowLeft') || this.keys.has('KeyA')) dir -= 1;
    if (this.keys.has('ArrowRight') || this.keys.has('KeyD')) dir += 1;
    if (dir !== 0) return dir;

    if (this.mouseSteering && this.pointerInside) {
      const delta = this.pointerX - turkeyScreenX;
      if (Math.abs(delta) > 30) {
        return Math.max(-1, Math.min(1, delta / 110));
      }
    }
    return 0;
  }
}
