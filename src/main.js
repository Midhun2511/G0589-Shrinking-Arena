import { Game } from './game.js';

window.addEventListener('DOMContentLoaded', () => {
  const canvas = document.getElementById('gameCanvas');
  const ui = {
    hudScore: document.getElementById('hudScore'),
    hudTime: document.getElementById('hudTime'),
    hudArena: document.getElementById('hudArena'),
    hudHealth: document.getElementById('hudHealth'),
    hudTier: document.getElementById('hudTier'),
    hudCountdown: document.getElementById('hudCountdown'),
    hudZone: document.getElementById('hudZone'),
    hudBest: document.getElementById('hudBest'),
    hudFps: document.getElementById('hudFps'),
    menuOverlay: document.getElementById('menuOverlay'),
    instructionsOverlay: document.getElementById('instructionsOverlay'),
    pauseOverlay: document.getElementById('pauseOverlay'),
    levelCompleteOverlay: document.getElementById('levelCompleteOverlay'),
    levelCompleteTitle: document.getElementById('levelCompleteTitle'),
    levelCompleteStats: document.getElementById('levelCompleteStats'),
    victoryOverlay: document.getElementById('victoryOverlay'),
    victoryStats: document.getElementById('victoryStats'),
    gameOverOverlay: document.getElementById('gameOverOverlay'),
    gameOverReason: document.getElementById('gameOverReason'),
    finalStats: document.getElementById('finalStats'),
    startBtn: document.getElementById('startBtn'),
    instructionsBtn: document.getElementById('instructionsBtn'),
    backToMenuBtn: document.getElementById('backToMenuBtn'),
    levelButtons: document.querySelectorAll('.level-btn'),
    resumeBtn: document.getElementById('resumeBtn'),
    restartPauseBtn: document.getElementById('restartPauseBtn'),
    nextLevelBtn: document.getElementById('nextLevelBtn'),
    restartLevelBtn: document.getElementById('restartLevelBtn'),
    victoryRestartBtn: document.getElementById('victoryRestartBtn'),
    endlessBtn: document.getElementById('endlessBtn'),
    restartBtn: document.getElementById('restartBtn'),
    muteBtn: document.getElementById('muteBtn'),
    menuPauseBtn: document.getElementById('menuPauseBtn'),
    menuOverBtn: document.getElementById('menuOverBtn'),
  };

  const game = new Game(canvas, ui);
  game.startLoop();
});