import { CONFIG } from './config.js';

/**
 * Resolves circle-vs-AABB collision, pushing the circle out and adjusting velocity.
 * @param {{ x: number, y: number, vx?: number, vy?: number, radius: number }} entity
 * @param {{ x: number, y: number, w: number, h: number }} rect
 * @param {number} restitution 0 for slide, 1 for elastic bounce.
 * @returns {boolean}
 */
function resolveCircleRect(entity, rect, restitution = 0) {
  const closestX = Math.max(rect.x, Math.min(entity.x, rect.x + rect.w));
  const closestY = Math.max(rect.y, Math.min(entity.y, rect.y + rect.h));
  const dx = entity.x - closestX;
  const dy = entity.y - closestY;
  const distSq = dx * dx + dy * dy;

  if (distSq >= entity.radius * entity.radius) {
    return false;
  }

  let nx = 0;
  let ny = 0;
  let overlap = 0;
  const dist = Math.sqrt(distSq);

  if (dist > 0.0001) {
    nx = dx / dist;
    ny = dy / dist;
    overlap = entity.radius - dist;
  } else {
    const left = entity.x - rect.x;
    const right = rect.x + rect.w - entity.x;
    const top = entity.y - rect.y;
    const bottom = rect.y + rect.h - entity.y;
    const minEdge = Math.min(left, right, top, bottom);
    if (minEdge === left) {
      nx = -1;
      overlap = left + entity.radius;
    } else if (minEdge === right) {
      nx = 1;
      overlap = right + entity.radius;
    } else if (minEdge === top) {
      ny = -1;
      overlap = top + entity.radius;
    } else {
      ny = 1;
      overlap = bottom + entity.radius;
    }
  }

  entity.x += nx * overlap;
  entity.y += ny * overlap;

  if (typeof entity.vx === 'number' && typeof entity.vy === 'number') {
    const dot = entity.vx * nx + entity.vy * ny;
    if (dot < 0) {
      entity.vx -= (1 + restitution) * dot * nx;
      entity.vy -= (1 + restitution) * dot * ny;
    }
  }

  return true;
}

/**
 * Resolves circle-vs-static-circle collision, pushing entity out and adjusting velocity.
 * @param {{ x: number, y: number, vx?: number, vy?: number, radius: number }} entity
 * @param {{ x: number, y: number, radius: number }} circle
 * @param {number} restitution 0 for slide, 1 for elastic bounce.
 * @returns {boolean}
 */
function resolveCircleStatic(entity, circle, restitution = 0) {
  const dx = entity.x - circle.x;
  const dy = entity.y - circle.y;
  const minDist = entity.radius + circle.radius;
  const distSq = dx * dx + dy * dy;

  if (distSq >= minDist * minDist) {
    return false;
  }

  const dist = Math.sqrt(distSq) || 0.0001;
  const nx = dx / dist;
  const ny = dy / dist;
  const overlap = minDist - dist;

  entity.x += nx * overlap;
  entity.y += ny * overlap;

  if (typeof entity.vx === 'number' && typeof entity.vy === 'number') {
    const dot = entity.vx * nx + entity.vy * ny;
    if (dot < 0) {
      entity.vx -= (1 + restitution) * dot * nx;
      entity.vy -= (1 + restitution) * dot * ny;
    }
  }

  return true;
}

/**
 * Resolves collision between two dynamic solid circles with momentum exchange.
 * @param {{ x: number, y: number, vx: number, vy: number, radius: number }} a
 * @param {{ x: number, y: number, vx: number, vy: number, radius: number }} b
 * @param {number} aShare Fraction of overlap pushed onto `a` (0..1).
 * @returns {boolean}
 */
function resolveDynamicCircles(a, b, aShare = 0.5) {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  const minDist = a.radius + b.radius;
  const distSq = dx * dx + dy * dy;

  if (distSq >= minDist * minDist) {
    return false;
  }

  const dist = Math.sqrt(distSq) || 0.0001;
  const nx = dx / dist;
  const ny = dy / dist;
  const overlap = minDist - dist;

  a.x += nx * overlap * aShare;
  a.y += ny * overlap * aShare;
  b.x -= nx * overlap * (1 - aShare);
  b.y -= ny * overlap * (1 - aShare);

  const rvx = a.vx - b.vx;
  const rvy = a.vy - b.vy;
  const relDot = rvx * nx + rvy * ny;
  if (relDot < 0) {
    a.vx -= relDot * nx * aShare;
    a.vy -= relDot * ny * aShare;
    b.vx += relDot * nx * (1 - aShare);
    b.vy += relDot * ny * (1 - aShare);
  }

  return true;
}

