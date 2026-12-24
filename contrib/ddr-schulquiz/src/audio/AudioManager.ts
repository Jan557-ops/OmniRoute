import type { Channel, Settings } from '../game/types';
import { Music } from './music';
import { renderSound, type SoundName } from './synth';

/**
 * Eigene Aufnahmen: Dateien in src/assets/audio/<kanal>/ ablegen (mp3, ogg, wav, m4a) und neu bauen.
 * Ein Kanal ohne Datei nutzt automatisch den eingebauten Klang.
 */
const FILES = import.meta.glob<string>('../assets/audio/*/*.{mp3,ogg,wav,m4a}', { query: '?url', import: 'default', eager: true });

function filesFor(channel: Channel): string[] {
  return Object.entries(FILES).filter(([p]) => p.includes(`/audio/${channel}/`)).map(([, url]) => url);
}

/** Dauer in Sekunden, für die die Musik zurückgenommen wird. */
const DUCK: Partial<Record<Channel, number>> = { glocke: 2.8, glas: 1.8, lineal: 0.9, stempel: 0.7, schluessel: 0.9, richtig: 0.9 };

class AudioManager {
  private ctx: AudioContext | null = null;
  private master!: GainNode;
  private gains = {} as Record<Channel, GainNode>;
  private duck!: GainNode;
  private buffers = new Map<string, AudioBuffer>();
  private music: Music | null = null;
  private musicEl: HTMLAudioElement | null = null;
  private chalk: AudioBufferSourceNode | null = null;
  private chalkUsers = 0;
  private settings: Settings | null = null;
  private musicWanted = false;
  private duckUntil = 0;
  private lastPlayed = new Map<SoundName, number>();
  private waiters = new Set<() => void>();
  /** Zähler für automatische Tests: wie oft wurde welcher Klang angefordert. */
  readonly log: { name: SoundName; at: number }[] = [];

  get ready() { return this.ctx?.state === 'running'; }
  onReady(fn: () => void) { this.waiters.add(fn); return () => { this.waiters.delete(fn); }; }

  /** Muss aus einer Benutzeraktion aufgerufen werden (Vorgabe der Browser). */
  unlock() {
    if (!this.ctx) {
      const Ctor = window.AudioContext;
      if (!Ctor) return;
      try { this.ctx = new Ctor(); } catch { return; }
      this.master = this.ctx.createGain();
      const limiter = this.ctx.createDynamicsCompressor();
      this.master.connect(limiter).connect(this.ctx.destination);
      this.duck = this.ctx.createGain();
      this.duck.connect(this.master);
      const channels: Channel[] = ['musik', 'glocke', 'kreide', 'schwamm', 'schluessel', 'glas', 'lineal', 'stempel', 'richtig'];
      for (const c of channels) {
        const g = this.ctx.createGain();
        g.connect(c === 'musik' ? this.duck : this.master);
        this.gains[c] = g;
        if (c !== 'musik') void this.loadFile(c);
      }
      this.applySettings();
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume().then(() => this.started()).catch(() => undefined);
    else this.started();
  }
  private started() {
    this.waiters.forEach((f) => f());
    this.syncMusic();
  }

  private async loadFile(c: Exclude<Channel, 'musik'>) {
    const [url] = filesFor(c);
    if (!url || !this.ctx) return;
    try {
      const data = await (await fetch(url)).arrayBuffer();
      this.buffers.set(c, await this.ctx.decodeAudioData(data));
    } catch { /* unlesbare Datei: der eingebaute Klang bleibt aktiv */ }
  }
  private buffer(name: SoundName): AudioBuffer {
    let b = this.buffers.get(name);
    if (!b) {
      const sr = this.ctx!.sampleRate;
      const data = renderSound(name, sr);
      b = this.ctx!.createBuffer(1, data.length, sr);
      b.getChannelData(0).set(data);
      this.buffers.set(name, b);
    }
    return b;
  }

  configure(s: Settings) { this.settings = s; this.applySettings(); }
  private applySettings() {
    if (!this.ctx || !this.settings) return;
    const t = this.ctx.currentTime;
    this.master.gain.setTargetAtTime(this.settings.muted ? 0 : 1, t, 0.03);
    for (const c of Object.keys(this.gains) as Channel[]) {
      const ch = this.settings.channels[c];
      this.gains[c].gain.setTargetAtTime(ch.on ? ch.volume ** 1.5 : 0, t, 0.03);
    }
    this.syncMusic();
  }

  play(name: SoundName) {
    this.log.push({ name, at: Date.now() });
    if (this.log.length > 500) this.log.shift();
    if (!this.ctx || !this.ready || this.settings?.muted || !this.settings?.channels[name].on) return;
    // Schutz gegen versehentlich doppelt ausgelöste Klänge.
    const now = this.ctx.currentTime;
    if (now - (this.lastPlayed.get(name) ?? -9) < (name === 'glocke' ? 2 : 0.08)) return;
    this.lastPlayed.set(name, now);
    const src = this.ctx.createBufferSource();
    src.buffer = this.buffer(name);
    src.connect(this.gains[name]);
    src.start();
    const hold = DUCK[name];
    if (hold) this.duckMusic(hold);
  }
  private duckMusic(seconds: number) {
    const t = this.ctx!.currentTime;
    this.duckUntil = Math.max(this.duckUntil, t + seconds);
    const g = this.duck.gain;
    g.cancelScheduledValues(t);
    g.setTargetAtTime(0.18, t, 0.04);
    g.setTargetAtTime(1, this.duckUntil, 0.5);
  }

  /** Kreidegeräusch, solange mindestens ein Text geschrieben wird. */
  chalkOn() {
    this.chalkUsers++;
    if (!this.ctx || !this.ready || this.chalk) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.buffer('kreide');
    src.loop = true;
    src.connect(this.gains.kreide);
    src.start(0, Math.random() * src.buffer.duration);
    this.chalk = src;
  }
  chalkOff() {
    this.chalkUsers = Math.max(0, this.chalkUsers - 1);
    if (this.chalkUsers) return;
    try { this.chalk?.stop(); } catch { /* bereits beendet */ }
    this.chalk = null;
  }

  setMusic(on: boolean) { this.musicWanted = on; this.syncMusic(); }
  private syncMusic() {
    if (!this.ctx || !this.ready) return;
    const on = this.musicWanted && !!this.settings && !this.settings.muted && this.settings.channels.musik.on;
    const [file] = filesFor('musik');
    if (file) {
      if (!this.musicEl) {
        this.musicEl = new Audio(file);
        this.musicEl.loop = true;
        this.ctx.createMediaElementSource(this.musicEl).connect(this.gains.musik);
      }
      if (on) void this.musicEl.play().catch(() => undefined);
      else this.musicEl.pause();
      return;
    }
    this.music ??= new Music(this.ctx, this.gains.musik);
    if (on) this.music.start(); else this.music.stop();
  }
}

export const audio = new AudioManager();
