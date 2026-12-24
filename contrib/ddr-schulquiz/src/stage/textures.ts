/** Erzeugt Tafel-, Holz- und Kreidestruktur einmalig beim Start; keine Bilddateien nötig. */
function canvas(w: number, h: number) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return { c, g: c.getContext('2d') };
}

function board(): string {
  const { c, g } = canvas(1600, 900);
  if (!g) return 'none';
  g.fillStyle = '#21463a';
  g.fillRect(0, 0, 1600, 900);
  const glow = g.createRadialGradient(720, 330, 80, 800, 450, 980);
  glow.addColorStop(0, 'rgba(82,128,104,.34)');
  glow.addColorStop(1, 'rgba(8,24,18,.42)');
  g.fillStyle = glow;
  g.fillRect(0, 0, 1600, 900);
  // Weiche Kreidewolken
  for (let i = 0; i < 46; i++) {
    const x = Math.random() * 1600; const y = Math.random() * 900; const r = 90 + Math.random() * 240;
    const cloud = g.createRadialGradient(x, y, 0, x, y, r);
    cloud.addColorStop(0, `rgba(214,226,214,${0.012 + Math.random() * 0.034})`);
    cloud.addColorStop(1, 'rgba(214,226,214,0)');
    g.fillStyle = cloud;
    g.fillRect(x - r, y - r, r * 2, r * 2);
  }
  // Wischspuren des Schwamms
  g.lineCap = 'round';
  for (let i = 0; i < 22; i++) {
    const x = Math.random() * 1500 - 100; const y = Math.random() * 900; const len = 260 + Math.random() * 620;
    const bend = (Math.random() - 0.5) * 170; const base = 0.006 + Math.random() * 0.01;
    for (let k = 0; k < 24; k++) {
      g.strokeStyle = `rgba(226,236,226,${base * (0.3 + Math.random())})`;
      g.lineWidth = 1 + Math.random() * 3;
      const o = (k - 12) * 3.4;
      g.beginPath();
      g.moveTo(x, y + o);
      g.quadraticCurveTo(x + len / 2, y + bend + o, x + len, y + o * 1.15);
      g.stroke();
    }
  }
  for (let i = 0; i < 5200; i++) {
    g.fillStyle = `rgba(235,240,230,${Math.random() * 0.07})`;
    g.fillRect(Math.random() * 1600, Math.random() * 900, 1 + Math.random(), 1 + Math.random());
  }
  return `url(${c.toDataURL('image/jpeg', 0.9)})`;
}

/** Körnung: Kreide haftet nur auf den Erhebungen der Tafel. */
function grain(): string {
  const { c, g } = canvas(320, 320);
  if (!g) return 'none';
  const img = g.createImageData(320, 320);
  for (let i = 0; i < img.data.length; i += 4) {
    const r = Math.random();
    img.data[i] = img.data[i + 1] = img.data[i + 2] = 0;
    img.data[i + 3] = r < 0.1 ? 90 + Math.random() * 90 : 214 + Math.random() * 41;
  }
  g.putImageData(img, 0, 0);
  g.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < 230; i++) {
    g.fillStyle = `rgba(0,0,0,${0.15 + Math.random() * 0.4})`;
    g.beginPath();
    g.ellipse(Math.random() * 320, Math.random() * 320, 0.5 + Math.random() * 2, 0.4 + Math.random(), Math.random() * 3, 0, 7);
    g.fill();
  }
  return `url(${c.toDataURL()})`;
}

function wood(w: number, h: number, base: string, dark: string): string {
  const { c, g } = canvas(w, h);
  if (!g) return 'none';
  g.fillStyle = base;
  g.fillRect(0, 0, w, h);
  g.strokeStyle = dark;
  for (let y = -10; y < h + 10; y += 1.6 + Math.random() * 3.4) {
    g.globalAlpha = 0.05 + Math.random() * 0.2;
    g.lineWidth = 0.4 + Math.random() * 1.5;
    const a = Math.random() * 5; const p = Math.random() * 6; const f = 0.004 + Math.random() * 0.005;
    g.beginPath();
    for (let x = 0; x <= w; x += 14) g.lineTo(x, y + Math.sin(x * f + p) * a);
    g.stroke();
  }
  return `url(${c.toDataURL('image/jpeg', 0.88)})`;
}

function paper(): string {
  const { c, g } = canvas(300, 300);
  if (!g) return 'none';
  for (let i = 0; i < 2600; i++) {
    g.fillStyle = `rgba(110,84,44,${Math.random() * 0.07})`;
    g.fillRect(Math.random() * 300, Math.random() * 300, 1 + Math.random() * 1.5, 1);
  }
  return `url(${c.toDataURL()})`;
}

export function installTextures() {
  const root = document.documentElement.style;
  root.setProperty('--tx-board', board());
  root.setProperty('--tx-grain', grain());
  root.setProperty('--tx-wood', wood(1024, 220, '#9b6a38', '#4a2c10'));
  root.setProperty('--tx-desk', wood(1200, 260, '#7d5129', '#38200b'));
  root.setProperty('--tx-paper', paper());
}
