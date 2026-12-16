#!/usr/bin/env node

import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const DEFAULT_EXTENSIONS = 'js,jsx,mjs,cjs,ts,tsx,mts,cts';
const TRANSFORM_PATH = fileURLToPath(new URL('./v2-to-v3.cjs', import.meta.url));

const USAGE = `Usage: sign-embedded-migrate <paths...> [options]

Migrates hellosign-embedded v2 usage to @dropbox/sign-embedded v3.

Options:
  --styles=false   Skip adding the @dropbox/sign-embedded/styles.css import
  --dry, -d        Dry run (no changes made to files)
  --print, -p      Print transformed files to stdout
  --help, -h       Show this help message

Any additional flags are forwarded to jscodeshift.
`;

function findWindowsNpxCli() {
  const candidates = [
    process.env.npm_execpath && path.join(path.dirname(process.env.npm_execpath), 'npx-cli.js'),
    path.join(path.dirname(process.execPath), 'node_modules', 'npm', 'bin', 'npx-cli.js'),
  ];

  return candidates.find((candidate) => candidate && existsSync(candidate)) ?? null;
}

const argv = process.argv.slice(2);

if (argv.includes('--help') || argv.includes('-h')) {
  process.stdout.write(USAGE);
  process.exit(0);
}

if (argv.length === 0) {
  process.stderr.write(USAGE);
  process.exit(1);
}

const hasExtensions = argv.some((arg) => arg === '--extensions' || arg.startsWith('--extensions='));
const npxArgs = [
  '--yes',
  'jscodeshift@17',
  ...(hasExtensions ? [] : [`--extensions=${DEFAULT_EXTENSIONS}`]),
  '-t',
  TRANSFORM_PATH,
  ...argv,
];

const windowsNpxCli = process.platform === 'win32' ? findWindowsNpxCli() : null;
const result = windowsNpxCli
  ? spawnSync(process.execPath, [windowsNpxCli, ...npxArgs], { stdio: 'inherit' })
  : process.platform === 'win32'
    ? spawnSync('npx.cmd', npxArgs, { stdio: 'inherit', shell: true })
    : spawnSync('npx', npxArgs, { stdio: 'inherit' });

if (result.error) {
  process.stderr.write(`Failed to run npx jscodeshift@17: ${result.error.message}\n`);
  process.exit(1);
}

if (result.signal) {
  process.stderr.write(`jscodeshift terminated by signal ${result.signal}\n`);
  process.exit(1);
}

process.exit(result.status ?? 1);
