import { CONFIG } from './config.js';

/**
 * Manages the shrinking circular arena boundary and its rendering.
 */
export class Arena {
  /**
   * @param {number} centerX
   * @param {number} centerY
   */
  constructor(centerX, centerY) {
    this.centerX = centerX;
    this.centerY = centerY;
    this.reset();
  }

  /** Resets arena radius and shrink rate to initial values. */
  reset() {
    this.initialRadius = CONFIG.ARENA.INITIAL_RADIUS;
    this.minRadius = CONFIG.ARENA.MIN_RADIUS;
    this.radius = this.initialRadius;
    this.shrinkRate = CONFIG.ARENA.BASE_SHRINK_RATE;
    this.pulsePhase = 0;
  }

  /**
   * Updates arena contraction over time.
   * @param {number} dt Delta time in seconds.
   */
  update(dt) {
    this.shrinkRate = Math.min(
      CONFIG.ARENA.MAX_SHRINK_RATE,
      this.shrinkRate + CONFIG.ARENA.SHRINK_ACCEL * dt
    );
    this.radius = Math.max(this.minRadius, this.radius - this.shrinkRate * dt);
    this.pulsePhase += dt * 4;
  }

  /**
   * Expands the arena slightly when the player collects an energy core.
   * @param {number} amount
   */
  expand(amount) {
    this.radius = Math.min(this.initialRadius, this.radius + amount);
  }

  /**
   * Returns current arena size as an integer percentage (0-100).
   * @returns {number}
   */
  getPercentRemaining() {
    const span = this.initialRadius - this.minRadius;
    if (span <= 0) return 100;
    const ratio = (this.radius - this.minRadius) / span;
    return Math.max(0, Math.min(100, Math.round(ratio * 100)));
  }

  /**
   * Checks whether a circle is fully inside the safe arena boundary.
   * @param {number} x
   * @param {number} y
   * @param {number} entityRadius
   * @returns {boolean}
   */
  isInside(x, y, entityRadius = 0) {
    const dist = Math.hypot(x - this.centerX, y - this.centerY);
    return dist + entityRadius <= this.radius;
  }

  /**
   * Draws the background grid, outer danger zone, and glowing arena ring.
   * @param {CanvasRenderingContext2D} ctx
   * @param {number} width
   * @param {number} height
   */
  render(ctx, width, height) {
    ctx.save();

    // Subtle tactical grid
    ctx.strokeStyle = CONFIG.COLORS.GRID;
    ctx.lineWidth = 1;
    const gridSize = 40;
    ctx.beginPath();
    for (let x = gridSize; x < width; x += gridSize) {
      ctx.moveTo(x, 0);
      ctx.lineTo(x, height);
    }
    for (let y = gridSize; y < height; y += gridSize) {
      ctx.moveTo(0, y);
      ctx.lineTo(width, y);
    }
    ctx.stroke();

    // Danger zone outside the safe circle using even-odd fill
    ctx.fillStyle = CONFIG.COLORS.DANGER_FILL;
    ctx.beginPath();
    ctx.rect(0, 0, width, height);
    ctx.arc(this.centerX, this.centerY, this.radius, 0, Math.PI * 2, true);
    ctx.fill('evenodd');

    // Arena perimeter ring
    const isCritical = this.getPercentRemaining() <= 25;
    const ringColor = isCritical ? CONFIG.COLORS.ARENA_RING_WARN : CONFIG.COLORS.ARENA_RING;
    const pulseWidth = 3 + Math.sin(this.pulsePhase) * 0.8;

    ctx.strokeStyle = ringColor;
    ctx.lineWidth = pulseWidth;
    ctx.shadowColor = ringColor;
    ctx.shadowBlur = isCritical ? 18 : 12;
    ctx.beginPath();
    ctx.arc(this.centerX, this.centerY, this.radius, 0, Math.PI * 2);
    ctx.stroke();

    ctx.restore();
  }
}
