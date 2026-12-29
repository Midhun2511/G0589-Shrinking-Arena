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
    this.pulseZones = [];
    this.powerups = [];
    this.orbSpawnTimer = 0.6;
    this.hazardSpawnTimer = 1.4;
    this.pulseSpawnTimer = 2.0;
    this.powerupSpawnTimer = 4.0;
  }

  /**
   * Spawns and updates orbs, power-ups, hazards, and difficulty-scaled challenges.
   * @param {number} dt Delta time in seconds.
   * @param {import('./arena.js').Arena} arena
   * @param {import('./player.js').Player} player
   * @param {number} [difficultyTier]
   * @returns {{ orbsCollected: number, hitHazard: boolean, collectedPowerups: string[], dodges: number }}
   */
  update(dt, arena, player, difficultyTier = 1) {
    this.orbSpawnTimer -= dt;
    if (this.orbSpawnTimer <= 0 && this.orbs.length < CONFIG.ENTITIES.MAX_ORBS) {
      this._spawnOrb(arena);
      this.orbSpawnTimer = CONFIG.ENTITIES.ORB_SPAWN_INTERVAL;
    }

    this.powerupSpawnTimer -= dt;
    if (this.powerupSpawnTimer <= 0 && this.powerups.length < CONFIG.ENTITIES.MAX_POWERUPS) {
      this._spawnPowerup(arena);
      this.powerupSpawnTimer = CONFIG.ENTITIES.POWERUP_SPAWN_INTERVAL;
    }

    const spawnInterval =
      difficultyTier === 1
        ? 3.4
        : Math.max(0.85, CONFIG.ENTITIES.HAZARD_SPAWN_INTERVAL - (difficultyTier - 1) * 0.28);
    const maxHazards =
      difficultyTier === 1
        ? 3
        : Math.min(16, CONFIG.ENTITIES.MAX_HAZARDS + (difficultyTier - 1) * 2);

    this.hazardSpawnTimer -= dt;
    if (this.hazardSpawnTimer <= 0 && this.hazards.length < maxHazards) {
      this._spawnHazard(arena, player, difficultyTier);
      if (difficultyTier >= 2 && Math.random() < 0.35 && this.hazards.length < maxHazards) {
        this._spawnHazard(arena, player, difficultyTier, true);
      }
      this.hazardSpawnTimer = spawnInterval;
    }

    // Tier 3+ challenge: telegraphed interior pulse zones
    if (difficultyTier >= 3) {
      this.pulseSpawnTimer -= dt;
      if (this.pulseSpawnTimer <= 0 && this.pulseZones.length < 2) {
        this._spawnPulseZone(arena);
        this.pulseSpawnTimer = Math.max(2.2, CONFIG.ENTITIES.PULSE_SPAWN_INTERVAL - (difficultyTier - 3) * 0.45);
      }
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

    const collectedPowerups = [];
    for (let i = this.powerups.length - 1; i >= 0; i -= 1) {
      const pu = this.powerups[i];
      pu.pulse += dt * 4.5;
      if (!arena.isInside(pu.x, pu.y, pu.radius)) {
        this.powerups.splice(i, 1);
        continue;
      }
      if (circlesCollide(player, pu)) {
        this.powerups.splice(i, 1);
        collectedPowerups.push(pu.type);
      }
    }

    let hitHazard = false;
    let dodges = 0;
    for (let i = this.hazards.length - 1; i >= 0; i -= 1) {
      const hazard = this.hazards[i];
      if (hazard.isSeeker) {
        const toPlayerX = player.x - hazard.x;
        const toPlayerY = player.y - hazard.y;
        const dist = Math.hypot(toPlayerX, toPlayerY) || 1;
        hazard.vx += (toPlayerX / dist) * 140 * dt;
        hazard.vy += (toPlayerY / dist) * 140 * dt;
        const speed = Math.hypot(hazard.vx, hazard.vy);
        if (speed > hazard.maxSpeed) {
          hazard.vx = (hazard.vx / speed) * hazard.maxSpeed;
          hazard.vy = (hazard.vy / speed) * hazard.maxSpeed;
        }
      }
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
      } else if (!hazard.nearMissed) {
        const dx = player.x - hazard.x;
        const dy = player.y - hazard.y;
        const nearDist = player.radius + hazard.radius + CONFIG.SCORING.NEAR_MISS_MARGIN;
        if (dx * dx + dy * dy <= nearDist * nearDist) {
          hazard.nearMissed = true;
          dodges += 1;
        }
      }
    }

    for (let i = this.pulseZones.length - 1; i >= 0; i -= 1) {
      const zone = this.pulseZones[i];
      zone.timer -= dt;
      if (zone.phase === 'charge' && zone.timer <= 0) {
        zone.phase = 'active';
        zone.timer = CONFIG.ENTITIES.PULSE_ACTIVE_TIME;
      } else if (zone.phase === 'active') {
        if (circlesCollide(player, zone)) {
          hitHazard = true;
        }
        if (zone.timer <= 0) {
          this.pulseZones.splice(i, 1);
        }
      }
    }

    return { orbsCollected, hitHazard, collectedPowerups, dodges };
  }

  /**
   * Renders all active pulse zones, energy orbs, and hazards.
   * @param {CanvasRenderingContext2D} ctx
   */
  render(ctx) {
    ctx.save();

    for (const zone of this.pulseZones) {
      if (zone.phase === 'charge') {
        const progress = 1 - zone.timer / CONFIG.ENTITIES.PULSE_CHARGE_TIME;
        ctx.strokeStyle = 'rgba(245, 158, 11, 0.7)';
        ctx.lineWidth = 2;
        ctx.setLineDash([5, 4]);
        ctx.beginPath();
        ctx.arc(zone.x, zone.y, zone.radius, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);

        ctx.fillStyle = 'rgba(245, 158, 11, 0.16)';
        ctx.beginPath();
        ctx.arc(zone.x, zone.y, zone.radius * progress, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = 'rgba(251, 113, 133, 0.45)';
        ctx.strokeStyle = CONFIG.COLORS.HAZARD;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(zone.x, zone.y, zone.radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
    }

    for (const orb of this.orbs) {
      const scale = 1 + Math.sin(orb.pulse) * 0.14;
      ctx.fillStyle = CONFIG.COLORS.ORB;
      ctx.shadowColor = CONFIG.COLORS.ORB;
      ctx.shadowBlur = 12;
      ctx.beginPath();
      ctx.arc(orb.x, orb.y, orb.radius * scale, 0, Math.PI * 2);
      ctx.fill();
    }

    for (const pu of this.powerups) {
      const scale = 1 + Math.sin(pu.pulse) * 0.1;
      const colorMap = {
        shield: '#38bdf8',
        medkit: '#34d399',
        speed: '#fbbf24',
        stabilizer: '#a78bfa',
      };
      const labelMap = {
        shield: 'S',
        medkit: '+',
        speed: '»',
        stabilizer: '◈',
      };
      const color = colorMap[pu.type] || '#38bdf8';

      ctx.fillStyle = 'rgba(13, 20, 36, 0.9)';
      ctx.strokeStyle = color;
      ctx.shadowColor = color;
      ctx.shadowBlur = 12;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(pu.x, pu.y, pu.radius * scale, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.shadowBlur = 0;
      ctx.fillStyle = color;
      ctx.font = '700 12px "Segoe UI", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(labelMap[pu.type] || '?', pu.x, pu.y + 0.5);
    }

    for (const hazard of this.hazards) {
      const color = hazard.isSeeker
        ? '#c084fc'
        : hazard.isFast
          ? '#f59e0b'
          : CONFIG.COLORS.HAZARD;
      ctx.fillStyle = color;
      ctx.shadowColor = color;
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
   * Spawns a survival power-up (shield, medkit, speed, or stabilizer) safely inside the arena.
   * @param {import('./arena.js').Arena} arena
   */
  _spawnPowerup(arena) {
    const types = ['shield', 'medkit', 'speed', 'stabilizer'];
    const type = types[Math.floor(Math.random() * types.length)];
    const safeRadius = Math.max(12, arena.radius - CONFIG.ENTITIES.POWERUP_RADIUS * 2.5);
    for (let attempt = 0; attempt < 12; attempt += 1) {
      const angle = Math.random() * Math.PI * 2;
      const dist = Math.sqrt(Math.random()) * safeRadius;
      const x = arena.centerX + Math.cos(angle) * dist;
      const y = arena.centerY + Math.sin(angle) * dist;
      if (!arena.isBlocked(x, y, CONFIG.ENTITIES.POWERUP_RADIUS + 4)) {
        this.powerups.push({
          x,
          y,
          radius: CONFIG.ENTITIES.POWERUP_RADIUS,
          type,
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
   * @param {number} [difficultyTier]
   * @param {boolean} [isFast]
   */
  _spawnHazard(arena, player, difficultyTier = 1, isFast = false) {
    const angle = Math.random() * Math.PI * 2;
    const spawnDist = arena.initialRadius + 55;
    const x = arena.centerX + Math.cos(angle) * spawnDist;
    const y = arena.centerY + Math.sin(angle) * spawnDist;

    const aimSpread = (Math.random() - 0.5) * 0.45;
    const targetAngle = Math.atan2(player.y - y, player.x - x) + aimSpread;
    const speedScale = (1 + (difficultyTier - 1) * 0.12) * (isFast ? 1.35 : 1);
    const speed =
      (CONFIG.ENTITIES.HAZARD_MIN_SPEED +
        Math.random() * (CONFIG.ENTITIES.HAZARD_MAX_SPEED - CONFIG.ENTITIES.HAZARD_MIN_SPEED)) *
      speedScale;

    const isSeeker = difficultyTier >= 5 && !isFast && Math.random() < 0.35;
    this.hazards.push({
      x,
      y,
      vx: Math.cos(targetAngle) * speed,
      vy: Math.sin(targetAngle) * speed,
      radius: isFast ? 8 : CONFIG.ENTITIES.HAZARD_RADIUS,
      isFast,
      isSeeker,
      maxSpeed: speed * 1.15,
    });
  }

  /**
   * Spawns a telegraphed pulse zone inside the current safe arena.
   * @param {import('./arena.js').Arena} arena
   */
  _spawnPulseZone(arena) {
    const maxOffset = Math.max(10, arena.radius - CONFIG.ENTITIES.PULSE_ZONE_RADIUS * 0.7);
    const angle = Math.random() * Math.PI * 2;
    const dist = Math.sqrt(Math.random()) * maxOffset;
    this.pulseZones.push({
      x: arena.centerX + Math.cos(angle) * dist,
      y: arena.centerY + Math.sin(angle) * dist,
      radius: CONFIG.ENTITIES.PULSE_ZONE_RADIUS,
      phase: 'charge',
      timer: CONFIG.ENTITIES.PULSE_CHARGE_TIME,
    });
  }
}
