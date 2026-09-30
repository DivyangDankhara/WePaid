// Metro for an app that is not an npm workspace but uses ../../packages/core as source
// (docs/mobile.md → "How it sits in the repo").
const path = require('path');
const { getDefaultConfig } = require('expo/metro-config');

const projectRoot = __dirname;
const coreRoot = path.resolve(projectRoot, '../../packages/core');
const config = getDefaultConfig(projectRoot);

// Watch the shared package, and resolve packages only from this app's node_modules: never from
// the web app's install at the repo root (a different React).
config.watchFolders = [coreRoot];
config.resolver.nodeModulesPaths = [path.resolve(projectRoot, 'node_modules')];

// Case-insensitive: Windows paths arrive as both c:\ and C:\.
const isInside = (file, dir) => file.toLowerCase().startsWith(dir.toLowerCase() + path.sep);
const webNodeModules = path.resolve(projectRoot, '../../node_modules');

config.resolver.resolveRequest = (context, moduleName, platform) => {
  // A bare import inside packages/core (`zod`, `@wepaid/core/...`) resolves as if the app had written it,
  // so there is one copy of each package.
  const from = isInside(context.originModulePath, coreRoot) && !moduleName.startsWith('.')
    ? { ...context, originModulePath: path.join(projectRoot, 'package.json') }
    : context;
  const resolved = from.resolveRequest(from, moduleName, platform);
  // Metro also walks up to the web app's install at the repo root. Anything found there would bring
  // the web's React along, so a package the app forgot to install fails loudly instead.
  if (resolved.type === 'sourceFile' && isInside(resolved.filePath, webNodeModules)) {
    throw new Error(`"${moduleName}" resolved to the web app's node_modules. Install it here: npx expo install ${moduleName}`);
  }
  return resolved;
};

module.exports = config;
