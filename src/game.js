import { CONFIG } from './config.js';
import { InputHandler } from './input.js';
import { Arena } from './arena.js';
import { Player } from './player.js';
import { EntityManager } from './hazards.js';
import { EffectsManager } from './effects.js';
import { AudioManager } from './audio.js';

/**
 * Main game controller managing the 2D Canvas loop, state transitions, and HUD.
 */
export class Game {
  /**
   * @param {HTMLCanvasElement} canvas
   * @param {object} ui
   */
  constructor(canvas, ui) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.ui = ui;

    this.input = new InputHandler();
    this.arena = new Arena(CONFIG.CANVAS_WIDTH / 2, CONFIG.CANVAS_HEIGHT / 2);
    this.player = new Player(CONFIG.CANVAS_WIDTH / 2, CONFIG.CANVAS_HEIGHT / 2);
    this.entities = new EntityManager();
    this.effects = new EffectsManager();
    this.audio = new AudioManager();
    this.moveSoundTimer = 0;
    this.shrinkSoundTimer = 0;
    this.lastWarningSecond = 0;

    this.state = CONFIG.GAME_STATES.MENU;
    this.score = 0;
    this.elapsedTime = 0;
    this.selectedStartLevel = 1;
    this.difficultyTier = 1;
    this.showInstructions = false;
    this.dodgesCount = 0;
    this.lastDistanceScored = 0;
    this.level2Countdown = 0;
    this.level2Cleared = false;
    this.pendingNextTier = 2;
    this.endlessMode = false;
    this.bestScore = this._loadBestScore();
    this.shakeTimer = 0;
    this.damageVignette = 0;
    this.popups = [];
    this.lastFrameTime = 0;
    this.accumulator = 0;
    this.fps = CONFIG.LOOP.TARGET_FPS;
    this._fpsFrames = 0;
    this._fpsTimer = 0;
    this.rafId = null;

    this._onResize = () => this._configureCanvas();
    this._onVisibilityChange = () => {
      if (document.hidden && this.state === CONFIG.GAME_STATES.PLAYING) {
        this.togglePause();
      }
      this.lastFrameTime = performance.now();
      this.accumulator = 0;
    };

    this._onGesture = () => this.audio.unlock();
    window.addEventListener('pointerdown', this._onGesture);
    window.addEventListener('keydown', this._onGesture);
    window.addEventListener('resize', this._onResize);
    document.addEventListener('visibilitychange', this._onVisibilityChange);

