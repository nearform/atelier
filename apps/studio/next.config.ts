import type { NextConfig } from 'next'

const config: NextConfig = {
  // The engine and the preview server are separate origins, deliberately
  // (ADR-0007, ADR-0009). Nothing here proxies them into this one.
  reactStrictMode: true,

  // `@atelier/contracts` ships TypeScript source, like every package in this
  // repo — there is no build step between editing a schema and using it. Its
  // internal imports are written `./verdict.js`, which is what TypeScript
  // requires for ESM output and what every other consumer (tsx, vitest, the
  // engine) resolves without being asked. The bundler has to be told.
  transpilePackages: ['@atelier/contracts'],
  webpack: (webpackConfig) => {
    webpackConfig.resolve.extensionAlias = {
      ...webpackConfig.resolve.extensionAlias,
      '.js': ['.ts', '.tsx', '.js'],
    }
    return webpackConfig
  },
  turbopack: {
    resolveExtensions: ['.tsx', '.ts', '.jsx', '.js', '.mjs', '.json'],
  },
}

export default config
