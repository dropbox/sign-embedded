/**
 * jscodeshift transform: `hellosign-embedded` v2 -> `@dropbox/sign-embedded` v3.
 *
 *   npx sign-embedded-migrate src
 *
 * `.ts`, `.mts`, and `.cts` files are parsed as TypeScript; every other file as TSX. Pass
 * `--styles=false` to skip adding the stylesheet import. Everything the transform cannot change
 * safely is printed as a `REP` line for manual review.
 */
'use strict';

const OLD_SOURCE = 'hellosign-embedded';
const NEW_SOURCE = '@dropbox/sign-embedded';
const STYLES_SOURCE = `${NEW_SOURCE}/styles.css`;

/** v2 class statics -> v3 named exports. `version` stays a static. */
const STATICS = {
  classNames: 'signClassnames',
  events: 'eventTypes',
  locales: 'locales',
  messages: 'messageTypes',
};

/** `@types/hellosign-embedded` namespace members -> v3 type exports. */
const TYPES = {
  CreateTemplateEventPyload: 'CreateTemplateEvent',
  DeclineEventPyload: 'DeclineEvent',
  ErrorEventPyload: 'ErrorEvent',
  MessageEventPayload: 'MessageEvent',
  OpenEventPayload: 'OpenEvent',
  Options: 'DropboxSignOptions',
  ReadyEventPayload: 'ReadyEvent',
  ReassignEventPayload: 'ReassignEvent',
  SendEventPayload: 'SendEvent',
  SignEventPayload: 'SignEvent',
  SignerRole: 'SignerRole',
  Singature: 'Signature',
};

/** `@types/hellosign-embedded` namespace members that describe v2 statics. */
const STATIC_TYPES = {
  ClassNames: 'classNames',
  Events: 'events',
  Locales: 'locales',
  Messages: 'messages',
};

const REMOVED_OPTIONS = {
  finalButtonText: 'the product chooses the final button text',
  hideHeader: 'the embedded app hides its own chrome; the option has no product consumer',
  requestingEmail: 'the requester comes from the draft created through the API',
};

const TEST_FILE = /(^|[/\\])__tests__[/\\]|\.(test|spec)\.[cm]?[jt]sx?$/;

const keyName = (prop) => {
  if (prop.computed || !prop.key) return undefined;
  if (prop.key.type === 'Identifier') return prop.key.name;
  if (typeof prop.key.value === 'string') return prop.key.value;
  return undefined;
};

const memberName = (member) => {
  if (!member.computed && member.property.type === 'Identifier') return member.property.name;
  if (member.computed && typeof member.property.value === 'string') return member.property.value;
  return undefined;
};

const isMember = (node) =>
  node.type === 'MemberExpression' || node.type === 'OptionalMemberExpression';

const capitalize = (name) => name[0].toUpperCase() + name.slice(1);

/** A mention in prose or generated code, not a class name such as `x-hellosign-embedded`. */
const MENTION = /(^|[^\w-])hellosign-embedded(?![\w-])/;

/** Globals v2 never had (v1 API and the embedded app's own frame code). */
const NON_V2_GLOBAL = /\bHelloSign\.(?:XWM|EVENT_\w+|init)\b/;

