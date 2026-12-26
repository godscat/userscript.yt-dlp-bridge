import { defineConfig } from 'vite'
import userscript from 'vite-userscript-plugin'
import pkg from './package.json' with { type: 'json' }

const repository = 'https://github.com/godscat/userscript.yt-dlp-bridge'

export default defineConfig((config) => {
  return {
    base: './',
    build: {
      minify: true,
      sourcemap: config.mode === 'development',
    },
    plugins: [
      userscript({
        entry: 'src/index.ts',
        fileName: 'yt-dlp-bridge',
        autoMetaUrls: false,
        metaFile: false,
        header: {
          'name': 'yt-dlp Bridge',
          'namespace': repository,
          'version': pkg.version,
          'description': pkg.description,
          'author': pkg.author,
          'homepage': repository,
          'match': '*://*/*',
          'run-at': 'document-end',
          'noframes': true,
          'connect': ['self', '127.0.0.1', 'localhost', 'douyin.com'],
          'grant': [
            'GM_addStyle',
            'GM_cookie',
            'GM_setValue',
            'GM_getValue',
            'GM_registerMenuCommand',
            'GM_xmlhttpRequest',
          ],
        },
        server: {
          file: true,
        },
      }),
    ],
  }
})
