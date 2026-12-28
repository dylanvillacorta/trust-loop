import * as crypto from 'crypto';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { afterEach, describe, expect, it } from 'vitest';

const ROOT_DIR = path.resolve(__dirname, '../..');

interface BrandAssetSpec {
  readonly relativePath: string;
  readonly expectedSha256: string;
  readonly normalizeLineEndings: boolean;
}

const APPROVED_BRAND_ASSETS: readonly BrandAssetSpec[] = [
  {
    relativePath: 'docs/diseno/marca/icono.svg',
    expectedSha256: 'cf8b421e829972d50dd0b43e5161c574e5a0ae72ae35b6b62b06e43d8ab23de5',
    normalizeLineEndings: true,
  },
  {
    relativePath: 'src/renderer/assets/logo/infinity.svg',
    expectedSha256: '1a3d8c3e1cfe092a4337bad525d59aa0ca289aa8aa397b65eaea903e3a0caf11',
    normalizeLineEndings: true,
  },
  {
    relativePath: 'build/icon.png',
    expectedSha256: 'ae3d4f4ea497120594f8a7a6be7e28f5dbfe57e313bee4ae91b4718f9f0c891b',
    normalizeLineEndings: false,
  },
  {
    relativePath: 'build/icon.ico',
    expectedSha256: 'ba0f908712170cd45dba55bc4a178c15fb7d634ec0681766e10eabd33f8bda98',
    normalizeLineEndings: false,
  },
];

function computeAssetSha256(filePath: string, normalizeLineEndings: boolean): string {
  if (normalizeLineEndings) {
    const content = fs.readFileSync(filePath, 'utf8').replace(/\r\n/g, '\n').replace(/\r/g, '\n');
    return crypto.createHash('sha256').update(content, 'utf8').digest('hex');
  }
  const buffer = fs.readFileSync(filePath);
  return crypto.createHash('sha256').update(buffer).digest('hex');
}

function assertBrandAssetsIntegrity(baseDir: string, assets: readonly BrandAssetSpec[] = APPROVED_BRAND_ASSETS): void {
  const mismatches: string[] = [];

  for (const asset of assets) {
    const fullPath = path.join(baseDir, asset.relativePath);
    if (!fs.existsSync(fullPath)) {
      mismatches.push(`${asset.relativePath}: archivo faltante`);
      continue;
    }
    const actualSha256 = computeAssetSha256(fullPath, asset.normalizeLineEndings);
    if (actualSha256 !== asset.expectedSha256) {
      mismatches.push(
        `${asset.relativePath}: huella SHA-256 distinta (esperada ${asset.expectedSha256}, actual ${actualSha256})`
      );
    }
  }

  if (mismatches.length > 0) {
    throw new Error(`Integridad de marca fallida:\n${mismatches.join('\n')}`);
  }
}

function copyBrandAssetsToTemp(tempDir: string): void {
  for (const asset of APPROVED_BRAND_ASSETS) {
    const src = path.join(ROOT_DIR, asset.relativePath);
    const dst = path.join(tempDir, asset.relativePath);
    fs.mkdirSync(path.dirname(dst), { recursive: true });
    fs.copyFileSync(src, dst);
  }
}

describe('Integridad del ícono y recursos de marca (C1)', () => {
  const tempDirs: string[] = [];

  afterEach(() => {
    for (const dir of tempDirs.splice(0)) {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  function createTempCopy(): string {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'trustloop-brand-check-'));
    tempDirs.push(dir);
    copyBrandAssetsToTemp(dir);
    return dir;
  }

  it('mantiene intactas las huellas SHA-256 aprobadas de los cuatro archivos', () => {
    expect(() => assertBrandAssetsIntegrity(ROOT_DIR)).not.toThrow();
  });

  it('calcula la misma huella SHA-256 para los SVG con saltos LF o CRLF', () => {
    const tempDir = createTempCopy();
    for (const asset of APPROVED_BRAND_ASSETS.filter((item) => item.normalizeLineEndings)) {
      const target = path.join(tempDir, asset.relativePath);
      const lfContent = fs.readFileSync(target, 'utf8').replace(/\r\n/g, '\n').replace(/\r/g, '\n');
      fs.writeFileSync(target, lfContent, 'utf8');
      expect(computeAssetSha256(target, true)).toBe(asset.expectedSha256);

      const crlfContent = lfContent.replace(/\n/g, '\r\n');
      fs.writeFileSync(target, crlfContent, 'utf8');
      expect(computeAssetSha256(target, true)).toBe(asset.expectedSha256);
    }
  });

  it.each(APPROVED_BRAND_ASSETS.map((asset) => asset.relativePath))(
    'falla si cambia %s',
    (changedRelativePath) => {
      const tempDir = createTempCopy();
      const target = path.join(tempDir, changedRelativePath);
      const original = fs.readFileSync(target);
      const modified = Buffer.concat([original, Buffer.from([0x20])]);
      fs.writeFileSync(target, modified);

      expect(() => assertBrandAssetsIntegrity(tempDir)).toThrow(changedRelativePath);
    }
  );
});