module.exports = function transform(file, api, options = {}) {
  // Skip unrelated files before parsing, so unparseable ones (for example some `.d.ts`) are not errors.
  if (!file.source.includes(OLD_SOURCE) && !file.source.includes('HelloSign')) return null;

  const j = api.jscodeshift.withParser(/\.[cm]?ts$/.test(file.path) ? 'ts' : 'tsx');
  const root = j(file.source);
  const report = (node, message) => api.report(`line ${node.loc?.start.line ?? '?'}: ${message}`);
  const isOldModule = (value) =>
    typeof value === 'string' && (value === OLD_SOURCE || value.startsWith(`${OLD_SOURCE}/`));

  // Usage the codemod never rewrites. These need a human decision.
  const reportMention = (node) =>
    report(
      node,
      'string mentions hellosign-embedded (generated code, docs, or a CDN URL): update it by hand',
    );
  root.find(j.TemplateLiteral).forEach(({ node }) => {
    if (node.quasis.some((quasi) => MENTION.test(quasi.value.raw))) reportMention(node);
  });
  root.find(j.Literal).forEach(({ node, parent }) => {
    if (typeof node.value === 'string' && node.value.includes(`${OLD_SOURCE}:`)) {
      report(node, 'v2 debug namespace: v3 ignores localStorage.debug; pass `logLevel` instead');
    } else if (
      typeof node.value === 'string' &&
      !isOldModule(node.value) &&
      MENTION.test(node.value)
    ) {
      reportMention(node);
    }
    if (!isOldModule(node.value)) return;

    const holder = parent.node;
    if (holder.type === 'ImportDeclaration') {
      if (node.value !== OLD_SOURCE) report(node, 'deep import: migrate it manually');
    } else if (
      holder.type === 'TSExternalModuleReference' ||
      (holder.type === 'CallExpression' && holder.callee.name === 'require')
    ) {
      report(
        node,
        'CommonJS: v3 has no CommonJS build or default export; use `import { DropboxSign }`',
      );
    } else if (holder.type === 'ImportExpression' || holder.callee?.type === 'Import') {
      report(node, 'dynamic import: use `(await import(...)).DropboxSign` manually');
    } else if (holder.type.startsWith('Export')) {
      report(node, 're-export: migrate it manually to v3 named exports');
    } else if (holder.type === 'TSModuleDeclaration') {
      report(node, 'module declaration: delete it; v3 ships its own types');
    } else {
      report(
        node,
        'module reference (for example `jest.mock`): update it to @dropbox/sign-embedded if it names the npm module',
      );
    }
  });
  const windowMessage = NON_V2_GLOBAL.test(file.source)
    ? 'window.HelloSign: members v2 never had (`init`, `XWM`, `EVENT_*`); not v2 code, leave it'
    : 'window.HelloSign: the v3 UMD global is window.DropboxSignEmbedded.DropboxSign';
  root
    .find(j.MemberExpression, { property: { name: 'HelloSign' } })
    .filter(({ node }) => node.object.type === 'Identifier' && node.object.name === 'window')
    .forEach(({ node }) => report(node, windowMessage));

  const imports = root
    .find(j.ImportDeclaration)
    .filter(({ node }) => node.source.value === OLD_SOURCE);
  if (!imports.length) return null;

  let classLocal;
  let namespaceLocal;
  let hasValueImport = false;
  let unsupported = false;

  imports.forEach(({ node }) => {
    const typeOnly = node.importKind === 'type';
    for (const specifier of node.specifiers ?? []) {
      if (specifier.type === 'ImportDefaultSpecifier' && !classLocal) {
        classLocal = specifier.local.name;
        hasValueImport ||= !typeOnly;
      } else if (specifier.type === 'ImportSpecifier' && specifier.imported.name === 'HelloSign') {
        namespaceLocal = specifier.local.name;
      } else {
        report(node, `unsupported import \`${j(specifier).toSource()}\`: file skipped`);
        unsupported = true;
      }
    }
    if (!node.specifiers?.length) {
      report(node, 'side-effect import: file skipped; import `DropboxSign` manually');
      unsupported = true;
    }
  });
  if (unsupported) return null;

  const program = root.find(j.Program).get();
  const usedNames = new Set(
    root
      .find(j.Identifier)
      .filter(({ node, parent }) => !(parent.node.property === node && !parent.node.computed))
      .nodes()
      .map((node) => node.name),
  );

  // Reuse an existing v3 value import, for example in a partially migrated file.
  const existingImport = root
    .find(j.ImportDeclaration, { source: { value: NEW_SOURCE } })
    .filter(({ node }) => node.importKind !== 'type')
    .nodes()[0];
  const existing = new Map(
    (existingImport?.specifiers ?? [])
      .filter((specifier) => specifier.type === 'ImportSpecifier')
      .map((specifier) => [specifier.imported.name, specifier.local.name]),
  );
  const valueImports = new Map();
  const typeImports = new Map();
  const localFor = (map, imported) => {
    const known = existing.get(imported) ?? valueImports.get(imported) ?? typeImports.get(imported);
    if (known) {
      if (!existing.has(imported)) map.set(imported, known);
      return known;
    }
    const local = usedNames.has(imported) ? `dropboxSign${capitalize(imported)}` : imported;
    usedNames.add(local);
    map.set(imported, local);
    return local;
  };

  const isReference = (path) => {
    const { node } = path;
    const parent = path.parent.node;
    if (parent.property === node && !parent.computed) return false;
    if (parent.key === node && !parent.computed) return false;
    if (parent.type === 'TSQualifiedName' && parent.right === node) return false;
    if (parent.type === 'TSEnumMember' && parent.id === node) return false;
    if (parent.type === 'ExportSpecifier' && parent.exported === node && parent.local !== node) {
      return false;
    }
    if (parent.type.startsWith('Import')) return false;
    const scope = path.scope?.lookup(node.name);
    return !scope || scope === program.scope || scope.isGlobal;
  };

  const migrateNamespaceMember = (path, qualifierName) => {
    const name = path.node.right.name;
    const parent = path.parent.node;
    if (name === 'HelloSign' && parent.type === 'TSQualifiedName' && parent.left === path.node) {
      // `HelloSign.HelloSign.X` (the @types default export's namespace) is `HelloSign.X`.
      parent.left = path.node.left;
      migrateNamespaceMember(path.parent, qualifierName);
      return;
    }
    if (TYPES[name]) {
      path.replace(j.identifier(localFor(typeImports, TYPES[name])));
    } else if (name === 'HelloSign') {
      path.replace(j.identifier(localFor(typeImports, 'DropboxSign')));
      if (parent.type === 'TSTypeReference') {
        parent.typeParameters ??= j.tsTypeParameterInstantiation([j.tsStringKeyword()]);
      }
    } else if (STATIC_TYPES[name] && parent.type === 'TSTypeReference') {
      const local = localFor(typeImports, STATICS[STATIC_TYPES[name]]);
      path.parent.replace(j.tsTypeQuery(j.identifier(local)));
    } else {
      report(path.node, `type \`${qualifierName}.${name}\` has no v3 equivalent`);
    }
  };

  function migrateOptions(argPath, owner) {
    const arg = argPath?.value;
    if (!arg) return;

    let object = arg;
    if (arg.type === 'Identifier') {
      const bindings = argPath.scope?.lookup(arg.name)?.getBindings()[arg.name] ?? [];
      const declarator = bindings.length === 1 ? bindings[0].parent.node : undefined;
      if (
        owner === 'constructor' &&
        declarator?.type === 'VariableDeclarator' &&
        declarator.id === bindings[0].node
      ) {
        const typeAnnotation = declarator.id.typeAnnotation?.typeAnnotation;
        const isOptionsType =
          typeAnnotation?.type === 'TSTypeReference' &&
          ((typeAnnotation.typeName.type === 'Identifier' &&
            typeAnnotation.typeName.name === 'DropboxSignOptions') ||
            (typeAnnotation.typeName.type === 'TSQualifiedName' &&
              typeAnnotation.typeName.right.name === 'Options' &&
              (typeAnnotation.typeName.left.name === classLocal ||
                typeAnnotation.typeName.left.name === namespaceLocal)));
        if (isOptionsType) {
          report(
            arg,
            'constructor options annotated as `DropboxSignOptions` widen `clientId` to optional; use `satisfies DropboxSignOptions` or `DropboxSignOptions & { clientId: string }` if `open()` omits `clientId`',
          );
        }
      }
      object =
        declarator?.type === 'VariableDeclarator' && declarator.id === bindings[0].node
          ? declarator.init
          : undefined;
    }
    if (object?.type !== 'ObjectExpression') {
      report(arg, `${owner} options are not a local object literal: check them by hand`);
      return;
    }

    const hasTestMode = object.properties.some((prop) => keyName(prop) === 'testMode');
    const hasSpread = object.properties.some((prop) => prop.type.includes('Spread'));
    object.properties = object.properties.filter((prop) => {
      const name = keyName(prop);
      if (REMOVED_OPTIONS[name]) {
        report(prop, `removed \`${name}\`: unsupported in v3 (${REMOVED_OPTIONS[name]})`);
        return false;
      }
      if (name !== 'skipDomainVerification') return true;
      if (hasTestMode) {
        report(
          prop,
          'both `testMode` and `skipDomainVerification`: v2 used either, v3 lets `testMode` win; keep one',
        );
        return true;
      }
      prop.key = j.identifier('testMode');
      prop.shorthand = false;
      if (hasSpread) {
        report(
          prop,
          'renamed `skipDomainVerification` next to a spread: v2 enabled test mode if either name was true; v3 lets the later `testMode` win',
        );
      }
      return true;
    });
  }

  let usesClassValue = false;

  if (classLocal) {
    const newClassLocal =
      existing.get('DropboxSign') ??
      (classLocal === 'HelloSign' && !usedNames.has('DropboxSign') ? 'DropboxSign' : classLocal);
    let usesClassType = false;
    const markClassUsage = (asValue) => {
      if (asValue) {
        usesClassValue = true;
      } else {
        usesClassType = true;
      }
      usedNames.add(newClassLocal);
    };

    const clientKeys = new Set();

    root
      .find(j.Identifier, { name: classLocal })
      .filter(isReference)
      .forEach((path) => {
        const parent = path.parent.node;

        // `HelloSign.events` -> `eventTypes`
        if (isMember(parent) && parent.object === path.node) {
          const name = memberName(parent);
          if (name && STATICS[name]) {
            path.parent.replace(j.identifier(localFor(valueImports, STATICS[name])));
            return;
          }
          if (name === undefined) {
            report(parent, 'computed static access: map it to a v3 named export manually');
          } else if (name !== 'version' && name !== 'prototype') {
            report(parent, `unknown static \`${name}\`: it does not exist in v3`);
          }
        } else if (parent.type === 'TSQualifiedName' && parent.left === path.node) {
          const name = parent.right.name;
          if (path.parent.parent.node.type === 'TSTypeQuery') {
            // `typeof HelloSign.events` -> `typeof eventTypes`
            if (STATICS[name]) {
              path.parent.replace(j.identifier(localFor(valueImports, STATICS[name])));
              return;
            }
            if (name !== 'version' && name !== 'prototype') {
              report(parent, `unknown static \`${name}\`: it does not exist in v3`);
            }
          } else {
            migrateNamespaceMember(path.parent, classLocal);
            return;
          }
        } else if (
          parent.type === 'VariableDeclarator' &&
          parent.init === path.node &&
          parent.id.type === 'ObjectPattern'
        ) {
          // `const { events, locales: l } = HelloSign`
          const simple = parent.id.properties.every((prop) => {
            const name = keyName(prop);
            return (
              name && (STATICS[name] || name === 'version') && prop.value?.type === 'Identifier'
            );
          });
          if (simple) {
            const declaration = path.parent.parent.node;
            const index = declaration.declarations.indexOf(parent);
            const remaining = parent.id.properties.filter((prop) => keyName(prop) === 'version');
            const replacements = parent.id.properties
              .filter((prop) => keyName(prop) !== 'version')
              .map((prop) =>
                j.variableDeclarator(
                  j.identifier(prop.value.name),
                  j.identifier(localFor(valueImports, STATICS[keyName(prop)])),
                ),
              );
            if (remaining.length) {
              markClassUsage(true);
              parent.id.properties = remaining;
              parent.init = j.identifier(newClassLocal);
            }
            declaration.declarations.splice(
              index,
              1,
              ...(remaining.length ? [parent] : []),
              ...replacements,
            );
            return;
          }
          report(
            parent,
            'complex static destructuring: v3 has no static events/locales/messages/classNames; import them by name',
          );
        } else if (parent.type === 'NewExpression' && parent.callee === path.node) {
          // `new HelloSign(...)`: remember the binding so its `open()` calls are migrated too.
          migrateOptions(path.parent.get('arguments', 0), 'constructor');
          const holderPath = path.parent.parent;
          const holder = holderPath.node;
          if (holder.type === 'VariableDeclarator' && holder.id.type === 'Identifier') {
            clientKeys.add(holder.id.name);
          } else if (holder.type === 'AssignmentExpression') {
            clientKeys.add(j(holder.left).toSource());
          } else if (holder.type.endsWith('Property') && holder.key?.type === 'Identifier') {
            clientKeys.add(`this.${holder.key.name}`);
          } else if (isMember(holder) && memberName(holder) === 'open') {
            migrateOptions(holderPath.parent.get('arguments', 1), '`open()`');
          } else {
            report(
              parent,
              'client is not stored in a variable or property: migrate its `open()` options by hand',
            );
          }
        } else if (parent.type === 'TSTypeReference' && parent.typeName === path.node) {
          // Preserve v2 typing: an annotated client accepted `open(url)` without a client ID.
          parent.typeParameters ??= j.tsTypeParameterInstantiation([j.tsStringKeyword()]);
        } else if (
          parent.type !== 'TSTypeQuery' &&
          parent.type !== 'ExportSpecifier' &&
          !(parent.type === 'BinaryExpression' && parent.operator === 'instanceof')
        ) {
          report(
            path.node.loc ? path.node : parent,
            'class used as a value: statics read through this reference (`.events`, `.locales`, ...) are not migrated',
          );
        }

        const isTypeOnlyRef =
          parent.type === 'TSTypeReference' ||
          parent.type === 'TSTypeQuery' ||
          (parent.type === 'TSQualifiedName' && path.parent.parent.node.type === 'TSTypeQuery');
        markClassUsage(!isTypeOnlyRef);

        // `export { HelloSign }` keeps its public name: `export { DropboxSign as HelloSign }`.
        if (parent.type === 'ExportSpecifier') {
          const exported = parent.exported?.name ?? classLocal;
          path.parent.replace(
            j.exportSpecifier.from({
              local: j.identifier(newClassLocal),
              exported: j.identifier(exported),
            }),
          );
          return;
        }
        if (parent.shorthand && parent.value === path.node) {
          parent.shorthand = false;
          parent.key = j.identifier(classLocal);
        }
        path.node.name = newClassLocal;
      });

    if (usesClassValue && !existing.has('DropboxSign')) {
      const next = new Map([['DropboxSign', newClassLocal], ...valueImports]);
      valueImports.clear();
      for (const [k, v] of next) valueImports.set(k, v);
    } else if (usesClassType && !usesClassValue && !existing.has('DropboxSign')) {
      const next = new Map([['DropboxSign', newClassLocal], ...typeImports]);
      typeImports.clear();
      for (const [k, v] of next) typeImports.set(k, v);
    }

    // shortcut: clients are matched by source text (`client`, `this.client`), not by scope;
    // only the option keys listed above are ever changed, so a false match is harmless.
    root
      .find(j.CallExpression, { callee: { property: { name: 'open' } } })
      .filter(({ node }) => clientKeys.has(j(node.callee.object).toSource()))
      .forEach((path) => migrateOptions(path.get('arguments', 1), '`open()`'));
  }

  if (namespaceLocal) {
    root
      .find(j.TSQualifiedName, { left: { name: namespaceLocal } })
      .forEach((path) => migrateNamespaceMember(path, namespaceLocal));
  }

  const specifiers = (map) =>
    [...map].map(([imported, local]) =>
      j.importSpecifier(j.identifier(imported), imported === local ? null : j.identifier(local)),
    );
  const declarations = [];
  if (valueImports.size && existingImport) {
    existingImport.specifiers.push(...specifiers(valueImports));
  } else if (valueImports.size) {
    const declaration = j.importDeclaration(specifiers(valueImports), j.literal(NEW_SOURCE));
    declaration.importKind = hasValueImport ? 'value' : 'type';
    declarations.push(declaration);
  }
  const types = [...typeImports].filter(([imported]) => !valueImports.has(imported));
  if (types.length) {
    const declaration = j.importDeclaration(specifiers(new Map(types)), j.literal(NEW_SOURCE));
    declaration.importKind = 'type';
    declarations.push(declaration);
  }
  // v3 does not inject CSS. Tests, statics-only files, and opt-outs load it elsewhere, if at all.
  const hasStyles = root.find(j.ImportDeclaration, { source: { value: STYLES_SOURCE } }).length;
  const wantsStyles = String(options.styles) !== 'false' && !TEST_FILE.test(file.path);
  if (hasValueImport && usesClassValue && wantsStyles && !hasStyles) {
    declarations.push(j.importDeclaration([], j.literal(STYLES_SOURCE)));
  }

  const quote = imports.nodes()[0].source.extra?.raw?.startsWith('"') ? 'double' : 'single';
  const [first, ...rest] = imports.paths();
  const comments = imports.nodes().flatMap((node) => node.comments ?? []);
  rest.forEach((path) => path.prune());

  if (declarations.length) {
    // Edit the first import in place so recast keeps directives and formatting around it.
    const [replacement, ...after] = declarations;
    Object.assign(first.node, {
      specifiers: replacement.specifiers,
      source: replacement.source,
      importKind: replacement.importKind,
      comments,
    });
    first.insertAfter(...after);
  } else {
    const next = program.node.body[program.node.body.indexOf(first.node) + 1] ?? existingImport;
    if (next && comments.length) next.comments = [...comments, ...(next.comments ?? [])];
    first.prune();
  }

  // shortcut: recast reprints a directive as `'use client';;` when the body changes; drop the
  // duplicate here until recast fixes it.
  return root.toSource({ quote }).replace(/^(\s*(['"])use [a-z]+\2);;/, '$1;');
};
