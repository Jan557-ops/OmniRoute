// Erzeugte Probemusik
import test from "node:test";
import assert from "node:assert/strict";
import { MM } from "./load.mjs";
const C = MM.catalog;

test("Probemusik: 50 Melodien klingen, sind verschieden und gleichmäßig ausgesteuert", () => {
  const demo = C.builtin.filter((s) => s.demo),
    prints = new Set();
  assert.equal(demo.length, 50);
  for (const s of demo) {
    const r = MM.synth.render(s, 3),
      d = r.data || r;
    let peak = 0,
      sum = 0,
      quiet = 0,
      max = 0;
    for (let i = 0; i < d.length; i++) {
      const v = Math.abs(d[i]);
      assert.ok(Number.isFinite(v));
      peak = Math.max(peak, v);
      sum += v * v;
      quiet = v < 0.002 ? quiet + 1 : 0;
      max = Math.max(max, quiet);
    }
    assert.ok(peak > 0.1 && peak <= 1, `${s.title}: ${peak}`);
    assert.ok(Math.sqrt(sum / d.length) > 0.02, s.title + " zu leise");
    let h = 0;
    for (let i = 0; i < d.length; i += 97) h = (h * 31 + Math.round(d[i] * 1000)) | 0;
    prints.add(h);
  }
  assert.equal(prints.size, 50);
});
