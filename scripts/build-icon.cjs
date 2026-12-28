const fs = require('fs');
const path = require('path');
const { app, BrowserWindow } = require('electron');

const ROOT_DIR = path.resolve(__dirname, '..');
const BUILD_DIR = path.join(ROOT_DIR, 'build');
const ICON_SVG_PATH = path.join(ROOT_DIR, 'docs', 'diseno', 'marca', 'icono.svg');
const PNG_SIZE = 512;
const ICO_SIZES = [16, 24, 32, 48, 64, 128, 256];

function buildRenderHtml(svgContent) {
  const svgDataUrl = `data:image/svg+xml;base64,${Buffer.from(svgContent, 'utf8').toString('base64')}`;
  return `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8">
<style>
  html, body { margin: 0; padding: 0; overflow: hidden; background: transparent; }
</style>
</head>
<body>
<script>
  window.renderIconPngs = async function(sizes) {
    const img = new Image();
    await new Promise((resolve, reject) => {
      img.onload = resolve;
      img.onerror = () => reject(new Error('No se pudo cargar icono.svg en el renderer'));
      img.src = ${JSON.stringify(svgDataUrl)};
    });
    const results = {};
    for (const size of sizes) {
      const canvas = document.createElement('canvas');
      canvas.width = size;
      canvas.height = size;
      const ctx = canvas.getContext('2d');
      ctx.clearRect(0, 0, size, size);
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(img, 0, 0, size, size);
      results[size] = canvas.toDataURL('image/png').replace(/^data:image\\/png;base64,/, '');
    }
    return results;
  };
</script>
</body>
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
    const svgRaw = fs.readFileSync(ICON_SVG_PATH, 'utf8');
    const html = buildRenderHtml(svgRaw);

    const win = new BrowserWindow({
      width: PNG_SIZE,
      height: PNG_SIZE,
      useContentSize: true,
      show: false,
      transparent: true,
      frame: false,
      webPreferences: {
        offscreen: true,
      },
    });

    await win.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(html)}`);
    const allSizes = [...ICO_SIZES, PNG_SIZE];
    const base64BySize = await win.webContents.executeJavaScript(
      `window.renderIconPngs(${JSON.stringify(allSizes)})`
    );

    fs.mkdirSync(BUILD_DIR, { recursive: true });

    const png512 = Buffer.from(base64BySize[PNG_SIZE], 'base64');
    fs.writeFileSync(path.join(BUILD_DIR, 'icon.png'), png512);

    const icoEntries = ICO_SIZES.map((size) => ({
      size,
      png: Buffer.from(base64BySize[size], 'base64'),
    }));
    fs.writeFileSync(path.join(BUILD_DIR, 'icon.ico'), buildIcoBuffer(icoEntries));

    console.log(`Generados build/icon.png (${PNG_SIZE}x${PNG_SIZE}) y build/icon.ico (${ICO_SIZES.join(', ')})`);
    app.exit(0);
  } catch (err) {
    console.error(err);
    app.exit(1);
  }
});
