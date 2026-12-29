/** Homepage behaviour: language switch, "show all" and the application form. */
import { submitApplication, type SiteLang } from '../apply/submitApplication'

declare const __PREVIEW__: boolean

type Tab = 'investor' | 'founder'
const PATH: Record<SiteLang, string> = { ru: '/', en: '/en/', kk: '/kk/' }
const KEY = 'sa-lang'
const MAX_FILE = 15 * 1024 * 1024
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/
const ALL = JSON.parse(document.getElementById('strings')!.textContent!) as Record<SiteLang, Record<string, string>>
const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T
let lang = (document.documentElement.lang || 'ru') as SiteLang

/** Set an element's text by key, so it follows the language switch. */
function say(el: HTMLElement, key: string) {
  el.dataset.t = key
  el.textContent = ALL[lang][key]
}

function setLang(next: SiteLang, remember = true) {
  lang = next
  document.documentElement.lang = next
  document.title = ALL[next].title
  document.querySelectorAll<HTMLElement>('[data-t]').forEach((el) => (el.textContent = ALL[next][el.dataset.t!]))
  document.querySelectorAll<HTMLElement>('[data-lang]').forEach((a) =>
    a.dataset.lang === next ? a.setAttribute('aria-current', 'true') : a.removeAttribute('aria-current'),
  )
  if (!remember) return
  try { localStorage.setItem(KEY, next) } catch { /* private mode */ }
}

document.querySelectorAll<HTMLAnchorElement>('[data-lang]').forEach((a) =>
  a.addEventListener('click', (e) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey) return
    e.preventDefault()
    setLang(a.dataset.lang as SiteLang)
    if (!__PREVIEW__) history.replaceState(null, '', PATH[lang] + location.hash)
  }),
)

// A returning visitor who chose another language gets it on the plain address.
if (!__PREVIEW__ && location.pathname === '/') {
  let saved: string | null = null
  try { saved = localStorage.getItem(KEY) } catch { /* private mode */ }
  if (saved === 'en' || saved === 'kk') {
    setLang(saved)
    history.replaceState(null, '', PATH[saved] + location.hash)
  }
}

// ---------- portfolio ----------
const more = $('more'), grid = $('grid')
more.hidden = false
more.addEventListener('click', () => {
  const all = grid.classList.toggle('all')
  more.setAttribute('aria-expanded', String(all))
  say(more, all ? 'less' : 'more')
})

// ---------- application form ----------
const form = $<HTMLFormElement>('form'), done = $('done'), bad = $('bad'), send = $<HTMLButtonElement>('send')
let tab: Tab = 'investor'
type Field = HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement
const field = (name: string) => form.elements.namedItem(name) as Field

function setError(name: string, key: string | null) {
  const note = document.getElementById(`e-${name}`)
  if (!note) return
  const input = field(name)
  note.hidden = !key
  if (key) {
    say(note, key)
    input.setAttribute('aria-invalid', 'true')
    input.setAttribute('aria-describedby', note.id)
  } else {
    delete note.dataset.t
    input.removeAttribute('aria-invalid')
    input.removeAttribute('aria-describedby')
  }
}

function setTab(next: Tab) {
  tab = next
  bad.hidden = true
  form.querySelectorAll<HTMLElement>('.tabs [data-tab]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.tab === next)))
  form.querySelectorAll<HTMLElement>('[data-for]').forEach((f) => {
    f.hidden = f.dataset.for !== next
    f.querySelectorAll<Field>('input,select,textarea').forEach((i) => (i.disabled = f.hidden))
  })
}

function reset() {
  form.reset()
  form.querySelectorAll<Field>('[name]').forEach((i) => setError(i.name, null))
  form.hidden = false
  done.hidden = true
}

function openForm(next: Tab, smooth = true) {
  if (form.hidden) reset()
  setTab(next)
  $('apply').scrollIntoView({ behavior: smooth && !matchMedia('(prefers-reduced-motion:reduce)').matches ? 'smooth' : 'auto' })
  if (matchMedia('(hover:hover)').matches) field('name').focus({ preventScroll: true })
}

document.querySelectorAll<HTMLElement>('a[data-tab]').forEach((a) =>
  a.addEventListener('click', (e) => { e.preventDefault(); openForm(a.dataset.tab as Tab) }),
)
form.querySelectorAll<HTMLElement>('.tabs [data-tab]').forEach((b) => b.addEventListener('click', () => setTab(b.dataset.tab as Tab)))
form.addEventListener('input', (e) => setError((e.target as Field).name, null))
$('again').addEventListener('click', () => { reset(); setTab(tab); field('name').focus() })
setTab('investor')

const deckFile = () => (field('file') as HTMLInputElement).files?.[0] ?? null

function check(): Record<string, string> | null {
  const values: Record<string, string> = {}
  let first: Field | null = null
  form.querySelectorAll<Field>('[name]').forEach((i) => {
    if (i.disabled || i.name === 'file') return
    const value = i.value.trim()
    values[i.name] = value
    let error: string | null = null
    if (i.required && !value) error = 'eReq'
    else if (i.name === 'email' && !EMAIL.test(value)) error = 'eEmail'
    else if (i.name === 'deck' && value) {
      const url = /^https?:\/\//i.test(value) ? value : `https://${value}`
      try { values.deck = new URL(url).toString() } catch { error = 'eUrl' }
    }
    setError(i.name, error)
    if (error && !first) first = i
  })
  const file = tab === 'founder' ? deckFile() : null
  if (file) {
    const error = !/\.(pdf|pptx)$/i.test(file.name) ? 'eType' : file.size > MAX_FILE ? 'eBig' : null
    setError('file', error)
    if (error && !first) first = field('file')
  }
  if (first) { (first as Field).focus(); return null }
  return values
}

form.addEventListener('submit', async (e) => {
  e.preventDefault()
  if (send.disabled) return
  bad.hidden = true
  const values = check()
  if (!values) return
  if (__PREVIEW__) { say(bad, 'preview'); bad.hidden = false; return }

  send.disabled = true
  say(send, 'sending')
  try {
    const file = tab === 'founder' ? deckFile() : null
    let deckText = ''
    if (file) {
      // The text is a bonus for the CRM card; a scanned deck without text is still accepted.
      try { deckText = await (await import('../lib/deck')).extractDeckText(file) } catch { /* no text */ }
    }
    await submitApplication({ tab, lang, values, screening: null, deckText, deckFile: file })
    form.hidden = true
    done.hidden = false
    done.focus()
  } catch (error) {
    console.warn('Application was not sent:', error)
    say(bad, 'eSend')
    bad.hidden = false
  } finally {
    send.disabled = false
    say(send, 'send')
  }
})

// Old links (/apply, /apply/investor, /apply/founder) open the form directly.
const direct = location.pathname.match(/\/apply(?:\/(investor|founder))?\/?$/)
if (direct) requestAnimationFrame(() => openForm((direct[1] as Tab) || 'investor', false))
