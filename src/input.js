/**
 * Keyboard input handler for movement, dash, and pause actions.
 */
export class InputHandler {
  constructor() {
    this.keys = new Set();
    this.justPressed = new Set();

    this._onKeyDown = (event) => {
      const code = event.code;
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(code)) {
        event.preventDefault();
      }
      if (!event.repeat && !this.keys.has(code)) {
        this.justPressed.add(code);
      }
      this.keys.add(code);
    };

    this._onKeyUp = (event) => {
      this.keys.delete(event.code);
    };

    this._onBlur = () => {
      this.keys.clear();
      this.justPressed.clear();
    };

    window.addEventListener('keydown', this._onKeyDown);
    window.addEventListener('keyup', this._onKeyUp);
    window.addEventListener('blur', this._onBlur);
  }

  /**
   * Returns a normalized 2D movement vector from WASD / Arrow keys.
   * @returns {{ x: number, y: number }}
   */
  getMovementVector() {
    let x = 0;
    let y = 0;

    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) x -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) x += 1;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) y -= 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) y += 1;

    if (x !== 0 && y !== 0) {
      const inv = 1 / Math.hypot(x, y);
      x *= inv;
      y *= inv;
    }

    return { x, y };
  }

  /**
   * Checks whether a key is currently held down.
   * @param {string} code
   * @returns {boolean}
   */
  isDown(code) {
    return this.keys.has(code);
  }

  /**
   * Checks whether any of the given key codes was pressed since the last frame.
   * @param {string[]} codes
   * @returns {boolean}
   */
  consumeAnyPress(codes) {
    for (const code of codes) {
      if (this.justPressed.has(code)) {
        this.justPressed.delete(code);
        return true;
      }
    }
    return false;
  }

  /** Clears per-frame edge-triggered presses. */
  endFrame() {
    this.justPressed.clear();
  }

  /** Detaches all event listeners. */
  destroy() {
    window.removeEventListener('keydown', this._onKeyDown);
    window.removeEventListener('keyup', this._onKeyUp);
    window.removeEventListener('blur', this._onBlur);
  }
}
