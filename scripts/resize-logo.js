// Gera build/icons/<tamanho>.png a partir de build/logo-source.png (o logo original).
//
//   npm run icon:resize        (roda no Electron: precisa do nativeImage para redimensionar)
//   npm run icon               (monta o .ico e copia os PNGs usados pelo app)
//
// A imagem original é RGB (sem transparência): o fundo é preto puro e o logo é um quadrado arredondado.
// Aqui o fundo é identificado a partir das bordas, vira transparente (com a borda suavizada), a arte é
// recortada, centralizada num quadrado e reduzida para cada tamanho.
const { app, nativeImage } = require('electron');
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const SOURCE = path.join(ROOT, 'build', 'logo-source.png');
const OUT = path.join(ROOT, 'build', 'icons');
const SIZES = [16, 24, 32, 48, 64, 128, 256];

const BG_MAX = 3; // luminância até a qual um pixel ligado à borda conta como fundo
const RING = 44; // luminância do anel do quadrado: referência para a transparência da borda suavizada
const PAD = 1; // margem transparente ao redor do recorte, em pixels da imagem original

app.whenReady().then(() => {
  const src = nativeImage.createFromPath(SOURCE);
  if (src.isEmpty()) throw new Error('Não achei ' + SOURCE);
  const { width: w, height: h } = src.getSize();
  const bgra = Buffer.from(src.toBitmap());
  const lumAt = (i) => 0.299 * bgra[i * 4 + 2] + 0.587 * bgra[i * 4 + 1] + 0.114 * bgra[i * 4];

  // 1) fundo = pixels quase pretos ligados à borda da imagem (o preto de dentro do logo fica protegido pelo anel)
  const outside = new Uint8Array(w * h);
  const queue = [];
  const push = (x, y) => {
    const i = y * w + x;
    if (!outside[i] && lumAt(i) <= BG_MAX) {
      outside[i] = 1;
      queue.push(i);
    }
  };
  for (let x = 0; x < w; x++) { push(x, 0); push(x, h - 1); }
  for (let y = 0; y < h; y++) { push(0, y); push(w - 1, y); }
  for (let q = 0; q < queue.length; q++) {
    const i = queue[q];
    const x = i % w;
    const y = (i / w) | 0;
    if (x > 0) push(x - 1, y);
    if (x < w - 1) push(x + 1, y);
    if (y > 0) push(x, y - 1);
    if (y < h - 1) push(x, y + 1);
  }

  // 2) distância (até 2 px) ao fundo: a faixa de borda recebe transparência proporcional ao brilho
  const near = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (outside[y * w + x]) continue;
      let hit = false;
      for (let dy = -2; dy <= 2 && !hit; dy++) {
        for (let dx = -2; dx <= 2; dx++) {
          const nx = x + dx;
          const ny = y + dy;
          if (nx >= 0 && ny >= 0 && nx < w && ny < h && outside[ny * w + nx]) { hit = true; break; }
        }
      }
      near[y * w + x] = hit ? 1 : 0;
    }
  }

  // RGBA reto (não pré-multiplicado)
  const rgba = Buffer.alloc(w * h * 4);
  let x0 = w, y0 = h, x1 = -1, y1 = -1;
  for (let i = 0; i < w * h; i++) {
    let r = bgra[i * 4 + 2], g = bgra[i * 4 + 1], b = bgra[i * 4], a = 255;
    if (outside[i]) a = 0;
    else if (near[i]) {
      const f = Math.min(1, lumAt(i) / RING);
      if (f < 1) {
        a = Math.round(f * 255);
        if (f > 0) { r = Math.min(255, Math.round(r / f)); g = Math.min(255, Math.round(g / f)); b = Math.min(255, Math.round(b / f)); }
      }
    }
    rgba[i * 4] = r; rgba[i * 4 + 1] = g; rgba[i * 4 + 2] = b; rgba[i * 4 + 3] = a;
    if (a > 8) {
      const x = i % w, y = (i / w) | 0;
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
    }
  }

  // 3) recorta a arte e centraliza num quadrado transparente
  const bw = x1 - x0 + 1, bh = y1 - y0 + 1;
  const side = Math.max(bw, bh) + PAD * 2;
  const offX = Math.floor((side - bw) / 2), offY = Math.floor((side - bh) / 2);
  const sq = Buffer.alloc(side * side * 4); // BGRA pré-multiplicado (formato do nativeImage)
  for (let y = 0; y < bh; y++) {
    for (let x = 0; x < bw; x++) {
      const s = ((y0 + y) * w + (x0 + x)) * 4;
      const d = ((offY + y) * side + (offX + x)) * 4;
      const a = rgba[s + 3];
      sq[d] = Math.round((rgba[s + 2] * a) / 255);
      sq[d + 1] = Math.round((rgba[s + 1] * a) / 255);
      sq[d + 2] = Math.round((rgba[s] * a) / 255);
      sq[d + 3] = a;
    }
  }
  console.log(`Logo ${w}x${h}: arte em (${x0},${y0})-(${x1},${y1}), quadrado final ${side}x${side}`);

  // 4) todos os tamanhos
  fs.mkdirSync(OUT, { recursive: true });
  const base = nativeImage.createFromBitmap(sq, { width: side, height: side });
  for (const size of SIZES) {
    const png = base.resize({ width: size, height: size, quality: 'best' }).toPNG();
    fs.writeFileSync(path.join(OUT, `${size}.png`), png);
    console.log('  ', `${size}.png`, png.length, 'bytes');
  }
  app.quit();
});
