import { CONFIG } from './config.js';

/**
 * Interpolates shortest angular distance between two angles in radians.
 * @param {number} current
 * @param {number} target
 * @param {number} t
 * @returns {number}
 */
function lerpAngle(current, target, t) {
  let diff = ((target - current + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return current + diff * t;
}

/**
 * Controllable player character with procedural sprite rendering,
 * idle breathing animation, directional facing, and smooth keyboard movement.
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
    this.sprite = this._createSprite();
    this.reset();
  }

  /**
   * Builds an offscreen canvas sprite for crisp, rotatable character rendering.
   * @returns {HTMLCanvasElement}
   */
  _createSprite() {
    const size = CONFIG.PLAYER.SPRITE_SIZE;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const sctx = canvas.getContext('2d');

    const c = size / 2;
    sctx.translate(c, c);

    // Side stabilizer wings
    sctx.fillStyle = '#0f172a';
    sctx.strokeStyle = '#38bdf8';
    sctx.lineWidth = 1.6;
    sctx.beginPath();
    sctx.moveTo(-10, -13);
    sctx.lineTo(4, -9);
    sctx.lineTo(-4, -4);
    sctx.closePath();
    sctx.fill();
    sctx.stroke();

    sctx.beginPath();
    sctx.moveTo(-10, 13);
    sctx.lineTo(4, 9);
    sctx.lineTo(-4, 4);
    sctx.closePath();
    sctx.fill();
    sctx.stroke();

    // Main armored chassis (pointing +X)
    sctx.fillStyle = '#1e293b';
    sctx.strokeStyle = '#67e8f9';
    sctx.lineWidth = 2;
    sctx.beginPath();
    sctx.moveTo(15, 0);
    sctx.lineTo(3, -10);
    sctx.lineTo(-11, -7);
    sctx.lineTo(-8, 0);
    sctx.lineTo(-11, 7);
    sctx.lineTo(3, 10);
    sctx.closePath();
    sctx.fill();
    sctx.stroke();

    // Forward directional visor
    sctx.fillStyle = '#a5f3fc';
    sctx.beginPath();
    sctx.moveTo(12, 0);
    sctx.lineTo(4, -4.5);
    sctx.lineTo(4, 4.5);
    sctx.closePath();
    sctx.fill();

    return canvas;
  }

  /** Resets player position, velocity, orientation, and animation timers. */
  reset() {
    this.x = this.startX;
    this.y = this.startY;
    this.vx = 0;
    this.vy = 0;
    this.facingAngle = -Math.PI / 2;
    this.isMoving = false;
    this.idlePhase = 0;
    this.movePhase = 0;
    this.dashTimer = 0;
    this.dashCooldownTimer = 0;
    this.dashDirX = 0;
    this.dashDirY = -1;
    this.maxHealth = CONFIG.PLAYER.MAX_HEALTH;
    this.health = this.maxHealth;
    this.damageFlashTimer = 0;
    this.hazardInvulnTimer = 0;
    this.shieldTimer = 0;
    this.speedBoostTimer = 0;
    this.outsideZone = false;
    this.distanceTraveled = 0;
    this.trail = [];
  }

  /**
   * Activates temporary protective shield.
   * @param {number} duration
   */
  activateShield(duration) {
    this.shieldTimer = Math.max(this.shieldTimer, duration);
  }

  /**
   * Activates temporary speed boost.
   * @param {number} duration
   */
  activateSpeedBoost(duration) {
    this.speedBoostTimer = Math.max(this.speedBoostTimer, duration);
  }

  /**
   * Applies damage to the player and returns true if eliminated.
   * @param {number} amount
   * @param {boolean} isHazard
   * @returns {boolean}
   */
  takeDamage(amount, isHazard = false) {
    if (isHazard && this.hazardInvulnTimer > 0) {
      return false;
    }
    this.health = Math.max(0, this.health - amount);
    this.damageFlashTimer = 0.16;
    if (isHazard) {
      this.hazardInvulnTimer = CONFIG.PLAYER.HAZARD_INVULN;
    }
    return this.health <= 0;
  }

  /**
   * Restores player health up to maxHealth.
   * @param {number} amount
   */
  heal(amount) {
    this.health = Math.min(this.maxHealth, this.health + amount);
  }

  /** @returns {number} */
  getHealthPercent() {
    return Math.max(0, Math.min(100, Math.round((this.health / this.maxHealth) * 100)));
  }

  /** @returns {boolean} */
  isInvulnerable() {
    return this.hazardInvulnTimer > 0 || this.dashTimer > 0 || this.shieldTimer > 0;
  }

  /**
   * Advances only the idle animation (used on menu/preview).
   * @param {number} dt Delta time in seconds.
   */
  updateIdle(dt) {
    this.idlePhase += dt * 3.4;
  }

  /**
   * Updates smooth keyboard movement, directional orientation, dash, and animations.
   * @param {number} dt Delta time in seconds.
   * @param {import('./input.js').InputHandler} input
   */
  update(dt, input) {
    this.idlePhase += dt * 3.4;

    if (this.damageFlashTimer > 0) {
      this.damageFlashTimer = Math.max(0, this.damageFlashTimer - dt);
    }
    if (this.hazardInvulnTimer > 0) {
      this.hazardInvulnTimer = Math.max(0, this.hazardInvulnTimer - dt);
    }
    if (this.shieldTimer > 0) {
      this.shieldTimer = Math.max(0, this.shieldTimer - dt);
    }
    if (this.speedBoostTimer > 0) {
      this.speedBoostTimer = Math.max(0, this.speedBoostTimer - dt);
    }

    if (this.dashCooldownTimer > 0) {
      const cdRate = this.speedBoostTimer > 0 ? 1.6 : 1;
      this.dashCooldownTimer = Math.max(0, this.dashCooldownTimer - dt * cdRate);
    }

    const move = input.getMovementVector();
    const hasInput = move.x !== 0 || move.y !== 0;
    this.isMoving = hasInput;

    if (hasInput) {
      const targetAngle = Math.atan2(move.y, move.x);
      const turnFactor = 1 - Math.exp(-CONFIG.PLAYER.TURN_SPEED * dt);
      this.facingAngle = lerpAngle(this.facingAngle, targetAngle, turnFactor);
      this.movePhase += dt * 14;
    }

    // Trigger directional dash
    if (input.consumeAnyPress(['Space']) && this.dashCooldownTimer <= 0 && this.dashTimer <= 0) {
      this.dashTimer = CONFIG.PLAYER.DASH_DURATION;
      this.dashCooldownTimer = CONFIG.PLAYER.DASH_COOLDOWN;
      if (hasInput) {
        this.dashDirX = move.x;
        this.dashDirY = move.y;
        this.facingAngle = Math.atan2(move.y, move.x);
      } else {
        this.dashDirX = Math.cos(this.facingAngle);
        this.dashDirY = Math.sin(this.facingAngle);
      }
    }

    if (this.dashTimer > 0) {
      this.dashTimer = Math.max(0, this.dashTimer - dt);
      this.vx = this.dashDirX * CONFIG.PLAYER.DASH_SPEED;
      this.vy = this.dashDirY * CONFIG.PLAYER.DASH_SPEED;
    } else {
      const moveSpeed =
        CONFIG.PLAYER.SPEED * (this.speedBoostTimer > 0 ? CONFIG.ENTITIES.SPEED_MULTIPLIER : 1);
      const targetVx = move.x * moveSpeed;
      const targetVy = move.y * moveSpeed;
      const rate = hasInput ? CONFIG.PLAYER.ACCELERATION : CONFIG.PLAYER.FRICTION;
      const blend = 1 - Math.exp(-rate * dt);
      this.vx += (targetVx - this.vx) * blend;
      this.vy += (targetVy - this.vy) * blend;

      if (!hasInput && Math.hypot(this.vx, this.vy) < 1) {
        this.vx = 0;
        this.vy = 0;
      }
    }

    const prevX = this.x;
    const prevY = this.y;
    this.x += this.vx * dt;
    this.y += this.vy * dt;
    this.distanceTraveled += Math.hypot(this.x - prevX, this.y - prevY);

    if (Math.hypot(this.vx, this.vy) > 15) {
      this.trail.push({ x: this.x, y: this.y });
      if (this.trail.length > CONFIG.PLAYER.TRAIL_LENGTH) {
        this.trail.shift();
      }
    } else if (this.trail.length > 0) {
      this.trail.shift();
    }
  }

  /**
   * Renders the motion trail, idle/movement aura, directional sprite, and dash indicator.
   * @param {CanvasRenderingContext2D} ctx
   */
  render(ctx) {
    ctx.save();

    // Motion trail
    for (let i = 0; i < this.trail.length; i += 1) {
      const point = this.trail[i];
      const progress = (i + 1) / this.trail.length;
      const alpha = progress * (this.dashTimer > 0 ? 0.42 : 0.24);
      const r = this.radius * progress * 0.72;
      ctx.fillStyle = `rgba(56, 189, 248, ${alpha.toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(point.x, point.y, r, 0, Math.PI * 2);
      ctx.fill();
    }

    const isDashing = this.dashTimer > 0;
    const speedRatio = Math.min(1, Math.hypot(this.vx, this.vy) / CONFIG.PLAYER.SPEED);
    const idlePulse = Math.sin(this.idlePhase);
    const breathScale = this.isMoving ? 1 : 1 + idlePulse * 0.055;
    const hoverOffsetY = this.isMoving ? 0 : idlePulse * 1.6;

    // Subtle idle/cooldown/damage ring around player
    const takingDamage = this.outsideZone || this.damageFlashTimer > 0;
    ctx.strokeStyle = takingDamage
      ? CONFIG.COLORS.ARENA_RING_WARN
      : isDashing
        ? CONFIG.COLORS.PLAYER_DASH
        : 'rgba(56, 189, 248, 0.28)';
    ctx.lineWidth = takingDamage ? 2.5 : 1.5;
    ctx.beginPath();
    ctx.arc(this.x, this.y, this.radius + 5 + idlePulse * 0.8, 0, Math.PI * 2);
    ctx.stroke();

    if (this.dashCooldownTimer > 0) {
      const readyRatio = 1 - this.dashCooldownTimer / CONFIG.PLAYER.DASH_COOLDOWN;
      ctx.strokeStyle = CONFIG.COLORS.ARENA_RING;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(
        this.x,
        this.y,
        this.radius + 5,
        -Math.PI / 2,
        -Math.PI / 2 + Math.PI * 2 * readyRatio
      );
      ctx.stroke();
    }

    // Invulnerability shield aura & blink
    const invuln = this.hazardInvulnTimer > 0;
    if (this.shieldTimer > 0) {
      ctx.fillStyle = 'rgba(56, 189, 248, 0.14)';
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(this.x, this.y, this.radius + 11, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    if (this.speedBoostTimer > 0) {
      ctx.strokeStyle = 'rgba(251, 191, 36, 0.85)';
      ctx.lineWidth = 2;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.arc(this.x, this.y, this.radius + 8, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    if (invuln) {
      ctx.strokeStyle = 'rgba(165, 243, 252, 0.75)';
      ctx.lineWidth = 2;
      ctx.setLineDash([5, 4]);
      ctx.beginPath();
      ctx.arc(this.x, this.y, this.radius + 9, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // Floating micro health bar when damaged
    if (this.health < this.maxHealth) {
      const barW = 30;
      const barH = 4;
      const bx = this.x - barW / 2;
      const by = this.y - this.radius - 14;
      const ratio = Math.max(0, this.health / this.maxHealth);

      ctx.fillStyle = 'rgba(6, 9, 17, 0.85)';
      ctx.fillRect(bx - 1, by - 1, barW + 2, barH + 2);
      ctx.fillStyle = ratio <= 0.35 ? CONFIG.COLORS.ARENA_RING_WARN : CONFIG.COLORS.ORB;
      ctx.fillRect(bx, by, barW * ratio, barH);
    }

    // Draw rotated character sprite (with invulnerability flicker)
    ctx.translate(this.x, this.y + hoverOffsetY);
    ctx.rotate(this.facingAngle);
    ctx.scale(breathScale, breathScale);
    if (invuln && Math.sin(this.hazardInvulnTimer * 36) < 0) {
      ctx.globalAlpha = 0.38;
    }

    // Rear directional thruster flame when moving or dashing
    if (speedRatio > 0.1 || isDashing) {
      const flicker = 0.8 + Math.sin(this.movePhase * 2.2) * 0.2;
      const flameLen = (isDashing ? 18 : 11 * speedRatio) * flicker;
      ctx.fillStyle = isDashing ? '#a5f3fc' : '#38bdf8';
      ctx.beginPath();
      ctx.moveTo(-9, -4);
      ctx.lineTo(-9 - flameLen, 0);
      ctx.lineTo(-9, 4);
      ctx.closePath();
      ctx.fill();
    }

    // Glowing energy core behind/inside sprite
    ctx.fillStyle = isDashing ? '#a5f3fc' : `rgba(34, 211, 238, ${(0.55 + idlePulse * 0.2).toFixed(2)})`;
    ctx.beginPath();
    ctx.arc(-2, 0, 3.2, 0, Math.PI * 2);
    ctx.fill();

    // Draw pre-rendered sprite
    const half = CONFIG.PLAYER.SPRITE_SIZE / 2;
    ctx.shadowColor = isDashing ? CONFIG.COLORS.PLAYER_DASH : CONFIG.COLORS.PLAYER;
    ctx.shadowBlur = isDashing ? 18 : 10;
    ctx.drawImage(this.sprite, -half, -half);

    ctx.restore();
  }
}
