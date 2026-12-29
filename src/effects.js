/**
 * Lightweight particle and expanding shockwave ring manager for visual effects.
 */
export class EffectsManager {
  constructor() {
    this.reset();
  }

  /** Clears all active particles and shockwave rings. */
  reset() {
    this.particles = [];
    this.rings = [];
  }

  /**
   * Emits a radial burst of particles at (x, y).
   * @param {number} x
   * @param {number} y
   * @param {string} color
   * @param {number} [count]
   * @param {number} [speed]
   */
  emitBurst(x, y, color, count = 14, speed = 160) {
    for (let i = 0; i < count; i += 1) {
      const angle = (i / count) * Math.PI * 2 + (Math.random() - 0.5) * 0.4;
      const mag = speed * (0.45 + Math.random() * 0.7);
      const life = 0.28 + Math.random() * 0.25;
      this.particles.push({
        x,
        y,
        vx: Math.cos(angle) * mag,
        vy: Math.sin(angle) * mag,
        radius: 2 + Math.random() * 2.5,
        color,
        life,
        maxLife: life,
      });
    }
  }

  /**
   * Emits an expanding shockwave ring at (x, y).
   * @param {number} x
   * @param {number} y
   * @param {string} color
   * @param {number} [maxRadius]
   */
  emitRing(x, y, color, maxRadius = 46) {
    this.rings.push({
      x,
      y,
      radius: 8,
      maxRadius,
      color,
      life: 0.35,
      maxLife: 0.35,
    });
  }

  /**
   * Emits an inward-drifting particle from the shrinking arena perimeter.
   * @param {number} centerX
   * @param {number} centerY
   * @param {number} radius
   * @param {string} color
   */
  emitContractionSpark(centerX, centerY, radius, color) {
    const angle = Math.random() * Math.PI * 2;
    const x = centerX + Math.cos(angle) * radius;
    const y = centerY + Math.sin(angle) * radius;
    const speed = 32 + Math.random() * 28;
    const life = 0.45 + Math.random() * 0.25;
    this.particles.push({
      x,
      y,
      vx: -Math.cos(angle) * speed,
      vy: -Math.sin(angle) * speed,
      radius: 1.6 + Math.random() * 1.4,
      color,
      life,
      maxLife: life,
    });
  }

  /**
   * Advances all active particles and shockwave rings.
   * @param {number} dt
   */
  update(dt) {
    const drag = Math.exp(-4.5 * dt);
    for (let i = this.particles.length - 1; i >= 0; i -= 1) {
      const p = this.particles[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= drag;
      p.vy *= drag;
      p.life -= dt;
      if (p.life <= 0) {
        this.particles.splice(i, 1);
      }
    }

    for (let i = this.rings.length - 1; i >= 0; i -= 1) {
      const r = this.rings[i];
      r.life -= dt;
      const progress = 1 - Math.max(0, r.life / r.maxLife);
      r.radius = 8 + (r.maxRadius - 8) * progress;
      if (r.life <= 0) {
        this.rings.splice(i, 1);
      }
    }
  }

  /**
   * Renders particles and shockwave rings.
   * @param {CanvasRenderingContext2D} ctx
   */
  render(ctx) {
    ctx.save();

    for (const r of this.rings) {
      const alpha = Math.max(0, r.life / r.maxLife);
      ctx.globalAlpha = alpha * 0.85;
      ctx.strokeStyle = r.color;
      ctx.lineWidth = 2.5 * alpha + 0.5;
      ctx.beginPath();
      ctx.arc(r.x, r.y, r.radius, 0, Math.PI * 2);
      ctx.stroke();
    }

    for (const p of this.particles) {
      const alpha = Math.max(0, p.life / p.maxLife);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.radius * (0.4 + 0.6 * alpha), 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }
}