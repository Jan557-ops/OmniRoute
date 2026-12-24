import { describe, expect, it } from 'vitest';
import { renderSound, type SoundName } from '../src/audio/synth';

describe('Eingebaute Klänge', () => {
  it.each(['glocke', 'kreide', 'schwamm', 'schluessel', 'glas', 'lineal', 'stempel', 'richtig'] as SoundName[])('%s ist hörbar und übersteuert nicht', (name) => {
    const data = renderSound(name, 44100);
    let peak = 0;
    for (const v of data) { if (!Number.isFinite(v)) throw new Error('ungültiger Wert'); peak = Math.max(peak, Math.abs(v)); }
    expect(peak).toBeGreaterThan(0.3);
    expect(peak).toBeLessThanOrEqual(1);
    expect(Math.abs(data.at(-1)!)).toBeLessThan(0.01);
  });
});
