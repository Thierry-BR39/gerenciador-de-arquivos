// Monta os arquivos de ícone do aplicativo a partir de build/icons/<tamanho>.png
// (gerados por `npm run icon:resize` a partir do logo original, build/logo-source.png).
//
//   build/icon.ico             ícone do .exe e dos atalhos (vários tamanhos num só arquivo)
//   build/icon.png             256 px, para o README
//   src/assets/icon.png        256 px, ícone da janela (vai dentro do pacote)
//   src/assets/drag-icon.png   48 px, mostrado junto ao ponteiro ao arrastar arquivos para fora do aplicativo
//
// Roda em Node puro (sem dependências): só empacota PNGs que já estão prontos.
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const ICONS = path.join(ROOT, 'build', 'icons');
const SIZES = [16, 24, 32, 48, 64, 128, 256];

const files = SIZES.map((s) => path.join(ICONS, `${s}.png`));
const missing = files.filter((f) => !fs.existsSync(f));
if (missing.length) {
  console.error('Faltam PNGs em build/icons. Rode antes: npm run icon:resize');
  process.exit(1);
}
const images = files.map((f) => fs.readFileSync(f));

// ICO com PNGs embutidos (aceito pelo Windows Vista em diante; 256 px é gravado como 0 no cabeçalho)
function ico() {
  const head = Buffer.alloc(6);
  head.writeUInt16LE(1, 2); // tipo: ícone
  head.writeUInt16LE(SIZES.length, 4);
  const dir = Buffer.alloc(16 * SIZES.length);
  let offset = 6 + dir.length;
  SIZES.forEach((s, i) => {
    const e = i * 16;
    dir[e] = s >= 256 ? 0 : s;
    dir[e + 1] = s >= 256 ? 0 : s;
    dir.writeUInt16LE(1, e + 4); // planos
    dir.writeUInt16LE(32, e + 6); // bits por pixel
    dir.writeUInt32LE(images[i].length, e + 8);
    dir.writeUInt32LE(offset, e + 12);
    offset += images[i].length;
  });
  return Buffer.concat([head, dir, ...images]);
}

const bySize = (s) => images[SIZES.indexOf(s)];
const assets = path.join(ROOT, 'src', 'assets');
fs.mkdirSync(assets, { recursive: true });
fs.writeFileSync(path.join(ROOT, 'build', 'icon.ico'), ico());
fs.writeFileSync(path.join(ROOT, 'build', 'icon.png'), bySize(256));
fs.writeFileSync(path.join(assets, 'icon.png'), bySize(256));
fs.writeFileSync(path.join(assets, 'drag-icon.png'), bySize(48));
console.log('Ícones gerados a partir de build/icons:', SIZES.join(', '), 'px');
