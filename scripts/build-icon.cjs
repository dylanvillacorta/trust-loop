const fs = require('fs');
const path = require('path');
const { app, BrowserWindow } = require('electron');

const ROOT_DIR = path.resolve(__dirname, '..');
const BUILD_DIR = path.join(ROOT_DIR, 'build');
const INFINITY_SVG_PATH = path.join(ROOT_DIR, 'src', 'renderer', 'assets', 'logo', 'infinity.svg');
const ICO_SIZES = [16, 32, 48, 64, 128, 256];

function extractInfinityInnerSvg(svgContent) {
  const match = svgContent.match(/<svg[^>]*>([\s\S]*?)<\/svg>/i);
  if (!match) {
    throw new Error('No se pudo extraer el contenido de infinity.svg');
  }
  return match[1];
}

function buildIconHtml(infinityInnerSvg) {
  // Vista 512x512: cuadrado redondeado #F4F7FF + simbolo infinito #21CFB3 centrado (182.74 x 82.52)
  // Escala ~1.95 -> ancho ~356px, alto ~161px, centrado en (256, 256)
  const scale = 1.95;
  const tx = (512 - 182.74 * scale) / 2;
  const ty = (512 - 82.52 * scale) / 2;

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512">
  <rect x="0" y="0" width="512" height="512" rx="112" ry="112" fill="#F4F7FF"/>
  <g transform="translate(${tx.toFixed(2)}, ${ty.toFixed(2)}) scale(${scale})">
    ${infinityInnerSvg}
  </g>
</svg>`;

  return `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8">
<style>
  html, body { margin: 0; padding: 0; width: 512px; height: 512px; overflow: hidden; background: transparent; }
  svg { display: block; width: 512px; height: 512px; }
</style>
</head>
<body>${svg}</body>
</html>`;
}

function buildIcoBuffer(entries) {
  const headerSize = 6;
  const dirEntrySize = 16;
  const count = entries.length;
  let offset = headerSize + dirEntrySize * count;

  const header = Buffer.alloc(headerSize);
  header.writeUInt16LE(0, 0);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(count, 4);

  const dirBuffers = [];
  const dataBuffers = [];

  for (const { size, png } of entries) {
    const dir = Buffer.alloc(dirEntrySize);
    dir.writeUInt8(size >= 256 ? 0 : size, 0);
    dir.writeUInt8(size >= 256 ? 0 : size, 1);
    dir.writeUInt8(0, 2);
    dir.writeUInt8(0, 3);
    dir.writeUInt16LE(1, 4);
    dir.writeUInt16LE(32, 6);
    dir.writeUInt32LE(png.length, 8);
    dir.writeUInt32LE(offset, 12);

    dirBuffers.push(dir);
    dataBuffers.push(png);
    offset += png.length;
  }

  return Buffer.concat([header, ...dirBuffers, ...dataBuffers]);
}

app.disableHardwareAcceleration();

app.whenReady().then(async () => {
  try {
    const infinityRaw = fs.readFileSync(INFINITY_SVG_PATH, 'utf8');
    const infinityInner = extractInfinityInnerSvg(infinityRaw);
    const html = buildIconHtml(infinityInner);

    const win = new BrowserWindow({
      width: 512,
      height: 512,
      useContentSize: true,
      show: false,
      transparent: true,
      frame: false,
      webPreferences: {
        offscreen: true,
      },
    });

    await win.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(html)}`);
    await new Promise((resolve) => setTimeout(resolve, 150));

    const baseImage = await win.webContents.capturePage();
    fs.mkdirSync(BUILD_DIR, { recursive: true });

    const png512 = baseImage.resize({ width: 512, height: 512, quality: 'best' }).toPNG();
    fs.writeFileSync(path.join(BUILD_DIR, 'icon.png'), png512);

    const icoEntries = ICO_SIZES.map((size) => ({
      size,
      png: baseImage.resize({ width: size, height: size, quality: 'best' }).toPNG(),
    }));
    fs.writeFileSync(path.join(BUILD_DIR, 'icon.ico'), buildIcoBuffer(icoEntries));

    console.log('Generados build/icon.png (512x512) y build/icon.ico (16, 32, 48, 64, 128, 256)');
    app.exit(0);
  } catch (err) {
    console.error(err);
    app.exit(1);
  }
});
