/**
 * Synthesized music and sound effects using the Web Audio API (no audio files).
 */
const NOTES = [110, 110, 130.81, 110, 146.83, 110, 130.81, 98];

export class AudioManager {
    constructor() {
        this.ctx = null;
        this.master = null;
        this.muted = false;
        this.musicTimer = 0;
        this.step = 0;
    }

    /** Creates or resumes the audio context. Browsers require a user gesture first. */
    unlock() {
        const Ctx = window.AudioContext || window.webkitAudioContext;
        if (!Ctx) return;
        if (!this.ctx) {
            this.ctx = new Ctx();
            this.master = this.ctx.createGain();
            this.master.gain.value = this.muted ? 0 : 0.6;
            this.master.connect(this.ctx.destination);
        }
        if (this.ctx.state === 'suspended') this.ctx.resume();
    }

    /** @returns {boolean} The new muted state. */
    toggleMute() {
        this.muted = !this.muted;
        if (this.master) this.master.gain.value = this.muted ? 0 : 0.6;
        return this.muted;
    }

    /** Plays one enveloped oscillator tone, optionally sliding in pitch. */
    _tone(freq, duration, { type = 'sine', volume = 0.2, to = freq, delay = 0 } = {}) {
        if (!this.ctx || this.muted) return;
        const start = this.ctx.currentTime + delay;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = type;
        osc.frequency.setValueAtTime(freq, start);
        osc.frequency.exponentialRampToValueAtTime(to, start + duration);
        gain.gain.setValueAtTime(volume, start);
        gain.gain.exponentialRampToValueAtTime(0.001, start + duration);
        osc.connect(gain).connect(this.master);
        osc.start(start);
        osc.stop(start + duration);
    }

    _melody(freqs, gap, options) {
        freqs.forEach((f, i) => this._tone(f, gap * 1.8, { ...options, delay: i * gap }));
    }

    /** Advances the looping bass line; tempo rises with the level. */
    updateMusic(dt, tier) {
        this.musicTimer -= dt;
        if (this.musicTimer > 0) return;
        this.musicTimer = Math.max(0.18, 0.34 - tier * 0.025);
        const note = NOTES[this.step % NOTES.length];
        this._tone(note, 0.22, { type: 'triangle', volume: 0.12 });
        if (this.step % 4 === 2) this._tone(note * 4, 0.08, { volume: 0.04 });
        this.step += 1;
    }

    move() { this._tone(90, 0.06, { type: 'triangle', volume: 0.07, to: 60 }); }
    dash() { this._tone(240, 0.16, { type: 'sawtooth', volume: 0.1, to: 900 }); }
    shrink() { this._tone(70, 0.35, { type: 'sawtooth', volume: 0.07, to: 45 }); }
    warning() { this._tone(880, 0.1, { type: 'square', volume: 0.08 }); }
    orb() { this._melody([660, 990], 0.06, { volume: 0.16 }); }
    powerup() { this._melody([440, 554, 659, 880], 0.06, { type: 'square', volume: 0.07 }); }
    hit() { this._tone(200, 0.25, { type: 'sawtooth', volume: 0.22, to: 50 }); }
    levelComplete() { this._melody([523, 659, 784, 1047], 0.11, { type: 'triangle' }); }
    victory() { this._melody([523, 659, 784, 1047, 784, 1047, 1319], 0.14, { type: 'triangle' }); }
    defeat() { this._melody([392, 330, 262, 196], 0.18, { type: 'sawtooth', volume: 0.12 }); }
}
