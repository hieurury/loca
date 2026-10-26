import viteConfig from './vite.config'

// Compile SFC templates for the custom Vue test renderer; no DOM dependency is needed.
export default {
  ...viteConfig,
  test: {
    testTransformMode: { web: ['**/ServiceConnectionPanel.test.ts'] },
  },
}
