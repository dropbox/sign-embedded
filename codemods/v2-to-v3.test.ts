import { createRequire } from 'node:module';

import jscodeshift from 'jscodeshift';
import { describe, expect, it } from 'vitest';

const transform = createRequire(import.meta.url)('./v2-to-v3.cjs');

const run = (source: string, path = 'input.tsx', options: Record<string, unknown> = {}) => {
  const reports: string[] = [];
  const output: string | null = transform(
    { path, source },
    {
      jscodeshift: jscodeshift.withParser('tsx'),
      j: jscodeshift,
      stats: () => {},
      report: (message: string) => reports.push(message),
    },
    options,
  );
  return { output, reports };
};

describe('v2-to-v3 codemod', () => {
  it('migrates the import, class name, and stylesheet', () => {
    const { output, reports } = run(`// keep me
import HelloSign from 'hellosign-embedded';

const client = new HelloSign({ clientId: 'id' });
client.open(url);
`);

    expect(output).toBe(`// keep me
import { DropboxSign } from '@dropbox/sign-embedded';

import '@dropbox/sign-embedded/styles.css';

const client = new DropboxSign({ clientId: 'id' });
client.open(url);
`);
    expect(reports).toEqual([]);
  });

  it('keeps a custom local name', () => {
    const { output } = run(`import HS from 'hellosign-embedded';\nnew HS();\n`);

    expect(output).toContain(`import { DropboxSign as HS } from '@dropbox/sign-embedded';`);
    expect(output).toContain('new HS();');
  });

  it('maps statics to named exports, including destructuring and name collisions', () => {
    const { output } = run(`import HelloSign from 'hellosign-embedded';
const { locales, events: ev, version } = HelloSign;
f(HelloSign.messages, HelloSign['classNames'], HelloSign.version, ev, locales, version);
`);
    const flat = output!.replace(/\s+/g, ' ');

    expect(flat).toContain(
      `import { DropboxSign, locales as dropboxSignLocales, eventTypes, messageTypes, signClassnames, } from '@dropbox/sign-embedded';`,
    );
    expect(flat).toContain(
      'const { version } = DropboxSign, locales = dropboxSignLocales, ev = eventTypes;',
    );
    expect(flat).toContain(
      'f(messageTypes, signClassnames, DropboxSign.version, ev, locales, version);',
    );
  });

  it('migrates options on the constructor and on open() calls of tracked clients', () => {
    const { output, reports } = run(`import HelloSign from 'hellosign-embedded';
class Signer {
  client = new HelloSign({ clientId: 'id', skipDomainVerification: true });
  other: HelloSign;
  start(url, skipDomainVerification) {
    this.other = new HelloSign();
    const options = { clientId: 'id', hideHeader: true };
    this.client.open(url, { skipDomainVerification, finalButtonText: 'Send' });
    this.other.open(url, options);
    this.client.open(url, { testMode: true, skipDomainVerification: true, requestingEmail: 'a@b.c' });
    unrelated.open(url, { hideHeader: true });
  }
}
`);

    expect(output).toContain(`new DropboxSign({ clientId: 'id', testMode: true })`);
    expect(output).toContain('other: DropboxSign<string>;');
    expect(output).toContain('testMode: skipDomainVerification');
    expect(output).not.toContain('finalButtonText');
    expect(output).not.toContain('requestingEmail');
    expect(output).toContain(`const options = {\n      clientId: 'id'\n    };`);
    expect(output).toContain('testMode: true,\n      skipDomainVerification: true');
    expect(output).toContain('unrelated.open(url, { hideHeader: true });');
    expect(reports.toSorted()).toEqual([
      'line 10: both `testMode` and `skipDomainVerification`: v2 used either, v3 lets `testMode` win; keep one',
      'line 10: removed `requestingEmail`: unsupported in v3 (the requester comes from the draft created through the API)',
      'line 7: removed `hideHeader`: unsupported in v3 (the embedded app hides its own chrome; the option has no product consumer)',
      'line 8: removed `finalButtonText`: unsupported in v3 (the product chooses the final button text)',
    ]);
  });

  it('maps @types/hellosign-embedded namespace types', () => {
    const { output, reports } = run(`import type { HelloSign } from 'hellosign-embedded';
let a: HelloSign.Options, b: HelloSign.SignEventPayload, c: HelloSign.HelloSign, d: HelloSign.Events, e: HelloSign.CB;
`);

    expect(output).toContain(
      `import type { DropboxSignOptions, SignEvent, DropboxSign, eventTypes } from '@dropbox/sign-embedded';`,
    );
    expect(output).toContain(
      'let a: DropboxSignOptions, b: SignEvent, c: DropboxSign<string>, d: typeof eventTypes, e: HelloSign.CB;',
    );
    expect(output).not.toContain('styles.css');
    expect(reports).toEqual(['line 2: type `HelloSign.CB` has no v3 equivalent']);
  });

  it('reports usage it cannot migrate', () => {
    expect(run(`const HelloSign = require('hellosign-embedded');\nwindow.HelloSign;\n`)).toEqual({
      output: null,
      reports: [
        'line 1: CommonJS: v3 has no CommonJS build or default export; use `import { DropboxSign }`',
        'line 2: window.HelloSign: the v3 UMD global is window.DropboxSignEmbedded.DropboxSign',
      ],
    });
    expect(run(`import * as HS from 'hellosign-embedded';\n`)).toEqual({
      output: null,
      reports: ['line 1: unsupported import `* as HS`: file skipped'],
    });
    expect(
      run(
        `import HelloSign from 'hellosign-embedded';\nlocalStorage.debug = 'hellosign-embedded:*';\nHelloSign.iframe;\n`,
      ).reports,
    ).toEqual([
      'line 2: v2 debug namespace: v3 ignores localStorage.debug; pass `logLevel` instead',
      'line 3: unknown static `iframe`: it does not exist in v3',
    ]);
  });

  it('is idempotent', () => {
    const { output } = run(
      `import HelloSign from 'hellosign-embedded';\nnew HelloSign({ skipDomainVerification: true });\n`,
    );

    expect(run(output!)).toEqual({ output: null, reports: [] });
  });

  it('keeps directives, all import comments, and public export names', () => {
    const { output } = run(`'use client';
// header
import HelloSign from 'hellosign-embedded'; // trailing
/* second */
import type { HelloSign as NS } from 'hellosign-embedded';
export { HelloSign };
export default HelloSign;
enum Kind { HelloSign = 'hs' }
interface Deps { HelloSign: typeof HelloSign; make(): NS.Options }
`);

    expect(output).toBe(`'use client';
// header
/* second */
import { DropboxSign } from '@dropbox/sign-embedded'; // trailing
import type { DropboxSignOptions } from '@dropbox/sign-embedded';
import '@dropbox/sign-embedded/styles.css';
export { DropboxSign as HelloSign };
export default DropboxSign;
enum Kind { HelloSign = 'hs' }
interface Deps { HelloSign: typeof DropboxSign; make(): DropboxSignOptions }
`);
  });

  it('merges into an existing v3 import', () => {
    const { output } = run(`import { eventTypes } from '@dropbox/sign-embedded';
import HelloSign from 'hellosign-embedded';
new HelloSign().on(HelloSign.events.SIGN, f);
`);

    expect(output).toBe(`import { eventTypes, DropboxSign } from '@dropbox/sign-embedded';
import '@dropbox/sign-embedded/styles.css';
new DropboxSign().on(eventTypes.SIGN, f);
`);
  });

  it('does not add the stylesheet to tests or when disabled', () => {
    const source = `import HelloSign from 'hellosign-embedded';\nnew HelloSign();\n`;

    expect(run(source, 'src/signer.test.ts').output).not.toContain('styles.css');
    expect(run(source, 'src/__tests__/signer.js').output).not.toContain('styles.css');
    expect(run(source, 'src/signer.ts', { styles: 'false' }).output).not.toContain('styles.css');
  });

  it('parses .ts files as TypeScript, so angle-bracket assertions work', () => {
    const { output } = run(
      `import HelloSign from 'hellosign-embedded';\nconst options = <any>{};\nnew HelloSign(options);\n`,
      'input.ts',
    );

    expect(output).toContain('new DropboxSign(options);');
  });

  it('removes an unused namespace import without crashing', () => {
    expect(run(`import { HelloSign } from 'hellosign-embedded';\nexport const x = 1;\n`)).toEqual({
      output: 'export const x = 1;\n',
      reports: [],
    });
  });

  it('resolves option identifiers by scope and reports what it cannot resolve', () => {
    const { output, reports } = run(`import HelloSign from 'hellosign-embedded';
const options = { hideHeader: true };
const client = new HelloSign({ ...base, skipDomainVerification: true });
function openIt(options) {
  client.open(url, options);
}
new HelloSign({ clientId: 'id' }).open(url, { finalButtonText: 'Send' });
register(HelloSign);
const memo = useMemo(() => new HelloSign(), []);
`);

    expect(output).toContain('const options = { hideHeader: true };');
    expect(output).toContain('{ ...base, testMode: true }');
    expect(output).not.toContain('finalButtonText');
    expect(reports).toEqual([
      'line 3: renamed `skipDomainVerification` next to a spread: v2 enabled test mode if either name was true; v3 lets the later `testMode` win',
      'line 7: removed `finalButtonText`: unsupported in v3 (the product chooses the final button text)',
      'line 8: class used as a value: statics read through this reference (`.events`, `.locales`, ...) are not migrated',
      'line 9: client is not stored in a variable or property: migrate its `open()` options by hand',
      'line 5: `open()` options are not a local object literal: check them by hand',
    ]);
  });

  it('reports other references to the old module', () => {
    expect(
      run(`import HelloSign from 'hellosign-embedded';
jest.mock('hellosign-embedded');
import x from 'hellosign-embedded/umd/embedded.production.min.js';
`).reports,
    ).toEqual([
      'line 2: module reference (for example `jest.mock`): update it to @dropbox/sign-embedded if it names the npm module',
      'line 3: deep import: migrate it manually',
    ]);
    expect(run(`declare module 'hellosign-embedded';\n`, 'types.d.ts').reports).toEqual([
      'line 1: module declaration: delete it; v3 ships its own types',
    ]);
    expect(run(`import HelloSign = require('hellosign-embedded');\n`, 'a.ts').reports).toEqual([
      'line 1: CommonJS: v3 has no CommonJS build or default export; use `import { DropboxSign }`',
    ]);
    expect(
      run(`import A from 'hellosign-embedded';\nimport B from 'hellosign-embedded';\n`).reports,
    ).toEqual(['line 2: unsupported import `B`: file skipped']);
  });

  it('migrates default-imported HelloSign namespace types and reports Options widening', () => {
    const { output, reports } = run(
      `import HelloSign from 'hellosign-embedded';
const options: HelloSign.Options = { clientId: 'id', skipDomainVerification: true };
const onSign = (event: HelloSign.SignEventPayload) => event.signatureId;
type Events = HelloSign.Events;
let cb: HelloSign.CB;
const client = new HelloSign(options);
`,
      'signer.ts',
    );

    expect(output).toContain(`import { DropboxSign } from '@dropbox/sign-embedded';`);
    expect(output).toContain(
      `import type { DropboxSignOptions, SignEvent, eventTypes } from '@dropbox/sign-embedded';`,
    );
    expect(output).toContain(
      `const options: DropboxSignOptions = { clientId: 'id', testMode: true };`,
    );
    expect(output).toContain(`const onSign = (event: SignEvent) => event.signatureId;`);
    expect(output).toContain(`type Events = typeof eventTypes;`);
    expect(output).toContain(`let cb: HelloSign.CB;`);
    expect(output).not.toContain('DropboxSign.Options');
    expect(output).not.toContain('DropboxSign.SignEventPayload');
    expect(reports).toEqual([
      'line 5: type `HelloSign.CB` has no v3 equivalent',
      'line 6: constructor options annotated as `DropboxSignOptions` widen `clientId` to optional; use `satisfies DropboxSignOptions` or `DropboxSignOptions & { clientId: string }` if `open()` omits `clientId`',
    ]);
  });

  it('migrates default type-only namespace imports without importing DropboxSign or CSS', () => {
    const { output, reports } = run(
      `import type HelloSign from 'hellosign-embedded';
export type Opts = HelloSign.Options;
`,
      'types.ts',
    );

    expect(output).toBe(
      `import type { DropboxSignOptions } from '@dropbox/sign-embedded';
export type Opts = DropboxSignOptions;
`,
    );
    expect(reports).toEqual([]);
  });

  it('omits DropboxSign and styles.css in files that only use statics', () => {
    const { output, reports } = run(
      `import HelloSign from 'hellosign-embedded';
export const SIGN = HelloSign.events.SIGN;
export const EN = HelloSign.locales.EN_US;
`,
      'constants.ts',
    );

    expect(output).toBe(
      `import { eventTypes, locales } from '@dropbox/sign-embedded';
export const SIGN = eventTypes.SIGN;
export const EN = locales.EN_US;
`,
    );
    expect(reports).toEqual([]);
  });

  it('collapses `HelloSign.HelloSign.X` types from the @types default export', () => {
    const { output, reports } = run(
      `import HelloSign from 'hellosign-embedded';
type Locale = HelloSign.HelloSign.Locales[keyof HelloSign.HelloSign.Locales];
let o: HelloSign.HelloSign.Options;
`,
      'locale.ts',
    );

    expect(output).toContain('type Locale = typeof locales[keyof typeof locales];');
    expect(output).toContain('let o: DropboxSignOptions;');
    expect(output).not.toContain('DropboxSign.');
    expect(reports).toEqual([]);
  });

  it('reports strings that mention the package, but not class names', () => {
    const { reports } = run(`const a = 'import HelloSign from "hellosign-embedded";';
const b = \`<script src="https://cdn.example.com/hellosign-embedded.min.js">\`;
const c = '.x-hellosign-embedded__iframe';
`);

    const message =
      'string mentions hellosign-embedded (generated code, docs, or a CDN URL): update it by hand';
    expect(reports).toEqual([`line 2: ${message}`, `line 1: ${message}`]);
  });

  it('tells window.HelloSign usage that is not v2 apart from the v2 UMD global', () => {
    expect(run(`if (window.HelloSign) HelloSign.XWM.send('done');\n`).reports).toEqual([
      'line 1: window.HelloSign: members v2 never had (`init`, `XWM`, `EVENT_*`); not v2 code, leave it',
    ]);
  });

  it('skips unrelated files without parsing them', () => {
    expect(run('declare const x: number = 1 +;\n', 'unrelated.d.ts')).toEqual({
      output: null,
      reports: [],
    });
  });
});
