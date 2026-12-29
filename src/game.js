import { CONFIG } from './config.js';
import { InputHandler } from './input.js';
import { Arena } from './arena.js';
import { Player } from './player.js';
import { EntityManager } from './hazards.js';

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

    this.state = CONFIG.GAME_STATES.MENU;
    this.score = 0;
    this.elapsedTime = 0;
    this.bestScore = this._loadBestScore();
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
    window.removeEventListener('resize', this._onResize);
    document.removeEventListener('visibilitychange', this._onVisibilityChange);
  }

  /** Starts or restarts a fresh game run. */
  startNewGame() {
    this.arena.reset();
    this.player.reset();
    this.entities.reset();
    this.score = 0;
    this.elapsedTime = 0;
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
      (this.state === CONFIG.GAME_STATES.MENU || this.state === CONFIG.GAME_STATES.GAME_OVER) &&
      this.input.consumeAnyPress(['Enter'])
    ) {
      this.startNewGame();
    }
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
    this.score += dt * 10;

    this.arena.update(dt);
    this.player.update(dt, this.input);

    const boundaryState = this.arena.applyBoundaryCollision(this.player, dt);
    this.arena.resolveCollision(this.player);

    // Re-check safe zone after resolving walls/obstacles
    const outsideSafeZone =
      boundaryState.outside || !this.arena.isInside(this.player.x, this.player.y, this.player.radius);
    this.player.outsideZone = outsideSafeZone;

    const { orbsCollected, hitHazard } = this.entities.update(dt, this.arena, this.player);
    if (orbsCollected > 0) {
      this.score += orbsCollected * CONFIG.ENTITIES.ORB_SCORE;
      this.arena.expand(orbsCollected * CONFIG.ARENA.ORB_EXPANSION_BONUS);
      this.player.heal(orbsCollected * CONFIG.PLAYER.ORB_HEAL);
    }

    if (outsideSafeZone) {
      const eliminatedByZone = this.player.takeDamage(CONFIG.PLAYER.OUTSIDE_DAMAGE_PER_SEC * dt);
      if (eliminatedByZone) {
        this._triggerGameOver('OUTSIDE SAFE ZONE — ELIMINATED');
        return;
      }
    }

    if (hitHazard) {
      const eliminatedByHazard = this.player.takeDamage(CONFIG.PLAYER.HAZARD_DAMAGE, true);
      if (eliminatedByHazard) {
        this._triggerGameOver('HAZARD IMPACT — ELIMINATED');
        return;
      }
    }

    this._updateHUD();
  }

  /** Renders the full 2D Canvas scene using logical coordinates. */
  _render() {
    const { ctx } = this;
    const width = CONFIG.CANVAS_WIDTH;
    const height = CONFIG.CANVAS_HEIGHT;

    ctx.fillStyle = CONFIG.COLORS.BACKGROUND;
    ctx.fillRect(0, 0, width, height);

    this.arena.render(ctx, width, height, this.player);
    this.entities.render(ctx);
    this.player.render(ctx);
  }

  /**
   * Transitions to GAME_OVER and persists high score.
   * @param {string} [reason]
   */
  _triggerGameOver(reason = 'ARENA BREACH') {
    this.state = CONFIG.GAME_STATES.GAME_OVER;
    const finalScore = Math.floor(this.score);
    if (finalScore > this.bestScore) {
      this.bestScore = finalScore;
      this._saveBestScore(this.bestScore);
    }
    if (this.ui.gameOverReason) {
      this.ui.gameOverReason.textContent = reason;
    }
    this.ui.finalStats.textContent = `Score: ${finalScore} \u2022 Time: ${this.elapsedTime.toFixed(1)}s`;
    this._updateHUD();
    this._syncOverlays();
  }

  /** Wires overlay button click handlers. */
  _bindUI() {
    this.ui.startBtn.addEventListener('click', () => this.startNewGame());
    this.ui.resumeBtn.addEventListener('click', () => this.togglePause());
    this.ui.restartPauseBtn.addEventListener('click', () => this.startNewGame());
    this.ui.restartBtn.addEventListener('click', () => this.startNewGame());
  }

  /** Updates overlay visibility based on current game state. */
  _syncOverlays() {
    const { MENU, PAUSED, GAME_OVER } = CONFIG.GAME_STATES;
    this.ui.menuOverlay.classList.toggle('overlay--visible', this.state === MENU);
    this.ui.pauseOverlay.classList.toggle('overlay--visible', this.state === PAUSED);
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
