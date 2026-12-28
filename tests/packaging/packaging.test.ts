import * as fs from 'fs';
import * as path from 'path';
import { afterEach, describe, expect, it } from 'vitest';
import { resolveCanonicalStoragePath } from '../../electron/storage/atomicStore';

const ROOT_DIR = path.resolve(__dirname, '../..');

function readTextFile(relativePath: string): string {
  return fs.readFileSync(path.join(ROOT_DIR, relativePath), 'utf8');
}

function getYamlSection(content: string, sectionName: string): string {
  const lines = content.split(/\r?\n/);
  const startIndex = lines.findIndex((line) => line.trim() === `${sectionName}:`);
  if (startIndex === -1) {
    return '';
  }

  const collected: string[] = [];
  for (let i = startIndex + 1; i < lines.length; i++) {
    const line = lines[i];
    if (line.trim() !== '' && !line.startsWith(' ') && !line.startsWith('\t')) {
      break;
    }
    collected.push(line);
  }
  return collected.join('\n');
}

describe('Empaquetado (B8)', () => {
  const originalEnv = { ...process.env };

  afterEach(() => {
    process.env = { ...originalEnv };
  });

  it('configura electron-builder.yml para NSIS por usuario y portable sin elevación', () => {
    const yml = readTextFile('electron-builder.yml');

    expect(yml).toMatch(/^appId:\s*com\.trustloop\.app$/m);
    expect(yml).toMatch(/^productName:\s*TrustLoop$/m);

    const directories = getYamlSection(yml, 'directories');
    expect(directories).toMatch(/^\s+output:\s*release$/m);
    expect(directories).toMatch(/^\s+buildResources:\s*build$/m);

    const win = getYamlSection(yml, 'win');
    expect(win).toMatch(/^\s+requestedExecutionLevel:\s*asInvoker$/m);
    expect(win).toMatch(/^\s+icon:\s*build\/icon\.ico$/m);
    expect(win).toMatch(/^\s+-\s*nsis$/m);
    expect(win).toMatch(/^\s+-\s*portable$/m);

    const nsis = getYamlSection(yml, 'nsis');
    expect(nsis).toMatch(/^\s+oneClick:\s*true$/m);
    expect(nsis).toMatch(/^\s+perMachine:\s*false$/m);
    expect(nsis).toMatch(/^\s+allowElevation:\s*false$/m);
    expect(nsis).toMatch(/^\s+artifactName:\s*"\$\{productName\}-Setup-\$\{version\}\.\$\{ext\}"$/m);

    const portable = getYamlSection(yml, 'portable');
    expect(portable).toMatch(/^\s+artifactName:\s*"\$\{productName\}-\$\{version\}-portable\.\$\{ext\}"$/m);
    expect(portable).toMatch(/^\s+requestExecutionLevel:\s*user$/m);
  });

  it('incluye artefactos compilados y excluye tests, docs y mapas de fuente', () => {
    const yml = readTextFile('electron-builder.yml');
    const files = getYamlSection(yml, 'files');

    expect(files).toMatch(/^\s+-\s*dist\/\*\*\/\*$/m);
    expect(files).toMatch(/^\s+-\s*dist-electron\/\*\*\/\*$/m);
    expect(files).toMatch(/^\s+-\s*package\.json$/m);
    expect(files).toMatch(/^\s+-\s*"!\*\*\/\*\.map"$/m);
    expect(files).toMatch(/^\s+-\s*"!tests\/\*\*"$/m);
    expect(files).toMatch(/^\s+-\s*"!docs\/\*\*"$/m);
  });

  it('incluye build/icon.png (512x512) y build/icon.ico multi-tamaño (16, 24, 32, 48, 64, 128, 256)', () => {
    const pngPath = path.join(ROOT_DIR, 'build', 'icon.png');
    const icoPath = path.join(ROOT_DIR, 'build', 'icon.ico');

    expect(fs.existsSync(pngPath)).toBe(true);
    expect(fs.existsSync(icoPath)).toBe(true);

    const pngBuf = fs.readFileSync(pngPath);
    // Firma PNG + IHDR width/height
    expect(pngBuf.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))).toBe(true);
    const pngWidth = pngBuf.readUInt32BE(16);
    const pngHeight = pngBuf.readUInt32BE(20);
    expect(pngWidth).toBe(512);
    expect(pngHeight).toBe(512);

    const icoBuf = fs.readFileSync(icoPath);
    expect(icoBuf.readUInt16LE(0)).toBe(0);
    expect(icoBuf.readUInt16LE(2)).toBe(1);
    const count = icoBuf.readUInt16LE(4);
    expect(count).toBe(7);

    const sizes: number[] = [];
    for (let i = 0; i < count; i++) {
      const entryOffset = 6 + i * 16;
      const w = icoBuf.readUInt8(entryOffset);
      const declaredSize = w === 0 ? 256 : w;
      const dataLength = icoBuf.readUInt32LE(entryOffset + 8);
      const dataOffset = icoBuf.readUInt32LE(entryOffset + 12);
      const entryPng = icoBuf.subarray(dataOffset, dataOffset + dataLength);
      expect(entryPng.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))).toBe(true);
      expect(entryPng.readUInt32BE(16)).toBe(declaredSize);
      expect(entryPng.readUInt32BE(20)).toBe(declaredSize);
      sizes.push(declaredSize);
    }
    expect(sizes.sort((a, b) => a - b)).toEqual([16, 24, 32, 48, 64, 128, 256]);
  });

  it('ignora release/ en .gitignore y define el entrypoint correcto en package.json', () => {
    const gitignore = readTextFile('.gitignore');
    expect(gitignore).toMatch(/^release\/$/m);

    const pkg = JSON.parse(readTextFile('package.json')) as {
      main?: string;
      scripts?: Record<string, string>;
    };
    expect(pkg.main).toBe('dist-electron/electron/main.js');
    expect(pkg.scripts?.dist).toContain('electron-builder');
  });

  it('comparte %LOCALAPPDATA%/TrustLoop entre instalado y portable sin depender de variables del portable', () => {
    delete process.env.TRUSTLOOP_DATA_DIR;
    process.env.LOCALAPPDATA = 'C:\\Users\\TestUser\\AppData\\Local';
    process.env.PORTABLE_EXECUTABLE_DIR = 'D:\\USB\\PortableApps';
    process.env.PORTABLE_EXECUTABLE_FILE = 'D:\\USB\\PortableApps\\TrustLoop-0.0.0-portable.exe';

    const resolved = resolveCanonicalStoragePath();

    if (process.platform === 'win32') {
      expect(resolved).toBe(path.join('C:\\Users\\TestUser\\AppData\\Local', 'TrustLoop'));
    }
    expect(resolved).not.toContain('PortableApps');
  });

  it('permite redirigir la carpeta de datos mediante TRUSTLOOP_DATA_DIR incluso en entorno portable', () => {
    const customDir = path.join(ROOT_DIR, '.tmp-packaging-data');
    process.env.TRUSTLOOP_DATA_DIR = customDir;
    process.env.PORTABLE_EXECUTABLE_DIR = 'D:\\USB\\PortableApps';

    expect(resolveCanonicalStoragePath()).toBe(path.resolve(customDir));
  });
});
