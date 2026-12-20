import { readFileSync } from 'node:fs'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin } from 'vite'

/**
 * Publishes the file iOS checks before opening basil links in the app instead of Safari.
 * It needs the Apple Team ID, so nothing is written until appleTeamId is set in native.config.json.
 */
function appleAppSiteAssociation(): Plugin {
  return {
    name: 'apple-app-site-association',
    apply: 'build',
    generateBundle() {
      const native = JSON.parse(readFileSync('native.config.json', 'utf8')) as { appId: string; appleTeamId: string }
      if (!native.appleTeamId) return
      const appID = `${native.appleTeamId}.${native.appId}`
      const components = ['/a/*', '/u/*', '/p/*', '/notifications'].map((path) => ({ '/': path }))
      this.emitFile({
        type: 'asset',
        fileName: '.well-known/apple-app-site-association',
        source: JSON.stringify({ applinks: { details: [{ appIDs: [appID], components }] } }),
      })
    },
  }
}

export default defineConfig({
  plugins: [react(), tailwindcss(), appleAppSiteAssociation()],
})
