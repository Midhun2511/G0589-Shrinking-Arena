import { CONFIG } from './config.js';

/**
 * Controllable player entity with movement, dash, and motion trail.
 */
export class Player {
  /**
   * @param {number} startX
   * @param {number} startY
   */
  constructor(startX, startY) {
    this.startX = startX;
    this.startY = startY;
    this.radius = CONFIG.PLAYER.RADIUS;
    this.reset();
  }

  /** Resets player position, dash timers, and trail. */
  reset() {
    this.x = this.startX;
    this.y = this.startY;
    this.lastMoveX = 1;
    this.lastMoveY = 0;
    this.dashTimer = 0;
    this.dashCooldownTimer = 0;
    this.dashDirX = 1;
    this.dashDirY = 0;
    this.trail = [];
  }

  /**
   * Updates player position and dash state.
   * @param {number} dt Delta time in seconds.
   * @param {import('./input.js').InputHandler} input
   */
  update(dt, input) {
    if (this.dashCooldownTimer > 0) {
      this.dashCooldownTimer = Math.max(0, this.dashCooldownTimer - dt);
    }

    const move = input.getMovementVector();
    if (move.x !== 0 || move.y !== 0) {
      this.lastMoveX = move.x;
      this.lastMoveY = move.y;
    }

    if (input.consumeAnyPress(['Space']) && this.dashCooldownTimer <= 0 && this.dashTimer <= 0) {
      this.dashTimer = CONFIG.PLAYER.DASH_DURATION;
      this.dashCooldownTimer = CONFIG.PLAYER.DASH_COOLDOWN;
      this.dashDirX = move.x !== 0 || move.y !== 0 ? move.x : this.lastMoveX;
      this.dashDirY = move.x !== 0 || move.y !== 0 ? move.y : this.lastMoveY;
    }

    if (this.dashTimer > 0) {
      this.dashTimer = Math.max(0, this.dashTimer - dt);
      this.x += this.dashDirX * CONFIG.PLAYER.DASH_SPEED * dt;
      this.y += this.dashDirY * CONFIG.PLAYER.DASH_SPEED * dt;
    } else {
      this.x += move.x * CONFIG.PLAYER.SPEED * dt;
      this.y += move.y * CONFIG.PLAYER.SPEED * dt;
    }

    this.trail.push({ x: this.x, y: this.y });
    if (this.trail.length > CONFIG.PLAYER.TRAIL_LENGTH) {
      this.trail.shift();
    }
  }

  /**
   * Renders the player's trail, body, and dash cooldown indicator.
   * @param {CanvasRenderingContext2D} ctx
   */
  render(ctx) {
    ctx.save();

    // Motion trail
    for (let i = 0; i < this.trail.length; i += 1) {
      const point = this.trail[i];
      const alpha = ((i + 1) / this.trail.length) * 0.28;
      const r = this.radius * ((i + 1) / this.trail.length) * 0.85;
      ctx.fillStyle = `rgba(56, 189, 248, ${alpha.toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(point.x, point.y, r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Main player disc
    const isDashing = this.dashTimer > 0;
    const color = isDashing ? CONFIG.COLORS.PLAYER_DASH : CONFIG.COLORS.PLAYER;
    ctx.fillStyle = color;
    ctx.shadowColor = color;
    ctx.shadowBlur = isDashing ? 20 : 12;
    ctx.beginPath();
    ctx.arc(this.x, this.y, this.radius, 0, Math.PI * 2);
    ctx.fill();

    // Inner core dot
    ctx.shadowBlur = 0;
    ctx.fillStyle = '#06101c';
    ctx.beginPath();
    ctx.arc(this.x, this.y, this.radius * 0.42, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }
}
