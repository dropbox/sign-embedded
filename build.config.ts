import packageJson from './package.json' with { type: 'json' };

// baseline-widely-available for 2026
export const target = ['chrome111', 'edge111', 'firefox114', 'safari16.4', 'ios16.4'];
export const define = {
  __PKG_NAME__: JSON.stringify(packageJson.name),
  __PKG_VERSION__: JSON.stringify(packageJson.version),
};
