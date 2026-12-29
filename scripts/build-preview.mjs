/** Builds a self-contained preview page (form does not send). Usage: node scripts/build-preview.mjs <out dir> */
import { writeFileSync } from 'node:fs'
import { build } from 'esbuild'
import { render } from './build-pages.mjs'

const out = await build({
  entryPoints: ['src/site/main.ts'], bundle: true, write: false, format: 'iife', minify: true,
  define: { __PREVIEW__: 'true', 'import.meta.env.VITE_DRIVE_DECK_UPLOAD_URL': 'undefined' },
  plugins: [{ name: 'no-deck', setup(b) { b.onLoad({ filter: /lib\/deck\.ts$/ }, () => ({ contents: 'export const extractDeckText = async () => ""' })) } }],
})
const search = '<meta name="claude:search" content="Preview of the Silkroad Angels homepage in Russian, English and Kazakh: a deep navy page with silk textures, frosted glass panels and a wing of glossy teal beads that move under the cursor. Hero, portfolio, results, club benefits, team, questions and an application form for investors and founders.">'
writeFileSync(`${process.argv[2]}/index.html`, render('en', { base: '', head: search, script: `<script>${out.outputFiles[0].text}</script>` }).replace(/href="\/(en\/|kk\/)?" data-lang/g, 'href="#" data-lang'))
