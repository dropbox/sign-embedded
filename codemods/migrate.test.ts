// @vitest-environment node

import { spawnSync } from 'node:child_process';
import { chmodSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { afterEach, describe, expect, it } from 'vitest';

const CLI_PATH = fileURLToPath(new URL('./migrate.mjs', import.meta.url));
const JSCODESHIFT_BIN = createRequire(import.meta.url).resolve('jscodeshift/bin/jscodeshift.js');
const tempDirs: string[] = [];

const makeTempDir = () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'sign-embedded-migrate-'));
  tempDirs.push(dir);
  return dir;
};

/** Puts a fake `npx` on PATH that asserts `--yes jscodeshift@17` and delegates locally (offline). */
const makeNpxEnv = () => {
  const binDir = makeTempDir();
  const npxStub = path.join(binDir, 'npx');
  const argsLog = path.join(binDir, 'npx-args.json');

  writeFileSync(
    npxStub,
    `#!${process.execPath}
const { spawnSync } = require('node:child_process');
const { writeFileSync } = require('node:fs');

const args = process.argv.slice(2);
writeFileSync(${JSON.stringify(argsLog)}, JSON.stringify(args));

if (args[0] !== '--yes' || args[1] !== 'jscodeshift@17') {
  process.stderr.write('Unexpected npx args: ' + JSON.stringify(args) + '\\n');
  process.exit(2);
}

const result = spawnSync(process.execPath, [${JSON.stringify(JSCODESHIFT_BIN)}, ...args.slice(2)], {
  stdio: 'inherit',
});
process.exit(result.status ?? 1);
`,
  );
  chmodSync(npxStub, 0o755);

  return {
    argsLog,
    env: {
      ...process.env,
      PATH: `${binDir}${path.delimiter}${process.env.PATH ?? ''}`,
    },
  };
};

afterEach(() => {
  for (const dir of tempDirs.splice(0)) {
    rmSync(dir, { recursive: true, force: true });
  }
});

describe('sign-embedded-migrate CLI', () => {
  it('prints usage and exits 0 for --help', () => {
    const result = spawnSync(process.execPath, [CLI_PATH, '--help'], { encoding: 'utf8' });

    expect(result.status).toBe(0);
    expect(result.stdout).toContain('Usage: sign-embedded-migrate <paths...> [options]');
    expect(result.stderr).toBe('');
  });

  it('prints usage to stderr and exits 1 when called with no arguments', () => {
    const result = spawnSync(process.execPath, [CLI_PATH], { encoding: 'utf8' });

    expect(result.status).toBe(1);
    expect(result.stderr).toContain('Usage: sign-embedded-migrate <paths...> [options]');
  });

  it('invokes npx jscodeshift@17 and transforms files through a symlink', () => {
    const dir = makeTempDir();
    const file = path.join(dir, 'sign.ts');
    const symlink = path.join(dir, 'sign-embedded-migrate');
    const { env, argsLog } = makeNpxEnv();

    writeFileSync(
      file,
      `import HelloSign from 'hellosign-embedded';\nconst client = new HelloSign({ clientId: 'id' });\nclient.open(url);\n`,
    );
    symlinkSync(CLI_PATH, symlink);

    const result = spawnSync(process.execPath, [symlink, dir, '--styles=false'], {
      encoding: 'utf8',
      env,
    });

    expect(result.status).toBe(0);
    expect(JSON.parse(readFileSync(argsLog, 'utf8'))).toEqual([
      '--yes',
      'jscodeshift@17',
      '--extensions=js,jsx,mjs,cjs,ts,tsx,mts,cts',
      '-t',
      fileURLToPath(new URL('./v2-to-v3.cjs', import.meta.url)),
      dir,
      '--styles=false',
    ]);
    expect(readFileSync(file, 'utf8')).toBe(
      `import { DropboxSign } from '@dropbox/sign-embedded';\nconst client = new DropboxSign({ clientId: 'id' });\nclient.open(url);\n`,
    );
  });

  it('respects a custom --extensions flag and --dry without modifying files', () => {
    const dir = makeTempDir();
    const file = path.join(dir, 'sign.tsx');
    const original = `import HelloSign from 'hellosign-embedded';\nnew HelloSign({ clientId: 'id' });\n`;
    const { env, argsLog } = makeNpxEnv();

    writeFileSync(file, original);

    const result = spawnSync(process.execPath, [CLI_PATH, '--dry', '--extensions=tsx', dir], {
      encoding: 'utf8',
      env,
    });

    expect(result.status).toBe(0);
    expect(JSON.parse(readFileSync(argsLog, 'utf8'))).toEqual([
      '--yes',
      'jscodeshift@17',
      '-t',
      fileURLToPath(new URL('./v2-to-v3.cjs', import.meta.url)),
      '--dry',
      '--extensions=tsx',
      dir,
    ]);
    expect(readFileSync(file, 'utf8')).toBe(original);
  });
});
