const path = require('node:path')

// The art, the undo history and the theme registry stay in apps/web. The
// shared code finds them through this variable (see lib/themes/asset-roots).
process.env.CHESSCITO_WEB_ROOT = path.resolve(__dirname, '../web')

/** @type {import('next').NextConfig} */
module.exports = {
  reactStrictMode: true,
  // Compiles the shared theme code straight from apps/web/src.
  experimental: { externalDir: true },
  webpack: (config) => {
    // tsconfig `paths` points react at its type declarations. Keep that away
    // from webpack, which needs the runtime. Same guard as apps/web.
    for (const plugin of config.resolve.plugins ?? []) {
      if (plugin.constructor.name === 'JsConfigPathsPlugin') {
        plugin.paths = Object.fromEntries(
          Object.entries(plugin.paths).filter(([name]) => !name.startsWith('react')),
        )
      }
    }
    return config
  },
}
