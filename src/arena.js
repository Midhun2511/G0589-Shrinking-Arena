import { CONFIG } from './config.js';

/**
 * Manages the shrinking circular arena, floor patterns, walls, and obstacles.
 */
export class Arena {
  /**
   * @param {number} centerX
   * @param {number} centerY
   */
  constructor(centerX, centerY) {
    this.centerX = centerX;
    this.centerY = centerY;
    this.walls = [];
    this.obstacles = [];
    this._buildLayout();
    this.reset();
  }

  /** Builds symmetric tactical walls and pillar obstacles around the central playable area. */
  _buildLayout() {
    const cx = this.centerX;
    const cy = this.centerY;

    // Four perimeter cover walls framing the central playable hub
    this.walls = [
      { x: cx - 38, y: cy - 178, w: 76, h: 16 },
      { x: cx - 38, y: cy + 162, w: 76, h: 16 },
      { x: cx - 198, y: cy - 38, w: 16, h: 76 },
      { x: cx + 182, y: cy - 38, w: 16, h: 76 },
    ];

    // Four symmetric pillar obstacles outside the final central stand
    const offsetX = 128;
    const offsetY = 98;
    const pillarRadius = 18;
    this.obstacles = [
      { x: cx - offsetX, y: cy - offsetY, radius: pillarRadius },
      { x: cx + offsetX, y: cy - offsetY, radius: pillarRadius },
      { x: cx - offsetX, y: cy + offsetY, radius: pillarRadius },
      { x: cx + offsetX, y: cy + offsetY, radius: pillarRadius },
    ];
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
   * Checks whether a circle overlaps any wall or obstacle.
   * @param {number} x
   * @param {number} y
   * @param {number} entityRadius
   * @returns {boolean}
   */
  isBlocked(x, y, entityRadius = 0) {
    for (const wall of this.walls) {
      const closestX = Math.max(wall.x, Math.min(x, wall.x + wall.w));
      const closestY = Math.max(wall.y, Math.min(y, wall.y + wall.h));
      const dx = x - closestX;
      const dy = y - closestY;
      if (dx * dx + dy * dy < entityRadius * entityRadius) {
        return true;
      }
    }

    for (const obs of this.obstacles) {
      const minDist = obs.radius + entityRadius;
      const dx = x - obs.x;
      const dy = y - obs.y;
      if (dx * dx + dy * dy < minDist * minDist) {
        return true;
      }
    }

    return false;
  }

  /**
   * Pushes a circular entity out of any intersecting walls or obstacles.
   * @param {{ x: number, y: number, radius: number }} entity
   */
  resolveCollision(entity) {
    for (const wall of this.walls) {
      const closestX = Math.max(wall.x, Math.min(entity.x, wall.x + wall.w));
      const closestY = Math.max(wall.y, Math.min(entity.y, wall.y + wall.h));
      const dx = entity.x - closestX;
      const dy = entity.y - closestY;
      const distSq = dx * dx + dy * dy;

      if (distSq < entity.radius * entity.radius) {
        const dist = Math.sqrt(distSq);
        if (dist > 0.0001) {
          const overlap = entity.radius - dist;
          entity.x += (dx / dist) * overlap;
          entity.y += (dy / dist) * overlap;
        } else {
          // Center is inside AABB; push out along shortest axis
          const left = entity.x - wall.x;
          const right = wall.x + wall.w - entity.x;
          const top = entity.y - wall.y;
          const bottom = wall.y + wall.h - entity.y;
          const minEdge = Math.min(left, right, top, bottom);
          if (minEdge === left) entity.x = wall.x - entity.radius;
          else if (minEdge === right) entity.x = wall.x + wall.w + entity.radius;
          else if (minEdge === top) entity.y = wall.y - entity.radius;
          else entity.y = wall.y + wall.h + entity.radius;
        }
      }
    }

    for (const obs of this.obstacles) {
      const dx = entity.x - obs.x;
      const dy = entity.y - obs.y;
      const minDist = entity.radius + obs.radius;
      const distSq = dx * dx + dy * dy;
      if (distSq < minDist * minDist) {
        const dist = Math.sqrt(distSq) || 0.0001;
        const overlap = minDist - dist;
        entity.x += (dx / dist) * overlap;
        entity.y += (dy / dist) * overlap;
      }
    }
  }

  /**
   * Reflects a moving circular hazard off walls and obstacles.
   * @param {{ x: number, y: number, vx: number, vy: number, radius: number }} hazard
   */
  bounceHazard(hazard) {
    for (const wall of this.walls) {
      const closestX = Math.max(wall.x, Math.min(hazard.x, wall.x + wall.w));
      const closestY = Math.max(wall.y, Math.min(hazard.y, wall.y + wall.h));
      const dx = hazard.x - closestX;
      const dy = hazard.y - closestY;
      const distSq = dx * dx + dy * dy;
      if (distSq < hazard.radius * hazard.radius) {
        const dist = Math.sqrt(distSq) || 0.0001;
        const nx = dx / dist;
        const ny = dy / dist;
        const overlap = hazard.radius - dist;
        hazard.x += nx * overlap;
        hazard.y += ny * overlap;
        const dot = hazard.vx * nx + hazard.vy * ny;
        if (dot < 0) {
          hazard.vx -= 2 * dot * nx;
          hazard.vy -= 2 * dot * ny;
        }
      }
    }

    for (const obs of this.obstacles) {
      const dx = hazard.x - obs.x;
      const dy = hazard.y - obs.y;
      const minDist = hazard.radius + obs.radius;
      const distSq = dx * dx + dy * dy;
      if (distSq < minDist * minDist) {
        const dist = Math.sqrt(distSq) || 0.0001;
        const nx = dx / dist;
        const ny = dy / dist;
        const overlap = minDist - dist;
        hazard.x += nx * overlap;
        hazard.y += ny * overlap;
        const dot = hazard.vx * nx + hazard.vy * ny;
        if (dot < 0) {
          hazard.vx -= 2 * dot * nx;
          hazard.vy -= 2 * dot * ny;
        }
      }
    }
  }

  /**
   * Draws the arena floor patterns, walls, obstacles, danger zone, and boundaries.
   * @param {CanvasRenderingContext2D} ctx
   * @param {number} width
   * @param {number} height
   */
  render(ctx, width, height) {
    ctx.save();

    this._renderFloor(ctx, width, height);
    this._renderStructures(ctx);
    this._renderBoundaries(ctx, width, height);

    ctx.restore();
  }

  /**
   * Draws the tactical grid, concentric range rings, and central playable hub.
   * @param {CanvasRenderingContext2D} ctx
   * @param {number} width
   * @param {number} height
   */
  _renderFloor(ctx, width, height) {
    // Arena floor base inside initial boundary
    ctx.fillStyle = CONFIG.COLORS.ARENA_FLOOR;
    ctx.beginPath();
    ctx.arc(this.centerX, this.centerY, this.initialRadius, 0, Math.PI * 2);
    ctx.fill();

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

    // Concentric range rings and cardinal crosshairs inside initial arena
    ctx.strokeStyle = CONFIG.COLORS.FLOOR_RING;
    ctx.lineWidth = 1;
    for (const ratio of [0.38, 0.68]) {
      ctx.beginPath();
      ctx.arc(this.centerX, this.centerY, this.initialRadius * ratio, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.beginPath();
    ctx.moveTo(this.centerX - this.initialRadius, this.centerY);
    ctx.lineTo(this.centerX + this.initialRadius, this.centerY);
    ctx.moveTo(this.centerX, this.centerY - this.initialRadius);
    ctx.lineTo(this.centerX, this.centerY + this.initialRadius);
    ctx.stroke();

    // Central playable hub (minimum safe zone)
    ctx.fillStyle = CONFIG.COLORS.CENTRAL_ZONE;
    ctx.beginPath();
    ctx.arc(this.centerX, this.centerY, this.minRadius, 0, Math.PI * 2);
    ctx.fill();

    ctx.setLineDash([6, 6]);
    ctx.strokeStyle = 'rgba(34, 211, 238, 0.35)';
    ctx.beginPath();
    ctx.arc(this.centerX, this.centerY, this.minRadius, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    // Center spawn emblem
    ctx.strokeStyle = 'rgba(34, 211, 238, 0.45)';
    ctx.beginPath();
    ctx.arc(this.centerX, this.centerY, 10, 0, Math.PI * 2);
    ctx.stroke();
  }

  /**
   * Draws rectangular cover walls and circular pillar obstacles.
   * @param {CanvasRenderingContext2D} ctx
   */
  _renderStructures(ctx) {
    // Cover walls
    for (const wall of this.walls) {
      const cx = wall.x + wall.w / 2;
      const cy = wall.y + wall.h / 2;
      const inside = this.isInside(cx, cy, 0);
      ctx.globalAlpha = inside ? 1 : 0.38;

      ctx.fillStyle = CONFIG.COLORS.WALL_FILL;
      ctx.strokeStyle = CONFIG.COLORS.WALL_STROKE;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(wall.x, wall.y, wall.w, wall.h, 4);
      ctx.fill();
      ctx.stroke();
    }

    // Pillar obstacles
    for (const obs of this.obstacles) {
      const inside = this.isInside(obs.x, obs.y, 0);
      ctx.globalAlpha = inside ? 1 : 0.38;

      ctx.fillStyle = CONFIG.COLORS.OBSTACLE_FILL;
      ctx.strokeStyle = CONFIG.COLORS.OBSTACLE_STROKE;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(obs.x, obs.y, obs.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Inner geometric core
      ctx.beginPath();
      ctx.arc(obs.x, obs.y, obs.radius * 0.45, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.globalAlpha = 1;
  }

  /**
   * Draws the outer reference boundary, danger zone, and active shrinking perimeter.
   * @param {CanvasRenderingContext2D} ctx
   * @param {number} width
   * @param {number} height
   */
  _renderBoundaries(ctx, width, height) {
    // Outer initial-arena reference ring
    ctx.setLineDash([8, 8]);
    ctx.strokeStyle = CONFIG.COLORS.OUTER_REF_RING;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(this.centerX, this.centerY, this.initialRadius, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    // Danger zone outside the active safe circle
    ctx.fillStyle = CONFIG.COLORS.DANGER_FILL;
    ctx.beginPath();
    ctx.rect(0, 0, width, height);
    ctx.arc(this.centerX, this.centerY, this.radius, 0, Math.PI * 2, true);
    ctx.fill('evenodd');

    // Active shrinking boundary ring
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

    // Subtle perimeter tick marks
    ctx.shadowBlur = 0;
    ctx.strokeStyle = ringColor;
    ctx.lineWidth = 1.5;
    const ticks = 24;
    ctx.beginPath();
    for (let i = 0; i < ticks; i += 1) {
      const angle = (i / ticks) * Math.PI * 2;
      const inner = this.radius - 6;
      const outer = this.radius + 4;
      ctx.moveTo(this.centerX + Math.cos(angle) * inner, this.centerY + Math.sin(angle) * inner);
      ctx.lineTo(this.centerX + Math.cos(angle) * outer, this.centerY + Math.sin(angle) * outer);
    }
    ctx.stroke();
  }
}