    this._configureCanvas();
    this._bindUI();
    this._syncOverlays();
    this._updateHUD();
  }

  /**
   * Configures the canvas backing resolution for HiDPI displays and scales
   * its CSS dimensions to fit the viewport while preserving the 3:2 aspect ratio.
   */
  _configureCanvas() {
    const dpr = Math.min(window.devicePixelRatio || 1, CONFIG.LOOP.MAX_DPR);
    const logicalWidth = CONFIG.CANVAS_WIDTH;
    const logicalHeight = CONFIG.CANVAS_HEIGHT;

    this.canvas.width = Math.round(logicalWidth * dpr);
    this.canvas.height = Math.round(logicalHeight * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const stage = this.canvas.parentElement;
    if (stage) {
      const rect = stage.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        const scale = Math.min(rect.width / logicalWidth, rect.height / logicalHeight);
        this.canvas.style.width = `${Math.floor(logicalWidth * scale)}px`;
        this.canvas.style.height = `${Math.floor(logicalHeight * scale)}px`;
      }
    }
  }

  /** Starts the requestAnimationFrame loop with fixed-timestep frame-rate management. */
  startLoop() {
    if (this.rafId !== null) return;
    this.lastFrameTime = performance.now();
    this.accumulator = 0;

    const tick = (now) => {
      const frameTime = Math.min(
        CONFIG.LOOP.MAX_FRAME_TIME,
        Math.max(0, (now - this.lastFrameTime) / 1000)
      );
      this.lastFrameTime = now;

      this._updateFps(frameTime);
      this._handleGlobalInput();

      if (this.state === CONFIG.GAME_STATES.PLAYING) {
        this.accumulator += frameTime;
        const fixedDt = CONFIG.LOOP.FIXED_DT;
        while (this.accumulator >= fixedDt) {
          this._update(fixedDt);
          this.accumulator -= fixedDt;
          if (this.state !== CONFIG.GAME_STATES.PLAYING) {
            this.accumulator = 0;
            break;
          }
        }
      } else if (this.state === CONFIG.GAME_STATES.MENU) {
        this.player.updateIdle(frameTime);
      } else if (this.state !== CONFIG.GAME_STATES.PAUSED) {
        // Let bursts and shake finish on the level, victory and defeat screens
        this.effects.update(frameTime);
        this.shakeTimer = Math.max(0, this.shakeTimer - frameTime);
      }

      this._render();
      this.input.endFrame();

      this.rafId = requestAnimationFrame(tick);
    };

    this.rafId = requestAnimationFrame(tick);
  }

  /** Stops the animation loop. */
  stopLoop() {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  /** Cleans up loop and event listeners. */
  destroy() {
    this.stopLoop();
    this.input.destroy();
    window.removeEventListener('pointerdown', this._onGesture);
    window.removeEventListener('keydown', this._onGesture);
    window.removeEventListener('resize', this._onResize);
    document.removeEventListener('visibilitychange', this._onVisibilityChange);
  }

  /** Starts or restarts a fresh game run at the chosen starting level. */
  startNewGame(startLevel = this.selectedStartLevel) {
    const level = Math.max(1, Math.min(5, startLevel));
    this.arena.reset();
    this.player.reset();
    this.entities.reset();
    this.effects.reset();
    this.lastWarningSecond = 0;
    this.score = 0;
    this.difficultyTier = level;
    this.elapsedTime = (level - 1) * CONFIG.DIFFICULTY.TIER_DURATION;
    this.dodgesCount = 0;
    this.lastDistanceScored = 0;
    this.level2Countdown = level === 2 ? CONFIG.DIFFICULTY.TIER_DURATION : 0;
    this.level2Cleared = level > 2;
    this.pendingNextTier = level + 1;
    this.endlessMode = false;
    this.showInstructions = false;
    this.shakeTimer = 0;
    this.damageVignette = 0;
    this.popups = [];
    this.arena.setDifficulty(level);
    this.state = CONFIG.GAME_STATES.PLAYING;
    this._syncOverlays();
    this._updateHUD();
  }

  /** Toggles between PLAYING and PAUSED states. */
  togglePause() {
    if (this.state === CONFIG.GAME_STATES.PLAYING) {
      this.state = CONFIG.GAME_STATES.PAUSED;
    } else if (this.state === CONFIG.GAME_STATES.PAUSED) {
      this.state = CONFIG.GAME_STATES.PLAYING;
    }
    this._syncOverlays();
  }

  /** Handles keyboard shortcuts for pause and menu start/restart. */
  _handleGlobalInput() {
    if (this.input.consumeAnyPress(['KeyM'])) this.toggleMute();

    if (this.input.consumeAnyPress(['KeyP', 'Escape'])) {
      if (
        this.state === CONFIG.GAME_STATES.PLAYING ||
        this.state === CONFIG.GAME_STATES.PAUSED
      ) {
        this.togglePause();
        return;
      }
    }

    if (
      (this.state === CONFIG.GAME_STATES.MENU ||
        this.state === CONFIG.GAME_STATES.GAME_OVER ||
        this.state === CONFIG.GAME_STATES.VICTORY) &&
      this.input.consumeAnyPress(['Enter'])
    ) {
      this.startNewGame();
      return;
    }

    if (
      this.state === CONFIG.GAME_STATES.LEVEL_COMPLETE &&
      this.input.consumeAnyPress(['Enter', 'Space'])
    ) {
      this.proceedToNextLevel();
    }
  }

  /** Toggles all sound and updates the button label. */
  toggleMute() {
    const muted = this.audio.toggleMute();
    this.ui.muteBtn.textContent = muted ? 'SOUND: OFF' : 'SOUND: ON';
  }

  /** Leaves the current run and returns to the start menu. */
  quitToMenu() {
    this.player.reset();
    this.arena.reset();
    this.entities.reset();
    this.effects.reset();
    this.popups = [];
    this.damageVignette = 0;
    this.score = 0;
    this.elapsedTime = 0;
    this.difficultyTier = 1;
    this.level2Countdown = 0;
    this.showInstructions = false;
    this.state = CONFIG.GAME_STATES.MENU;
    this._syncOverlays();
    this._updateHUD();
  }

  /**
   * Tracks smoothed FPS once every 0.5 seconds.
   * @param {number} frameTime
   */
  _updateFps(frameTime) {
    this._fpsFrames += 1;
    this._fpsTimer += frameTime;
    if (this._fpsTimer >= 0.5) {
      this.fps = Math.round(this._fpsFrames / this._fpsTimer);
      this._fpsFrames = 0;
      this._fpsTimer = 0;
      if (this.ui.hudFps) {
        this.ui.hudFps.textContent = String(this.fps);
      }
    }
  }

  /**
   * Advances simulation state for one fixed timestep.
   * @param {number} dt
   */
  _update(dt) {
    if (this.state !== CONFIG.GAME_STATES.PLAYING) {
      return;
    }

    this.elapsedTime += dt;
    this.score += dt * CONFIG.SCORING.SURVIVAL_PER_SEC * this.difficultyTier;

    const nextTier = Math.min(
      CONFIG.DIFFICULTY.MAX_TIER,
      1 + Math.floor(this.elapsedTime / CONFIG.DIFFICULTY.TIER_DURATION)
    );
    if (nextTier > this.difficultyTier) {
      if (!this.endlessMode && this.difficultyTier === 5) {
        this._triggerVictory();
        return;
      }
      if (!this.endlessMode && nextTier <= 5) {
        this._triggerLevelComplete(this.difficultyTier, nextTier);
        return;
      }

      const completedTier = this.difficultyTier;
      const levelBonus = completedTier * CONFIG.SCORING.LEVEL_COMPLETE_BASE;
      this.score += levelBonus;
      this.difficultyTier = nextTier;
      this.arena.setDifficulty(this.difficultyTier);
      this._spawnPopup(
        CONFIG.CANVAS_WIDTH / 2,
        44,
        `TIER ${completedTier} COMPLETE! +${levelBonus}`,
        CONFIG.COLORS.ORB
      );
      this._spawnPopup(
        CONFIG.CANVAS_WIDTH / 2,
        64,
        `TIER ${this.difficultyTier} — ARENA ACCELERATING`,
        CONFIG.COLORS.ARENA_RING_WARN
      );
    }

    if (this.level2Countdown > 0 && !this.level2Cleared) {
      this.level2Countdown = Math.max(0, this.level2Countdown - dt);
    }

    if (this.shakeTimer > 0) {
      this.shakeTimer = Math.max(0, this.shakeTimer - dt);
    }
    this.damageVignette = Math.max(0, this.damageVignette - dt * 1.4);
    for (let i = this.popups.length - 1; i >= 0; i -= 1) {
      const p = this.popups[i];
      p.y -= 28 * dt;
      p.timer -= dt;
      if (p.timer <= 0) {
        this.popups.splice(i, 1);
      }
    }

    this.arena.update(dt);
    const wasDashing = this.player.dashTimer > 0;
    this.player.update(dt, this.input);
    if (!wasDashing && this.player.dashTimer > 0) {
      this.audio.dash();
      this.effects.emitRing(this.player.x, this.player.y, CONFIG.COLORS.PLAYER_DASH, 32);
    }
    this._updateAmbience(dt);
    this.arena.applyPlatformCarry(this.player, dt);

    const deltaDist = Math.max(0, this.player.distanceTraveled - this.lastDistanceScored);
    this.lastDistanceScored = this.player.distanceTraveled;
    this.score += deltaDist * CONFIG.SCORING.DISTANCE_PER_PX;

    const boundaryState = this.arena.applyBoundaryCollision(this.player, dt);
    this.arena.resolveCollision(this.player);

    // Re-check safe zone after resolving walls/obstacles
    const outsideSafeZone =
      boundaryState.outside || !this.arena.isInside(this.player.x, this.player.y, this.player.radius);
    this.player.outsideZone = outsideSafeZone;

    const { orbsCollected, hitHazard, collectedPowerups, dodges } = this.entities.update(
      dt,
      this.arena,
      this.player,
      this.difficultyTier
    );
    if (dodges > 0) {
      this.dodgesCount += dodges;
      const dodgePts = dodges * CONFIG.SCORING.AVOIDANCE_BONUS;
      this.score += dodgePts;
      this._spawnPopup(this.player.x, this.player.y - 26, `+${dodgePts} DODGE!`, '#67e8f9');
    }
    if (orbsCollected > 0) {
      this.audio.orb();
      this.effects.emitBurst(this.player.x, this.player.y, CONFIG.COLORS.ORB);
      const prevHealth = this.player.health;
      this.score += orbsCollected * CONFIG.ENTITIES.ORB_SCORE;
      this.arena.expand(orbsCollected * CONFIG.ARENA.ORB_EXPANSION_BONUS);
      this.player.heal(orbsCollected * CONFIG.PLAYER.ORB_HEAL);
      const healed = Math.round(this.player.health - prevHealth);
      this._spawnPopup(
        this.player.x,
        this.player.y - 18,
        healed > 0 ? `+${healed} HP` : `+${orbsCollected * CONFIG.ENTITIES.ORB_SCORE}`,
        CONFIG.COLORS.ORB
      );
    }

    for (const type of collectedPowerups) {
      this._applyPowerup(type);
      this.audio.powerup();
      this.effects.emitRing(this.player.x, this.player.y, '#a78bfa', 56);
    }

    if (outsideSafeZone && this.player.shieldTimer <= 0) {
      this.damageVignette = Math.min(0.65, this.damageVignette + dt * 2.4);
      const eliminatedByZone = this.player.takeDamage(CONFIG.PLAYER.OUTSIDE_DAMAGE_PER_SEC * dt);
      if (eliminatedByZone) {
        this._triggerGameOver('OUTSIDE SAFE ZONE — ELIMINATED');
        return;
      }
    }

    if (this.arena.isInDangerZone(this.player) && !this.player.isInvulnerable()) {
      this.damageVignette = Math.min(0.65, this.damageVignette + dt * 2.2);
      const eliminatedByDanger = this.player.takeDamage(28 * dt);
      if (eliminatedByDanger) {
        this._triggerGameOver('DANGER ZONE — ELIMINATED');
        return;
      }
    }

    if (hitHazard && !this.player.isInvulnerable()) {
      this.shakeTimer = 0.22;
      this.audio.hit();
      this.effects.emitBurst(this.player.x, this.player.y, CONFIG.COLORS.HAZARD, 18, 190);
      this.damageVignette = 0.55;
      this._spawnPopup(
        this.player.x,
        this.player.y - 20,
        `-${CONFIG.PLAYER.HAZARD_DAMAGE} HP`,
        CONFIG.COLORS.HAZARD
      );
      const eliminatedByHazard = this.player.takeDamage(CONFIG.PLAYER.HAZARD_DAMAGE, true);
      if (eliminatedByHazard) {
        this._triggerGameOver('HAZARD IMPACT — ELIMINATED');
        return;
      }
    }

    this._updateHUD();
  }

  /**
   * Music, movement, shrink and countdown sounds plus perimeter sparks.
   * @param {number} dt
   */
  _updateAmbience(dt) {
    this.effects.update(dt);
    this.audio.updateMusic(dt, this.difficultyTier);

    this.moveSoundTimer -= dt;
    if (this.player.isMoving && this.moveSoundTimer <= 0) {
      this.audio.move();
      this.moveSoundTimer = 0.24;
    }

    const shrinking = this.arena.radius > this.arena.minRadius && this.arena.stabilizeTimer <= 0;
    this.shrinkSoundTimer -= dt;
    if (shrinking && this.shrinkSoundTimer <= 0) {
      this.audio.shrink();
      this.shrinkSoundTimer = this.arena.inShrinkSurge ? 0.6 : 1.6;
    }
    if (shrinking && Math.random() < dt * 14) {
      const { centerX, centerY, radius } = this.arena;
      this.effects.emitContractionSpark(centerX, centerY, radius, CONFIG.COLORS.ARENA_RING);
    }

    const left = this.difficultyTier * CONFIG.DIFFICULTY.TIER_DURATION - this.elapsedTime;
    const second = Math.ceil(left);
    if (this.difficultyTier <= 5 && second >= 1 && second <= 3 && second !== this.lastWarningSecond) {
      this.audio.warning();
    }
    this.lastWarningSecond = second;
  }

  /**
   * Applies the effect of a collected survival power-up and spawns feedback.
   * @param {'shield' | 'medkit' | 'speed' | 'stabilizer'} type
   */
  _applyPowerup(type) {
    if (type === 'shield') {
      this.player.activateShield(CONFIG.ENTITIES.SHIELD_DURATION);
      this._spawnPopup(this.player.x, this.player.y - 24, 'SHIELD 5s!', '#38bdf8');
    } else if (type === 'medkit') {
      this.player.heal(CONFIG.ENTITIES.MEDKIT_HEAL);
      this._spawnPopup(
        this.player.x,
        this.player.y - 24,
        `+${CONFIG.ENTITIES.MEDKIT_HEAL} HP!`,
        '#34d399'
      );
    } else if (type === 'speed') {
      this.player.activateSpeedBoost(CONFIG.ENTITIES.SPEED_DURATION);
      this._spawnPopup(this.player.x, this.player.y - 24, 'SPEED BOOST!', '#fbbf24');
    } else if (type === 'stabilizer') {
      this.arena.stabilize(CONFIG.ENTITIES.STABILIZE_DURATION, CONFIG.ENTITIES.STABILIZE_EXPAND);
      this._spawnPopup(this.player.x, this.player.y - 24, 'ARENA STABILIZED!', '#a78bfa');
    }
  }

  /**
   * Spawns a short-lived floating feedback label.
   * @param {number} x
   * @param {number} y
   * @param {string} text
   * @param {string} color
   */
  _spawnPopup(x, y, text, color) {
    this.popups.push({ x, y, text, color, timer: 0.75, maxTime: 0.75 });
  }

  /** Renders the full 2D Canvas scene using logical coordinates. */
  _render() {
    const { ctx } = this;
    const width = CONFIG.CANVAS_WIDTH;
    const height = CONFIG.CANVAS_HEIGHT;

    ctx.fillStyle = CONFIG.COLORS.BACKGROUND;
    ctx.fillRect(0, 0, width, height);

    ctx.save();
    if (this.shakeTimer > 0) {
      const mag = (this.shakeTimer / 0.22) * 5;
      ctx.translate((Math.random() - 0.5) * mag * 2, (Math.random() - 0.5) * mag * 2);
    }

    this.arena.render(ctx, width, height, this.player);
    this.entities.render(ctx);
    this.player.render(ctx);
    this.effects.render(ctx);

    for (const p of this.popups) {
      ctx.globalAlpha = Math.max(0, p.timer / p.maxTime);
      ctx.fillStyle = p.color;
      ctx.font = '700 12px "Segoe UI", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(p.text, p.x, p.y);
    }
    ctx.globalAlpha = 1;
    ctx.restore();

    if (this.state === CONFIG.GAME_STATES.PLAYING && this.difficultyTier === 1) {
      this._renderTutorialGuide(ctx, width, height);
    } else if (
      this.state === CONFIG.GAME_STATES.PLAYING &&
      this.level2Countdown > 0 &&
      !this.level2Cleared
    ) {
      this._renderLevel2Countdown(ctx, width, height);
    }

    if (this.damageVignette > 0.01) {
      const grad = ctx.createRadialGradient(
        width / 2,
        height / 2,
        height * 0.25,
        width / 2,
        height / 2,
        width * 0.65
      );
      grad.addColorStop(0, 'rgba(251, 113, 133, 0)');
      grad.addColorStop(1, `rgba(251, 113, 133, ${this.damageVignette.toFixed(3)})`);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, width, height);
    }
  }

  /**
   * Renders beginner-friendly movement and survival instructions during Level 1.
   * @param {CanvasRenderingContext2D} ctx
   * @param {number} width
   * @param {number} height
   */
  _renderTutorialGuide(ctx, width, height) {
    const boxW = 540;
    const boxH = 54;
    const bx = (width - boxW) / 2;
    const by = height - boxH - 12;

    ctx.save();
    ctx.fillStyle = 'rgba(7, 11, 20, 0.82)';
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.38)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(bx, by, boxW, boxH, 10);
    ctx.fill();
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.fillStyle = CONFIG.COLORS.ARENA_RING;
    ctx.font = '700 11px "Segoe UI", system-ui, sans-serif';
    ctx.fillText('LEVEL 1 — TUTORIAL ARENA', width / 2, by + 16);

    ctx.fillStyle = '#e2e8f0';
    ctx.font = '500 11px "Segoe UI", system-ui, sans-serif';
    ctx.fillText(
      'Move: WASD / Arrows  •  Dash: Space  •  Stay inside the ring & collect green cores to heal',
      width / 2,
      by + 36
    );
    ctx.restore();
  }

  /**
   * Renders the Level 2 survival countdown constraint banner.
   * @param {CanvasRenderingContext2D} ctx
   * @param {number} width
   * @param {number} height
   */
  _renderLevel2Countdown(ctx, width, height) {
    const boxW = 360;
    const boxH = 34;
    const bx = (width - boxW) / 2;
    const by = height - boxH - 12;

    ctx.save();
    ctx.fillStyle = 'rgba(7, 11, 20, 0.82)';
    ctx.strokeStyle = 'rgba(245, 158, 11, 0.55)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(bx, by, boxW, boxH, 8);
    ctx.fill();
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#fbbf24';
    ctx.font = '700 12px "Segoe UI", system-ui, sans-serif';
    ctx.fillText(
      `LEVEL 2 — SHIFTING STAGE  •  SURVIVE: ${this.level2Countdown.toFixed(1)}s`,
      width / 2,
      by + boxH / 2
    );
    ctx.restore();
  }

  /** Advances from the level-completion screen into the next level. */
  proceedToNextLevel() {
    if (this.state !== CONFIG.GAME_STATES.LEVEL_COMPLETE) return;
    this.difficultyTier = this.pendingNextTier;
    // Each level opens with a full-size arena, matching direct level select
    this.arena.reset();
    this.arena.setDifficulty(this.difficultyTier);
    this.entities.reset();
    this.effects.reset();
    this.player.heal(20);
    if (this.difficultyTier === 2 && !this.level2Cleared) {
      this.level2Countdown = CONFIG.DIFFICULTY.TIER_DURATION;
    }

    const levelMessages = {
      2: 'LEVEL 2 — SHIFTING STAGE & MOVING PLATFORMS',
      3: 'LEVEL 3 — ROTATING OBSTACLES & DANGER ZONES',
      4: 'LEVEL 4 — MULTI-STAGE SHRINK & DISAPPEARING PLATFORMS',
      5: 'LEVEL 5 — ULTIMATE SURVIVAL CHALLENGE',
    };
    this._spawnPopup(
      CONFIG.CANVAS_WIDTH / 2,
      64,
      levelMessages[this.difficultyTier] || `LEVEL ${this.difficultyTier}`,
      CONFIG.COLORS.ARENA_RING_WARN
    );

    this.state = CONFIG.GAME_STATES.PLAYING;
    this._updateHUD();
    this._syncOverlays();
  }

  /** Continues from the Victory screen into Endless Escalation (Tier 6+). */
  enterEndlessMode() {
    if (this.state !== CONFIG.GAME_STATES.VICTORY) return;
    this.endlessMode = true;
    this.difficultyTier = 6;
    this.arena.reset();
    this.arena.setDifficulty(6);
    this.entities.reset();
    this.player.heal(35);
    this.state = CONFIG.GAME_STATES.PLAYING;
    this._spawnPopup(
      CONFIG.CANVAS_WIDTH / 2,
      64,
      'ENDLESS MODE — TIER 6 ACTIVE!',
      CONFIG.COLORS.ARENA_RING_WARN
    );
    this._updateHUD();
    this._syncOverlays();
  }

  /**
   * Formats run summary text for win and lose screens.
   * @param {number} finalScore
   * @returns {string}
   */
  _formatFinalStats(finalScore) {
    return (
      `Score: ${finalScore} \u2022 Best: ${this.bestScore} \u2022 Time: ${this.elapsedTime.toFixed(1)}s \u2022 ` +
      `Dist: ${Math.round(this.player.distanceTraveled)}px \u2022 Dodges: ${this.dodgesCount}`
    );
  }

  /**
   * Updates persisted best score and returns the rounded final score.
   * @returns {number}
   */
  _finalizeScore() {
    const finalScore = Math.floor(this.score);
    if (finalScore > this.bestScore) {
      this.bestScore = finalScore;
      this._saveBestScore(this.bestScore);
    }
    return finalScore;
  }

  /**
   * Pauses at LEVEL_COMPLETE after clearing a stage and displays progression stats.
   * @param {number} completedTier
   * @param {number} nextTier
   */
  _triggerLevelComplete(completedTier, nextTier) {
    const levelBonus = completedTier * CONFIG.SCORING.LEVEL_COMPLETE_BASE;
    this.score += levelBonus;
    if (completedTier === 2) {
      this.level2Cleared = true;
      this.level2Countdown = 0;
      this.score += 500;
    }
    this.audio.levelComplete();
    this.pendingNextTier = nextTier;
    this.state = CONFIG.GAME_STATES.LEVEL_COMPLETE;

    if (this.ui.levelCompleteTitle) {
      this.ui.levelCompleteTitle.textContent = `LEVEL ${completedTier} COMPLETE`;
    }
    if (this.ui.levelCompleteStats) {
      this.ui.levelCompleteStats.textContent =
        `Score: ${Math.floor(this.score)} \u2022 Bonus: +${levelBonus} \u2022 HP: ${this.player.getHealthPercent()}%`;
    }
    this._updateHUD();
    this._syncOverlays();
  }

  /** Transitions to VICTORY after surviving Level 5. */
  _triggerVictory() {
    this.score += 1500;
    this.audio.victory();
    this.effects.emitRing(this.player.x, this.player.y, CONFIG.COLORS.ORB, 160);
    this.state = CONFIG.GAME_STATES.VICTORY;
    const finalScore = this._finalizeScore();
    if (this.ui.victoryStats) {
      this.ui.victoryStats.textContent = `${this._formatFinalStats(finalScore)} (+1500 Victory Bonus)`;
    }
    this._updateHUD();
    this._syncOverlays();
  }

  /**
   * Transitions to GAME_OVER and persists high score.
   * @param {string} [reason]
   */
  _triggerGameOver(reason = 'ARENA BREACH') {
    this.state = CONFIG.GAME_STATES.GAME_OVER;
    this.audio.defeat();
    this.shakeTimer = 0.22;
    this.effects.emitBurst(this.player.x, this.player.y, CONFIG.COLORS.HAZARD, 40, 260);
    const finalScore = this._finalizeScore();
    if (this.ui.gameOverReason) {
      this.ui.gameOverReason.textContent = reason;
    }
    this.ui.finalStats.textContent = this._formatFinalStats(finalScore);
    this._updateHUD();
    this._syncOverlays();
  }

  /** Wires overlay button click handlers and level selection. */
  _bindUI() {
    this.ui.startBtn.addEventListener('click', () => this.startNewGame(this.selectedStartLevel));
    this.ui.instructionsBtn.addEventListener('click', () => {
      this.showInstructions = true;
      this._syncOverlays();
    });
    this.ui.backToMenuBtn.addEventListener('click', () => {
      this.showInstructions = false;
      this._syncOverlays();
    });
    this.ui.levelButtons.forEach((btn) => {
      btn.addEventListener('click', () => {
        this.selectedStartLevel = Number(btn.dataset.level) || 1;
        this.ui.levelButtons.forEach((b) =>
          b.classList.toggle('level-btn--active', b === btn)
        );
      });
    });
    this.ui.muteBtn.addEventListener('click', () => this.toggleMute());
    this.ui.menuPauseBtn.addEventListener('click', () => this.quitToMenu());
    this.ui.menuOverBtn.addEventListener('click', () => this.quitToMenu());
    // Drop focus so Enter/Space do not re-trigger the last clicked button
    document.querySelectorAll('button').forEach((b) => b.addEventListener('click', () => b.blur()));
    this.ui.resumeBtn.addEventListener('click', () => this.togglePause());
    this.ui.restartPauseBtn.addEventListener('click', () => this.startNewGame(this.difficultyTier));
    this.ui.nextLevelBtn.addEventListener('click', () => this.proceedToNextLevel());
    this.ui.restartLevelBtn.addEventListener('click', () => this.startNewGame(this.difficultyTier));
    this.ui.victoryRestartBtn.addEventListener('click', () => this.startNewGame(1));
    this.ui.endlessBtn.addEventListener('click', () => this.enterEndlessMode());
    this.ui.restartBtn.addEventListener('click', () => this.startNewGame(this.selectedStartLevel));
  }

  /** Updates overlay visibility based on current game state. */
  _syncOverlays() {
    const { MENU, PAUSED, LEVEL_COMPLETE, VICTORY, GAME_OVER } = CONFIG.GAME_STATES;
    this.ui.menuOverlay.classList.toggle(
      'overlay--visible',
      this.state === MENU && !this.showInstructions
    );
    this.ui.instructionsOverlay.classList.toggle(
      'overlay--visible',
      this.state === MENU && this.showInstructions
    );
    this.ui.pauseOverlay.classList.toggle('overlay--visible', this.state === PAUSED);
    this.ui.levelCompleteOverlay.classList.toggle(
      'overlay--visible',
      this.state === LEVEL_COMPLETE
    );
    this.ui.victoryOverlay.classList.toggle('overlay--visible', this.state === VICTORY);
    this.ui.gameOverOverlay.classList.toggle('overlay--visible', this.state === GAME_OVER);
  }

  /** Refreshes HUD text values. */
  _updateHUD() {
    this.ui.hudScore.textContent = String(Math.floor(this.score));
    this.ui.hudTime.textContent = `${this.elapsedTime.toFixed(1)}s`;
    this.ui.hudArena.textContent = `${this.arena.getPercentRemaining()}%`;
    this.ui.hudBest.textContent = String(this.bestScore);
    if (this.ui.hudHealth) {
      const hpPct = this.player.getHealthPercent();
      this.ui.hudHealth.textContent = `${hpPct}%`;
      this.ui.hudHealth.classList.toggle('hud-value--danger', hpPct <= 35);
    }
    if (this.ui.hudTier) {
      this.ui.hudTier.textContent = String(this.difficultyTier);
    }
    if (this.ui.hudCountdown) {
      if (this.level2Countdown > 0 && !this.level2Cleared) {
        this.ui.hudCountdown.textContent = `${this.level2Countdown.toFixed(1)}s`;
      } else if (this.difficultyTier >= CONFIG.DIFFICULTY.MAX_TIER) {
        this.ui.hudCountdown.textContent = 'MAX';
      } else {
        const nextTierTime = this.difficultyTier * CONFIG.DIFFICULTY.TIER_DURATION;
        const remaining = Math.max(0, nextTierTime - this.elapsedTime);
        this.ui.hudCountdown.textContent = `${remaining.toFixed(1)}s`;
      }
    }
    if (this.ui.hudZone) {
      const clearance = this.arena.getDistanceToBoundary(
        this.player.x,
        this.player.y,
        this.player.radius
      );
      const inDanger = this.player.outsideZone || this.arena.isInDangerZone(this.player);
      const isStabilized = this.arena.stabilizeTimer > 0;

      this.ui.hudZone.classList.remove(
        'hud-value--safe',
        'hud-value--warn',
        'hud-value--danger',
        'hud-value--stable'
      );

      if (inDanger) {
        this.ui.hudZone.textContent = 'DANGER';
        this.ui.hudZone.classList.add('hud-value--danger');
      } else if (isStabilized) {
        this.ui.hudZone.textContent = 'STABLE';
        this.ui.hudZone.classList.add('hud-value--stable');
      } else if (clearance <= 40) {
        this.ui.hudZone.textContent = 'EDGE!';
        this.ui.hudZone.classList.add('hud-value--warn');
      } else {
        this.ui.hudZone.textContent = 'SAFE';
        this.ui.hudZone.classList.add('hud-value--safe');
      }
    }
  }

  /** @returns {number} */
  _loadBestScore() {
    try {
      const saved = localStorage.getItem(CONFIG.BEST_SCORE_KEY);
      return saved ? Math.max(0, parseInt(saved, 10) || 0) : 0;
    } catch {
      return 0;
    }
  }

  /** @param {number} value */
  _saveBestScore(value) {
    try {
      localStorage.setItem(CONFIG.BEST_SCORE_KEY, String(value));
    } catch {
      // Ignore storage errors in restricted contexts
    }
  }
}