/**
 * Resolves circle-vs-rotated-capsule collision for spinning obstacle beams.
 * @param {{ x: number, y: number, vx?: number, vy?: number, radius: number }} entity
 * @param {{ cx: number, cy: number, halfLength: number, thickness: number, angle: number }} beam
 * @param {number} restitution
 * @returns {boolean}
 */
function resolveCircleBeam(entity, beam, restitution = 0) {
  const cos = Math.cos(beam.angle);
  const sin = Math.sin(beam.angle);
  const x1 = beam.cx - cos * beam.halfLength;
  const y1 = beam.cy - sin * beam.halfLength;
  const x2 = beam.cx + cos * beam.halfLength;
  const y2 = beam.cy + sin * beam.halfLength;

  const segX = x2 - x1;
  const segY = y2 - y1;
  const segLenSq = segX * segX + segY * segY || 0.0001;
  const t = Math.max(0, Math.min(1, ((entity.x - x1) * segX + (entity.y - y1) * segY) / segLenSq));

  const closestX = x1 + t * segX;
  const closestY = y1 + t * segY;
  const dx = entity.x - closestX;
  const dy = entity.y - closestY;
  const minDist = entity.radius + beam.thickness / 2;
  const distSq = dx * dx + dy * dy;

  if (distSq >= minDist * minDist) {
    return false;
  }

  const dist = Math.sqrt(distSq) || 0.0001;
  const nx = dx / dist;
  const ny = dy / dist;
  const overlap = minDist - dist;

  entity.x += nx * overlap;
  entity.y += ny * overlap;

  if (typeof entity.vx === 'number' && typeof entity.vy === 'number') {
    const dot = entity.vx * nx + entity.vy * ny;
    if (dot < 0) {
      entity.vx -= (1 + restitution) * dot * nx;
      entity.vy -= (1 + restitution) * dot * ny;
    }
  }

  return true;
}

