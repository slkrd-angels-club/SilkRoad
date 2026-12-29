/**
 * Builds the homepage in every language from site/template.html + site/strings.mjs.
 * Output: index.html (Russian, default), en/index.html, kk/index.html. Do not edit those by hand.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { LANGS, STRINGS, TAGS } from '../site/strings.mjs'

// Vercel fills this in with the project's own production address (a custom domain once one is connected).
const HOST = process.env.VERCEL_PROJECT_PRODUCTION_URL
const ORIGIN = HOST ? `https://${HOST}` : ''
const PATH = { ru: '/', en: '/en/', kk: '/kk/' }
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;')

// Keep amounts and short words with the word they belong to, so lines never end on "в" or split "$10 000".
const tidy = (s) => s.replace(/(\d) (?=\d{3})/g, '$1\u00a0').replace(/(^|[\s(\u00a0])([а-яёА-ЯЁ]{1,2}|\d+) (?=\S)/g, '$1$2\u00a0')

export const ALL = Object.fromEntries(
  LANGS.map((lang) => [
    lang,
    Object.fromEntries(Object.entries({ ...STRINGS[lang], ...Object.fromEntries(Object.entries(TAGS).map(([k, v]) => [`tag.${k}`, v[['en', 'ru', 'kk'].indexOf(lang)]])) }).map(([k, v]) => [k, lang === 'en' ? v : tidy(v)])),
  ]),
)

const FONTS = [
  ['Wix Madefor Display', 'display', [500], ['latin', 'cyrillic']],
  ['Wix Madefor Text', 'text', [400, 600], ['latin', 'cyrillic']],
  // Wix Madefor has no Kazakh letters, so the Kazakh page uses Onest.
  ['Onest', 'onest', [400, 500, 600], ['latin', 'cyrillic', 'cyrillic-ext']],
]
const RANGE = {
  latin: 'U+0000-00FF,U+0131,U+0152-0153,U+02C6,U+02DA,U+02DC,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+FEFF',
  cyrillic: 'U+0301,U+0400-045F,U+0490-0491,U+2116',
  'cyrillic-ext': 'U+0492-052F',
}
const fontCss = (base) =>
  FONTS.flatMap(([family, file, weights, sets]) =>
    weights.flatMap((w) =>
      sets.map(
        (set) =>
          `@font-face{font-family:"${family}";font-weight:${w};font-display:swap;src:url(${base}fonts/${file}-${set}-${w}.woff2) format("woff2");unicode-range:${RANGE[set]}}`,
      ),
    ),
  ).join('\n')

export function render(lang, { base = '/', head = '', script = '' } = {}) {
  const t = ALL[lang]
  let html = readFileSync(new URL('../site/template.html', import.meta.url), 'utf8')
  html = html.replace(/(<(\w+)\b[^>]*\bdata-t="([^"]+)"[^>]*>)(<\/\2>)/g, (_, open, _tag, key, close) => {
    if (!(key in t)) throw new Error(`Missing text "${key}" (${lang})`)
    return open + esc(t[key]) + close
  })
  html = html.replace(`data-lang="${lang}"`, `data-lang="${lang}" aria-current="true"`)
  const vars = {
    lang, base, head, script, title: esc(t.title), description: esc(t.description), fonts: fontCss(base),
    strings: JSON.stringify(ALL).replace(/</g, '\\u003c'), ...PATH,
  }
  return html.replace(/\{\{(\w+)\}\}/g, (_, k) => {
    if (!(k in vars)) throw new Error(`Unknown placeholder ${k}`)
    return vars[k]
  })
}

if (process.argv[1] === new URL(import.meta.url).pathname) {
  for (const lang of LANGS) {
    const head = !ORIGIN ? '' : [
      `<link rel="canonical" href="${ORIGIN}${PATH[lang]}">`,
      ...LANGS.map((l) => `<link rel="alternate" hreflang="${l}" href="${ORIGIN}${PATH[l]}">`),
      `<link rel="alternate" hreflang="x-default" href="${ORIGIN}/">`,
      `<meta property="og:url" content="${ORIGIN}${PATH[lang]}">`,
    ].join('')
    const dir = new URL(lang === 'ru' ? '../' : `../${lang}/`, import.meta.url)
    mkdirSync(dir, { recursive: true })
    writeFileSync(new URL('index.html', dir), render(lang, { head, script: '<script type="module" src="/src/site/main.ts"></script>' }))
  }
  console.log(`Built pages: ${LANGS.join(', ')}`)
}
