import { CONFIG } from './config.js';

/**
 * Checks circle-to-circle overlap between two entities.
 * @param {{ x: number, y: number, radius: number }} a
 * @param {{ x: number, y: number, radius: number }} b
 * @returns {boolean}
 */
function circlesCollide(a, b) {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  const minDist = a.radius + b.radius;
  return dx * dx + dy * dy <= minDist * minDist;
}

/**
 * Manages collectible energy orbs and moving hazards inside the arena.
 */
export class EntityManager {
  constructor() {
    this.reset();
  }

  /** Clears all entities and resets spawn timers. */
  reset() {
    this.orbs = [];
    this.hazards = [];
    this.orbSpawnTimer = 0.6;
    this.hazardSpawnTimer = 1.4;
  }

  /**
   * Spawns and updates orbs and hazards, returning gameplay events for this frame.
   * @param {number} dt Delta time in seconds.
   * @param {import('./arena.js').Arena} arena
   * @param {import('./player.js').Player} player
   * @returns {{ orbsCollected: number, hitHazard: boolean }}
   */
  update(dt, arena, player) {
    this.orbSpawnTimer -= dt;
    if (this.orbSpawnTimer <= 0 && this.orbs.length < CONFIG.ENTITIES.MAX_ORBS) {
      this._spawnOrb(arena);
      this.orbSpawnTimer = CONFIG.ENTITIES.ORB_SPAWN_INTERVAL;
    }

    this.hazardSpawnTimer -= dt;
    if (this.hazardSpawnTimer <= 0 && this.hazards.length < CONFIG.ENTITIES.MAX_HAZARDS) {
      this._spawnHazard(arena, player);
      this.hazardSpawnTimer = CONFIG.ENTITIES.HAZARD_SPAWN_INTERVAL;
    }

    let orbsCollected = 0;
    for (let i = this.orbs.length - 1; i >= 0; i -= 1) {
      const orb = this.orbs[i];
      orb.pulse += dt * 5;
      if (!arena.isInside(orb.x, orb.y, orb.radius)) {
        this.orbs.splice(i, 1);
        continue;
      }
      if (circlesCollide(player, orb)) {
        this.orbs.splice(i, 1);
        orbsCollected += 1;
      }
    }

    let hitHazard = false;
    for (let i = this.hazards.length - 1; i >= 0; i -= 1) {
      const hazard = this.hazards[i];
      hazard.x += hazard.vx * dt;
      hazard.y += hazard.vy * dt;
      arena.bounceHazard(hazard);

      const outOfBounds =
        hazard.x < -60 ||
        hazard.x > CONFIG.CANVAS_WIDTH + 60 ||
        hazard.y < -60 ||
        hazard.y > CONFIG.CANVAS_HEIGHT + 60;

      if (outOfBounds) {
        this.hazards.splice(i, 1);
        continue;
      }

      if (circlesCollide(player, hazard)) {
        hitHazard = true;
      }
    }

    return { orbsCollected, hitHazard };
  }

  /**
   * Renders all active energy orbs and hazards.
   * @param {CanvasRenderingContext2D} ctx
   */
  render(ctx) {
    ctx.save();

    for (const orb of this.orbs) {
      const scale = 1 + Math.sin(orb.pulse) * 0.14;
      ctx.fillStyle = CONFIG.COLORS.ORB;
      ctx.shadowColor = CONFIG.COLORS.ORB;
      ctx.shadowBlur = 12;
      ctx.beginPath();
      ctx.arc(orb.x, orb.y, orb.radius * scale, 0, Math.PI * 2);
      ctx.fill();
    }

    for (const hazard of this.hazards) {
      ctx.fillStyle = CONFIG.COLORS.HAZARD;
      ctx.shadowColor = CONFIG.COLORS.HAZARD;
      ctx.shadowBlur = 12;
      ctx.beginPath();
      ctx.arc(hazard.x, hazard.y, hazard.radius, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }

  /**
   * Spawns a collectible orb at a random position safely inside the arena.
   * @param {import('./arena.js').Arena} arena
   */
  _spawnOrb(arena) {
    const safeRadius = Math.max(12, arena.radius - CONFIG.ENTITIES.ORB_RADIUS * 2.5);
    for (let attempt = 0; attempt < 12; attempt += 1) {
      const angle = Math.random() * Math.PI * 2;
      const dist = Math.sqrt(Math.random()) * safeRadius;
      const x = arena.centerX + Math.cos(angle) * dist;
      const y = arena.centerY + Math.sin(angle) * dist;
      if (!arena.isBlocked(x, y, CONFIG.ENTITIES.ORB_RADIUS + 4)) {
        this.orbs.push({
          x,
          y,
          radius: CONFIG.ENTITIES.ORB_RADIUS,
          pulse: Math.random() * Math.PI * 2,
        });
        return;
      }
    }
  }

  /**
   * Spawns a moving hazard from outside the arena aimed near the player.
   * @param {import('./arena.js').Arena} arena
   * @param {import('./player.js').Player} player
   */
  _spawnHazard(arena, player) {
    const angle = Math.random() * Math.PI * 2;
    const spawnDist = arena.initialRadius + 55;
    const x = arena.centerX + Math.cos(angle) * spawnDist;
    const y = arena.centerY + Math.sin(angle) * spawnDist;

    const aimSpread = (Math.random() - 0.5) * 0.45;
    const targetAngle = Math.atan2(player.y - y, player.x - x) + aimSpread;
    const speed =
      CONFIG.ENTITIES.HAZARD_MIN_SPEED +
      Math.random() * (CONFIG.ENTITIES.HAZARD_MAX_SPEED - CONFIG.ENTITIES.HAZARD_MIN_SPEED);

    this.hazards.push({
      x,
      y,
      vx: Math.cos(targetAngle) * speed,
      vy: Math.sin(targetAngle) * speed,
      radius: CONFIG.ENTITIES.HAZARD_RADIUS,
    });
  }
}