/**
 * Manages the shrinking circular arena, floor patterns, walls, obstacles, and solid objects.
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
    this.solidObjects = [];
    this.movingPlatforms = [];
    this.rotatingObstacles = [];
    this.dangerZones = [];
    this._buildLayout();
    this.reset();
  }

  /** Builds symmetric tactical walls, pillar obstacles, and Level 2+ moving platforms. */
  _buildLayout() {
    const cx = this.centerX;
    const cy = this.centerY;

    // Four perimeter cover walls framing the central playable hub (introduced & shifting at Tier 2+)
    this.walls = [
      {
        x: cx - 38,
        y: cy - 178,
        baseX: cx - 38,
        baseY: cy - 178,
        w: 76,
        h: 16,
        shiftAxis: 'x',
        shiftRange: 56,
        shiftSpeed: 1.3,
        shiftPhase: 0,
        minTier: 2,
      },
      {
        x: cx - 38,
        y: cy + 162,
        baseX: cx - 38,
        baseY: cy + 162,
        w: 76,
        h: 16,
        shiftAxis: 'x',
        shiftRange: 56,
        shiftSpeed: 1.3,
        shiftPhase: Math.PI,
        minTier: 2,
      },
      {
        x: cx - 198,
        y: cy - 38,
        baseX: cx - 198,
        baseY: cy - 38,
        w: 16,
        h: 76,
        shiftAxis: 'y',
        shiftRange: 48,
        shiftSpeed: 1.5,
        shiftPhase: Math.PI / 2,
        minTier: 2,
      },
      {
        x: cx + 182,
        y: cy - 38,
        baseX: cx + 182,
        baseY: cy - 38,
        w: 16,
        h: 76,
        shiftAxis: 'y',
        shiftRange: 48,
        shiftSpeed: 1.5,
        shiftPhase: (Math.PI * 3) / 2,
        minTier: 2,
      },
    ];

    // Two moving platforms introduced at Level 2 (Tier 2+)
    this.movingPlatforms = [
      {
        x: cx - 36,
        y: cy - 134,
        baseX: cx - 36,
        baseY: cy - 134,
        w: 72,
        h: 22,
        vx: 0,
        vy: 0,
        range: 96,
        speed: 1.4,
        phase: 0,
        cycleTimer: 0,
        visible: true,
        warning: false,
        minTier: 2,
      },
      {
        x: cx - 36,
        y: cy + 112,
        baseX: cx - 36,
        baseY: cy + 112,
        w: 72,
        h: 22,
        vx: 0,
        vy: 0,
        range: 96,
        speed: 1.4,
        phase: Math.PI,
        cycleTimer: 3.2,
        visible: true,
        warning: false,
        minTier: 2,
      },
    ];

    const offsetX = 128;
    const offsetY = 98;

    // Level 3+ & Level 5: rotating obstacle beams anchored on diagonal and inner hubs
    this.rotatingObstacles = [
      {
        cx: cx - offsetX,
        cy: cy - offsetY,
        halfLength: 44,
        thickness: 10,
        angle: 0,
        speed: 1.45,
        minTier: 3,
      },
      {
        cx: cx + offsetX,
        cy: cy + offsetY,
        halfLength: 44,
        thickness: 10,
        angle: Math.PI / 2,
        speed: -1.45,
        minTier: 3,
      },
      {
        cx: cx - 64,
        cy,
        halfLength: 26,
        thickness: 9,
        angle: 0.4,
        speed: 2.15,
        minTier: 5,
      },
      {
        cx: cx + 64,
        cy,
        halfLength: 26,
        thickness: 9,
        angle: -0.4,
        speed: -2.15,
        minTier: 5,
      },
    ];

    // Level 3+, 4 & 5: cycling dangerous floor zones limiting safe areas
    this.dangerZones = [
      { x: cx - 84, y: cy + 68, radius: 32, phase: 0, active: false, minTier: 3 },
      { x: cx + 84, y: cy - 68, radius: 32, phase: Math.PI, active: false, minTier: 3 },
      { x: cx - 44, y: cy - 44, radius: 22, phase: 0.7, active: false, minTier: 4 },
      { x: cx + 44, y: cy + 44, radius: 22, phase: Math.PI + 0.7, active: false, minTier: 4 },
      { x: cx - 44, y: cy + 44, radius: 20, phase: 1.5, active: false, minTier: 5 },
      { x: cx + 44, y: cy - 44, radius: 20, phase: Math.PI + 1.5, active: false, minTier: 5 },
    ];

    // Symmetric pillar obstacles (minimal 2 in Level 1, 4 at Tier 2+, +2 inner pillars at Level 5)
    const pillarRadius = 18;
    this.obstacles = [
      { x: cx - offsetX, y: cy - offsetY, radius: pillarRadius, minTier: 1 },
      { x: cx + offsetX, y: cy + offsetY, radius: pillarRadius, minTier: 1 },
      { x: cx + offsetX, y: cy - offsetY, radius: pillarRadius, minTier: 2 },
      { x: cx - offsetX, y: cy + offsetY, radius: pillarRadius, minTier: 2 },
      { x: cx, y: cy - 68, radius: 13, minTier: 5 },
      { x: cx, y: cy + 68, radius: 13, minTier: 5 },
    ];
  }

  /** @returns {Array} */
  _getActiveWalls() {
    return this.walls.filter((w) => w.minTier <= this.difficultyTier);
  }

  /** @returns {Array} */
  _getActiveObstacles() {
    return this.obstacles.filter((o) => o.minTier <= this.difficultyTier);
  }

  /** @returns {Array} */
  _getActiveSolidObjects() {
    return this.solidObjects.filter((s) => s.minTier <= this.difficultyTier);
  }

  /** @returns {Array} */
  _getActivePlatforms() {
    return this.movingPlatforms.filter((p) => p.minTier <= this.difficultyTier);
  }

  /** @returns {Array} */
  _getActiveRotatingObstacles() {
    return this.rotatingObstacles.filter((r) => r.minTier <= this.difficultyTier);
  }

  /** @returns {Array} */
  _getActiveDangerZones() {
    return this.dangerZones.filter((z) => z.minTier <= this.difficultyTier);
  }

  /** Resets arena radius, shrink rate, shifting geometry, and solid kinetic objects. */
  reset() {
    this.difficultyTier = 1;
    this.initialRadius = CONFIG.ARENA.INITIAL_RADIUS;
    this.minRadius = CONFIG.ARENA.MIN_RADIUS;
    this.radius = this.initialRadius;
    this.shrinkRate = CONFIG.ARENA.TUTORIAL_SHRINK_RATE;
    this.pulsePhase = 0;
    this.contractionPhase = 0;
    this.stageTime = 0;
    this.shrinkStageTimer = 0;
    this.inShrinkSurge = false;
    this.stabilizeTimer = 0;

    for (const wall of this.walls) {
      wall.x = wall.baseX;
      wall.y = wall.baseY;
    }
    for (let i = 0; i < this.movingPlatforms.length; i += 1) {
      const plat = this.movingPlatforms[i];
      plat.x = plat.baseX;
      plat.y = plat.baseY;
      plat.vx = 0;
      plat.vy = 0;
      plat.cycleTimer = i * 3.2;
      plat.visible = true;
      plat.warning = false;
    }

    const cx = this.centerX;
    const cy = this.centerY;
    const offset = 96;
    const solidRadius = 14;
    this.solidObjects = [
      { x: cx - offset, y: cy, vx: 0, vy: 0, radius: solidRadius, minTier: 1 },
      { x: cx + offset, y: cy, vx: 0, vy: 0, radius: solidRadius, minTier: 1 },
      { x: cx, y: cy - offset, vx: 0, vy: 0, radius: solidRadius, minTier: 2 },
      { x: cx, y: cy + offset, vx: 0, vy: 0, radius: solidRadius, minTier: 2 },
    ];
  }

  /**
   * Scales arena contraction speed and reduces minimum safe-zone size by difficulty tier.
   * @param {number} tier
   */
  setDifficulty(tier) {
    const level = Math.max(1, tier);
    this.difficultyTier = level;
    this.minRadius = Math.max(
      CONFIG.ARENA.MIN_RADIUS_FLOOR,
      CONFIG.ARENA.MIN_RADIUS - (level - 1) * CONFIG.ARENA.MIN_RADIUS_STEP
    );
    const tierFloorRate =
      level === 1
        ? CONFIG.ARENA.TUTORIAL_SHRINK_RATE
        : CONFIG.ARENA.BASE_SHRINK_RATE + (level - 2) * CONFIG.ARENA.TIER_SHRINK_BOOST;
    this.shrinkRate = Math.min(
      CONFIG.ARENA.MAX_SHRINK_RATE,
      Math.max(this.shrinkRate, tierFloorRate)
    );
  }

  /**
   * Updates arena contraction and solid kinetic object physics.
   * @param {number} dt Delta time in seconds.
   */
  update(dt) {
    if (this.difficultyTier >= 2) {
      this.stageTime += dt;
      this.shrinkRate = Math.min(
        CONFIG.ARENA.MAX_SHRINK_RATE,
        this.shrinkRate + CONFIG.ARENA.SHRINK_ACCEL * dt
      );

      // Shifting stage geometry: oscillate cover walls smoothly
      for (const wall of this._getActiveWalls()) {
        const offset =
          Math.sin(this.stageTime * wall.shiftSpeed + wall.shiftPhase) * wall.shiftRange;
        if (wall.shiftAxis === 'x') {
          wall.x = wall.baseX + offset;
        } else {
          wall.y = wall.baseY + offset;
        }
      }

      // Moving platforms: update position and track velocity for player carry
      for (const plat of this._getActivePlatforms()) {
        const prevX = plat.x;
        plat.x = plat.baseX + Math.sin(this.stageTime * plat.speed + plat.phase) * plat.range;
        plat.vx = dt > 0 ? (plat.x - prevX) / dt : 0;
        plat.vy = 0;
      }

      // Level 3+: rotating obstacle beams and cycling danger zones
      for (const beam of this._getActiveRotatingObstacles()) {
        beam.angle += beam.speed * dt;
      }
      for (const zone of this._getActiveDangerZones()) {
        zone.phase += dt * 1.8;
        zone.active = Math.sin(zone.phase) > 0.15;
      }

      // Level 4+: multi-stage contraction surges & disappearing platforms
      if (this.difficultyTier >= 4) {
        const cycleLen = this.difficultyTier >= 5 ? 4.5 : 6.5;
        const holdLen = this.difficultyTier >= 5 ? 0.8 : 1.5;
        this.shrinkStageTimer = (this.shrinkStageTimer + dt) % cycleLen;
        this.inShrinkSurge = this.shrinkStageTimer >= holdLen;

        for (const plat of this._getActivePlatforms()) {
          plat.cycleTimer = (plat.cycleTimer + dt) % 6.5;
          if (plat.cycleTimer < 3.5) {
            plat.visible = true;
            plat.warning = false;
          } else if (plat.cycleTimer < 4.5) {
            plat.visible = true;
            plat.warning = true;
          } else {
            plat.visible = false;
            plat.warning = false;
          }
        }
      }
    }
    const surgeMultiplier = this.difficultyTier >= 5 ? 1.65 : 1.45;
    const effectiveShrinkRate =
      this.difficultyTier >= 4 && this.inShrinkSurge
        ? Math.min(CONFIG.ARENA.MAX_SHRINK_RATE, this.shrinkRate * surgeMultiplier)
        : this.shrinkRate;

    if (this.stabilizeTimer > 0) {
      this.stabilizeTimer = Math.max(0, this.stabilizeTimer - dt);
    } else {
      this.radius = Math.max(this.minRadius, this.radius - effectiveShrinkRate * dt);
    }
    this.pulsePhase += dt * 4;
    if (this.radius > this.minRadius && this.stabilizeTimer <= 0) {
      this.contractionPhase = (this.contractionPhase + dt * (effectiveShrinkRate * 0.12)) % 1;
    }

    const damping = Math.exp(-8 * dt);
    const activeWalls = this._getActiveWalls();
    const activeObstacles = this._getActiveObstacles();
    const activeSolids = this._getActiveSolidObjects();

    for (let i = 0; i < activeSolids.length; i += 1) {
      const obj = activeSolids[i];
      obj.x += obj.vx * dt;
      obj.y += obj.vy * dt;
      obj.vx *= damping;
      obj.vy *= damping;

      for (const wall of activeWalls) {
        resolveCircleRect(obj, wall, 0.25);
      }
      for (const obs of activeObstacles) {
        resolveCircleStatic(obj, obs, 0.25);
      }
      for (let j = i + 1; j < activeSolids.length; j += 1) {
        resolveDynamicCircles(obj, activeSolids[j], 0.5);
      }
      this._clampToCanvas(obj);
    }
  }

  /**
   * Expands the arena slightly when the player collects an energy core.
   * @param {number} amount
   */
  expand(amount) {
    this.radius = Math.min(this.initialRadius, this.radius + amount);
  }

  /**
   * Temporarily pauses arena contraction and expands the safe zone.
   * @param {number} duration
   * @param {number} expandAmount
   */
  stabilize(duration, expandAmount) {
    this.stabilizeTimer = Math.max(this.stabilizeTimer, duration);
    this.expand(expandAmount);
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
   * Returns clearance in pixels between a circle's outer edge and the shrinking boundary.
   * @param {number} x
   * @param {number} y
   * @param {number} entityRadius
   * @returns {number}
   */
  getDistanceToBoundary(x, y, entityRadius = 0) {
    const dist = Math.hypot(x - this.centerX, y - this.centerY);
    return this.radius - (dist + entityRadius);
  }

  /**
   * Checks whether a circle is fully inside the safe arena boundary.
   * @param {number} x
   * @param {number} y
   * @param {number} entityRadius
   * @returns {boolean}
   */
  isInside(x, y, entityRadius = 0) {
    return this.getDistanceToBoundary(x, y, entityRadius) >= 0;
  }

  /**
   * Handles physical collision with the shrinking boundary, applying inward
   * barrier resistance when the entity touches or crosses outside the safe zone.
   * @param {{ x: number, y: number, vx: number, vy: number, radius: number }} entity
   * @param {number} dt
   * @returns {{ outside: boolean, clearance: number }}
   */
  applyBoundaryCollision(entity, dt) {
    const clearance = this.getDistanceToBoundary(entity.x, entity.y, entity.radius);
    if (clearance >= 0) {
      return { outside: false, clearance };
    }

    const dx = this.centerX - entity.x;
    const dy = this.centerY - entity.y;
    const dist = Math.hypot(dx, dy) || 0.0001;
    const nx = dx / dist;
    const ny = dy / dist;

    // Gentle inward barrier pushback toward the safe zone center
    const push = Math.min(-clearance, CONFIG.PLAYER.BOUNDARY_PUSHBACK * dt);
    entity.x += nx * push;
    entity.y += ny * push;

    return { outside: true, clearance };
  }

  /**
   * Checks whether a circle overlaps any wall, obstacle, or solid object.
   * @param {number} x
   * @param {number} y
   * @param {number} entityRadius
   * @returns {boolean}
   */
  isBlocked(x, y, entityRadius = 0) {
    for (const wall of this._getActiveWalls()) {
      const closestX = Math.max(wall.x, Math.min(x, wall.x + wall.w));
      const closestY = Math.max(wall.y, Math.min(y, wall.y + wall.h));
      const dx = x - closestX;
      const dy = y - closestY;
      if (dx * dx + dy * dy < entityRadius * entityRadius) {
        return true;
      }
    }

    for (const circle of [...this._getActiveObstacles(), ...this._getActiveSolidObjects()]) {
      const minDist = circle.radius + entityRadius;
      const dx = x - circle.x;
      const dy = y - circle.y;
      if (dx * dx + dy * dy < minDist * minDist) {
        return true;
      }
    }

    return false;
  }

  /**
   * Carries an entity standing on an active moving platform.
   * @param {{ x: number, y: number }} entity
   * @param {number} dt
   * @returns {boolean}
   */
  applyPlatformCarry(entity, dt) {
    for (const plat of this._getActivePlatforms()) {
      if (!plat.visible) continue;
      if (
        entity.x >= plat.x &&
        entity.x <= plat.x + plat.w &&
        entity.y >= plat.y &&
        entity.y <= plat.y + plat.h
      ) {
        entity.x += plat.vx * dt;
        entity.y += plat.vy * dt;
        return true;
      }
    }
    return false;
  }

  /**
   * Resolves player collisions against walls, obstacles, solid objects, and canvas bounds.
   * @param {{ x: number, y: number, vx: number, vy: number, radius: number }} entity
   */
  resolveCollision(entity) {
    const activeWalls = this._getActiveWalls();
    const activeObstacles = this._getActiveObstacles();

    for (const wall of activeWalls) {
      resolveCircleRect(entity, wall, 0);
    }
    for (const obs of activeObstacles) {
      resolveCircleStatic(entity, obs, 0);
    }
    for (const beam of this._getActiveRotatingObstacles()) {
      resolveCircleBeam(entity, beam, 0);
    }
    for (const obj of this._getActiveSolidObjects()) {
      if (resolveDynamicCircles(entity, obj, 0.45)) {
        // Re-check static walls/pillars/beams if a crate pushed the player
        for (const wall of activeWalls) {
          resolveCircleRect(entity, wall, 0);
        }
        for (const obs of activeObstacles) {
          resolveCircleStatic(entity, obs, 0);
        }
        for (const beam of this._getActiveRotatingObstacles()) {
          resolveCircleBeam(entity, beam, 0);
        }
      }
    }
    this._clampToCanvas(entity);
  }

  /**
   * Checks whether an entity is standing inside an active dangerous floor zone.
   * @param {{ x: number, y: number, radius: number }} entity
   * @returns {boolean}
   */
  isInDangerZone(entity) {
    for (const zone of this._getActiveDangerZones()) {
      if (!zone.active) continue;
      const dx = entity.x - zone.x;
      const dy = entity.y - zone.y;
      const minDist = entity.radius + zone.radius;
      if (dx * dx + dy * dy <= minDist * minDist) {
        return true;
      }
    }
    return false;
  }

  /**
   * Reflects a moving circular hazard off walls, obstacles, rotating beams, and solid objects.
   * @param {{ x: number, y: number, vx: number, vy: number, radius: number }} hazard
   */
  bounceHazard(hazard) {
    for (const wall of this._getActiveWalls()) {
      resolveCircleRect(hazard, wall, 1);
    }
    for (const obs of this._getActiveObstacles()) {
      resolveCircleStatic(hazard, obs, 1);
    }
    for (const beam of this._getActiveRotatingObstacles()) {
      resolveCircleBeam(hazard, beam, 1);
    }
    for (const obj of this._getActiveSolidObjects()) {
      resolveCircleStatic(hazard, obj, 1);
    }
  }

  /**
   * Keeps an entity within the physical canvas bounds and zeroes outward velocity.
   * @param {{ x: number, y: number, vx?: number, vy?: number, radius: number }} entity
   */
  _clampToCanvas(entity) {
    const minX = entity.radius;
    const maxX = CONFIG.CANVAS_WIDTH - entity.radius;
    const minY = entity.radius;
    const maxY = CONFIG.CANVAS_HEIGHT - entity.radius;

    if (entity.x < minX) {
      entity.x = minX;
      if (typeof entity.vx === 'number' && entity.vx < 0) entity.vx = 0;
    } else if (entity.x > maxX) {
      entity.x = maxX;
      if (typeof entity.vx === 'number' && entity.vx > 0) entity.vx = 0;
    }

    if (entity.y < minY) {
      entity.y = minY;
      if (typeof entity.vy === 'number' && entity.vy < 0) entity.vy = 0;
    } else if (entity.y > maxY) {
      entity.y = maxY;
      if (typeof entity.vy === 'number' && entity.vy > 0) entity.vy = 0;
    }
  }

  /**
   * Draws the arena floor patterns, walls, obstacles, danger zone, and boundaries.
   * @param {CanvasRenderingContext2D} ctx
   * @param {number} width
   * @param {number} height
   * @param {{ x: number, y: number, radius: number }} [player]
   */
  render(ctx, width, height, player = null) {
    ctx.save();

    this._renderFloor(ctx, width, height);
    this._renderStructures(ctx);
    this._renderBoundaries(ctx, width, height, player);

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

    ctx.save();
    ctx.setLineDash([8, 6]);
    ctx.lineDashOffset = -this.pulsePhase * 5;
    ctx.strokeStyle = 'rgba(34, 211, 238, 0.45)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(this.centerX, this.centerY, this.minRadius, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    // Center spawn emblem & visible SAFE ZONE marking
    ctx.strokeStyle = 'rgba(34, 211, 238, 0.5)';
    ctx.beginPath();
    ctx.arc(this.centerX, this.centerY, 10, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = 'rgba(103, 232, 249, 0.55)';
    ctx.font = '700 9px "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('SAFE ZONE', this.centerX, this.centerY + this.minRadius - 12);

    // Moving platforms & patrol tracks (Level 2+)
    for (const plat of this._getActivePlatforms()) {
      const trackY = plat.baseY + plat.h / 2;
      const trackLeft = plat.baseX - plat.range + plat.w / 2;
      const trackRight = plat.baseX + plat.range + plat.w / 2;

      ctx.save();
      ctx.setLineDash([4, 5]);
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.25)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(trackLeft, trackY);
      ctx.lineTo(trackRight, trackY);
      ctx.stroke();
      ctx.setLineDash([]);

      if (!plat.visible) {
        ctx.strokeStyle = 'rgba(148, 163, 184, 0.2)';
        ctx.setLineDash([3, 4]);
        ctx.beginPath();
        ctx.roundRect(plat.x, plat.y, plat.w, plat.h, 6);
        ctx.stroke();
        ctx.restore();
        continue;
      }

      const flicker = !plat.warning || Math.sin(this.stageTime * 24) > 0;
      ctx.globalAlpha = flicker ? 1 : 0.3;
      ctx.fillStyle = plat.warning ? 'rgba(245, 158, 11, 0.28)' : 'rgba(14, 165, 233, 0.22)';
      ctx.strokeStyle = plat.warning ? '#f59e0b' : '#38bdf8';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.roundRect(plat.x, plat.y, plat.w, plat.h, 6);
      ctx.fill();
      ctx.stroke();

      // Subtle directional chevron on platform
      const midX = plat.x + plat.w / 2;
      const midY = plat.y + plat.h / 2;
      const dir = plat.vx >= 0 ? 1 : -1;
      ctx.strokeStyle = 'rgba(165, 243, 252, 0.7)';
      ctx.beginPath();
      ctx.moveTo(midX - 4 * dir, midY - 4);
      ctx.lineTo(midX + 4 * dir, midY);
      ctx.lineTo(midX - 4 * dir, midY + 4);
      ctx.stroke();
      ctx.restore();
    }

    // Level 3+: cycling dangerous floor zones
    for (const zone of this._getActiveDangerZones()) {
      ctx.save();
      if (zone.active) {
        ctx.fillStyle = 'rgba(251, 113, 133, 0.28)';
        ctx.strokeStyle = CONFIG.COLORS.HAZARD;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(zone.x, zone.y, zone.radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      } else {
        ctx.setLineDash([4, 4]);
        ctx.strokeStyle = 'rgba(245, 158, 11, 0.5)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(zone.x, zone.y, zone.radius, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  /**
   * Draws rectangular cover walls and circular pillar obstacles.
   * @param {CanvasRenderingContext2D} ctx
   */
  _renderStructures(ctx) {
    // Cover walls
    for (const wall of this._getActiveWalls()) {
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
    for (const obs of this._getActiveObstacles()) {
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

    // Solid kinetic objects (pushable crates)
    for (const obj of this._getActiveSolidObjects()) {
      const inside = this.isInside(obj.x, obj.y, 0);
      ctx.globalAlpha = inside ? 1 : 0.38;

      ctx.fillStyle = CONFIG.COLORS.SOLID_FILL;
      ctx.strokeStyle = CONFIG.COLORS.SOLID_STROKE;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(obj.x, obj.y, obj.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Cross-brace detail
      const d = obj.radius * 0.5;
      ctx.beginPath();
      ctx.moveTo(obj.x - d, obj.y - d);
      ctx.lineTo(obj.x + d, obj.y + d);
      ctx.moveTo(obj.x + d, obj.y - d);
      ctx.lineTo(obj.x - d, obj.y + d);
      ctx.stroke();
    }

    // Level 3+: rotating obstacle beams
    for (const beam of this._getActiveRotatingObstacles()) {
      const inside = this.isInside(beam.cx, beam.cy, 0);
      ctx.save();
      ctx.globalAlpha = inside ? 1 : 0.4;
      ctx.translate(beam.cx, beam.cy);
      ctx.rotate(beam.angle);
      ctx.fillStyle = '#1e293b';
      ctx.strokeStyle = '#f59e0b';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(-beam.halfLength, -beam.thickness / 2, beam.halfLength * 2, beam.thickness, 4);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    ctx.globalAlpha = 1;
  }

  /**
   * Draws the outer reference boundary, danger zone, and active shrinking perimeter.
   * @param {CanvasRenderingContext2D} ctx
   * @param {number} width
   * @param {number} height
   * @param {{ x: number, y: number, radius: number } | null} player
   */
  _renderBoundaries(ctx, width, height, player) {
    // Outer initial-arena reference ring
    ctx.setLineDash([8, 8]);
    ctx.strokeStyle = CONFIG.COLORS.OUTER_REF_RING;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(this.centerX, this.centerY, this.initialRadius, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    // Danger zone outside the active safe circle + subtle hazard stripes
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, width, height);
    ctx.arc(this.centerX, this.centerY, this.radius, 0, Math.PI * 2, true);
    ctx.clip('evenodd');

    ctx.fillStyle = CONFIG.COLORS.DANGER_FILL;
    ctx.fillRect(0, 0, width, height);

    ctx.strokeStyle = 'rgba(251, 113, 133, 0.08)';
    ctx.lineWidth = 2;
    const stripeGap = 28;
    const stripeShift = (this.pulsePhase * 6) % stripeGap;
    ctx.beginPath();
    for (let x = -height + stripeShift; x < width + height; x += stripeGap) {
      ctx.moveTo(x, 0);
      ctx.lineTo(x + height, height);
    }
    ctx.stroke();
    ctx.restore();

    const clearance =
      player !== null ? this.getDistanceToBoundary(player.x, player.y, player.radius) : Infinity;
    const nearBoundary = clearance <= 40;
    const isCritical = this.getPercentRemaining() <= 25 || nearBoundary;
    const ringColor = isCritical ? CONFIG.COLORS.ARENA_RING_WARN : CONFIG.COLORS.ARENA_RING;
    const pulseWidth = 3 + Math.sin(this.pulsePhase) * 0.8;

    // Animated rotating outer energy ring around the shrinking edge
    ctx.save();
    ctx.setLineDash([14, 10]);
    ctx.lineDashOffset = this.pulsePhase * 8;
    ctx.strokeStyle = isCritical ? 'rgba(251, 113, 133, 0.5)' : 'rgba(34, 211, 238, 0.4)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(this.centerX, this.centerY, this.radius + 7, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    // Animated inward contraction wave when arena is actively shrinking
    if (this.radius > this.minRadius + 8) {
      const waveRadius = Math.max(this.minRadius, this.radius - this.contractionPhase * 22);
      const waveAlpha = (1 - this.contractionPhase) * 0.38;
      ctx.strokeStyle = isCritical
        ? `rgba(251, 113, 133, ${waveAlpha.toFixed(3)})`
        : `rgba(34, 211, 238, ${waveAlpha.toFixed(3)})`;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(this.centerX, this.centerY, waveRadius, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Level 4+: next shrinking-stage target ring during active surges
    if (this.difficultyTier >= 4 && this.radius > this.minRadius + 12) {
      const nextStageRadius = Math.max(this.minRadius, this.radius - 34);
      ctx.save();
      ctx.setLineDash([4, 6]);
      ctx.strokeStyle = this.inShrinkSurge
        ? 'rgba(251, 113, 133, 0.5)'
        : 'rgba(245, 158, 11, 0.35)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(this.centerX, this.centerY, nextStageRadius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Active shrinking boundary ring
    ctx.strokeStyle = ringColor;
    ctx.lineWidth = pulseWidth;
    ctx.shadowColor = ringColor;
    ctx.shadowBlur = isCritical ? 18 : 12;
    ctx.beginPath();
    ctx.arc(this.centerX, this.centerY, this.radius, 0, Math.PI * 2);
    ctx.stroke();

    // Proximity warning arc & tether toward nearest boundary edge
    if (nearBoundary && player !== null) {
      const angleToPlayer = Math.atan2(player.y - this.centerY, player.x - this.centerX);
      const edgeX = this.centerX + Math.cos(angleToPlayer) * this.radius;
      const edgeY = this.centerY + Math.sin(angleToPlayer) * this.radius;

      ctx.strokeStyle = '#fb7185';
      ctx.lineWidth = 5;
      ctx.shadowBlur = 20;
      ctx.beginPath();
      ctx.arc(this.centerX, this.centerY, this.radius, angleToPlayer - 0.32, angleToPlayer + 0.32);
      ctx.stroke();

      ctx.shadowBlur = 0;
      ctx.setLineDash([4, 4]);
      ctx.strokeStyle = 'rgba(251, 113, 133, 0.75)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(player.x, player.y);
      ctx.lineTo(edgeX, edgeY);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // Perimeter tick marks + inward contraction chevrons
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

    if (this.radius > this.minRadius) {
      const chevrons = 8;
      const tipDist = this.radius - 13 - this.contractionPhase * 4;
      ctx.beginPath();
      for (let i = 0; i < chevrons; i += 1) {
        const angle = (i / chevrons) * Math.PI * 2;
        const tipX = this.centerX + Math.cos(angle) * tipDist;
        const tipY = this.centerY + Math.sin(angle) * tipDist;
        const wingDist = tipDist + 6;
        const spread = 0.045;
        ctx.moveTo(
          this.centerX + Math.cos(angle - spread) * wingDist,
          this.centerY + Math.sin(angle - spread) * wingDist
        );
        ctx.lineTo(tipX, tipY);
        ctx.lineTo(
          this.centerX + Math.cos(angle + spread) * wingDist,
          this.centerY + Math.sin(angle + spread) * wingDist
        );
      }
      ctx.stroke();
    }

    // On-canvas warning indicator during critical phase or edge proximity
    if (isCritical) {
      const warnAlpha = 0.65 + Math.sin(this.pulsePhase * 2) * 0.3;
      ctx.fillStyle = `rgba(251, 113, 133, ${warnAlpha.toFixed(2)})`;
      ctx.font = '700 11px "Segoe UI", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      const label =
        clearance < 0
          ? '! OUTSIDE SAFE ZONE — TAKING DAMAGE !'
          : nearBoundary
            ? '! DANGER: EDGE PROXIMITY !'
            : '! BOUNDARY CRITICAL !';
      ctx.fillText(label, this.centerX, 14);
    }
  }
}