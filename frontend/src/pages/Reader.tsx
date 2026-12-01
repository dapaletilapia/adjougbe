import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import markColor from '../assets/mark-color.svg'
import markWhite from '../assets/mark-white.svg'
import { ErrorNote, Icon, Spinner } from '../components/ui'
import { ApiError, del, get, post } from '../lib/api'
import { useAuth } from '../lib/auth'
import { useCart } from '../lib/cart'
import { fcfa } from '../lib/format'
import { useTitle } from '../lib/hooks'

type Manifest = { section: { id: number; number: number; title: string }; pages: string[]; ttl: number; prev: number | null; next: number | null }

const SIZES = ['s', 'm', 'l', 'xl']
const SIZE_PCT: Record<string, number> = { s: 90, m: 100, l: 120, xl: 140 }
const THEME_LABELS: Record<string, string> = { light: 'Clair', sepia: 'Sépia', dark: 'Sombre' }

function pref(key: string, fallback: string) {
  try { return localStorage.getItem(key) || fallback } catch { return fallback }
}
function savePref(key: string, v: string) {
  try { localStorage.setItem(key, v) } catch { /* stockage indisponible */ }
}

/** Image décodée avant affichage : la page apparaît d'un bloc, jamais ligne par ligne. */
function decoded(src: string) {
  const img = new Image()
  img.src = src
  return img.decode().catch(() => undefined).then(() => src)
}

/**
 * Pages déjà téléchargées, gardées en mémoire sous forme d'URL locales. Clé stable (section, taille, thème, page) :
 * les adresses signées changent à chaque rafraîchissement du manifeste, pas le contenu.
 */
function usePageCache() {
  const cache = useRef(new Map<string, Promise<string>>())
  const order = useRef<string[]>([])
  useEffect(() => () => { cache.current.forEach((p) => p.then(URL.revokeObjectURL, () => {})) }, [])
  return useCallback((key: string, url: string) => {
    let p = cache.current.get(key)
    if (!p) {
      p = fetch(url, { credentials: 'same-origin' }).then(async (r) => {
        if (!r.ok) throw Object.assign(new Error('page'), { status: r.status })
        return decoded(URL.createObjectURL(await r.blob()))
      })
      p.catch(() => cache.current.delete(key))
      cache.current.set(key, p)
      order.current.push(key)
      while (order.current.length > 16) {
        const old = order.current.shift()!
        cache.current.get(old)?.then(URL.revokeObjectURL, () => {})
        cache.current.delete(old)
      }
    }
    return p
  }, [])
}

type View = { key: string; srcs: string[]; pos: number }

/**
 * Lecteur protégé (maquettes 14a–14f). Les pages arrivent en images filigranées, via des adresses signées de courte durée.
 * Sélection, clic droit, glisser-déposer, impression et raccourcis de copie sont bloqués ; le contenu est masqué
 * quand l'onglet perd le focus. C'est dissuasif : une photo d'écran reste possible, mais le filigrane nominatif
 * permet de remonter jusqu'au compte d'origine.
 */
export default function Reader() {
  const { slug } = useParams()
  const [params, setParams] = useSearchParams()
  const { user } = useAuth()
  const [toc, setToc] = useState<any>(null)
  const [error, setError] = useState<unknown>(null)
  const [sectionId, setSectionId] = useState<number | null>(null)
  const [manifest, setManifest] = useState<Manifest | null>(null)
  const [fetchedAt, setFetchedAt] = useState(0)
  const [page, setPage] = useState(0)
  const [size, setSize] = useState(() => pref('adj-reader-size', 'm'))
  const [theme, setTheme] = useState(() => pref('adj-reader-theme', 'light'))
  const [hidden, setHidden] = useState(false)
  const [panel, setPanel] = useState<'toc' | 'display' | null>(() => (window.innerWidth >= 1100 ? 'toc' : null))
  const [locked, setLocked] = useState<string | null>(null)
  const [view, setView] = useState<View | null>(null)
  const viewRef = useRef<View | null>(null)
  const [leaving, setLeaving] = useState<(View & { dir: number }) | null>(null)
  const [dir, setDir] = useState(1)
  const [waiting, setWaiting] = useState(false)
  const [drag, setDrag] = useState(0)
  const [spread, setSpread] = useState(false)
  const stageRef = useRef<HTMLDivElement>(null)
  const touch = useRef<{ x: number; y: number; t: number; axis: '' | 'x' | 'y' } | null>(null)
  const dragged = useRef(false)
  const loadPage = usePageCache()
  const manifests = useRef(new Map<string, { m: Manifest; at: number }>())
  const [blocked, setBlocked] = useState(false)
  const [search, setSearch] = useState('')
  useTitle(toc?.work.title ?? 'Lecture')

  const loadToc = useCallback(() => get(`/api/reader/works/${slug}/toc/`).then(setToc).catch(setError), [slug])
  useEffect(() => { loadToc() }, [loadToc])

  // Section de départ : paramètre d'URL, sinon reprise de lecture, sinon la première lisible.
  useEffect(() => {
    if (!toc || sectionId) return
    const wanted = Number(params.get('section'))
    const start = wanted || toc.progress?.section || toc.sections.find((s: any) => s.readable)?.id || toc.sections[0]?.id
    if (start) {
      setSectionId(start)
      if (!wanted && toc.progress?.section === start) setPage(toc.progress.page)
    }
  }, [toc, params, sectionId])

  const fetchManifest = useCallback(async (id: number, fresh = false) => {
    const k = `${id}:${size}:${theme}`
    const hit = manifests.current.get(k)
    if (!fresh && hit && Date.now() - hit.at < (hit.m.ttl - 30) * 1000) return hit.m
    const m = await get<Manifest>(`/api/reader/sections/${id}/manifest/?size=${size}&theme=${theme}`)
    manifests.current.set(k, { m, at: Date.now() })
    return m
  }, [size, theme])

  const loadManifest = useCallback(async (id: number, fresh = false) => {
    try {
      const m = await fetchManifest(id, fresh)
      setManifest(m)
      setFetchedAt(Date.now())
      setLocked(null)
    } catch (e) {
      if (e instanceof ApiError && e.status === 403) {
        setManifest(null)
        setLocked(String(e.data.detail || 'purchase_required'))
      } else setError(e)
    }
  }, [fetchManifest])

  useEffect(() => { if (sectionId) loadManifest(sectionId) }, [sectionId, loadManifest])

  // Les adresses expirent : on rafraîchit le manifeste avant l'échéance.
  useEffect(() => {
    if (!manifest || !sectionId) return
    const t = setTimeout(() => loadManifest(sectionId, true), Math.max(10, manifest.ttl - 20) * 1000)
    return () => clearTimeout(t)
  }, [manifest, sectionId, loadManifest, fetchedAt])

  // Sauvegarde de la progression.
  useEffect(() => {
    if (!user || !manifest || !sectionId) return
    const last = page >= manifest.pages.length - 1
    const t = setTimeout(() => {
      post('/api/reader/progress/', { section: sectionId, page, completed: last })
        .then((r) => last && setToc((tc: any) => (tc ? { ...tc, progress: { ...(tc.progress ?? {}), sections_read: r.sections_read } } : tc)))
        .catch(() => {})
    }, 800)
    return () => clearTimeout(t)
  }, [user, manifest, sectionId, page])

  const goSection = (id: number | null, toEnd = false) => {
    if (!id) return
    setSectionId(id)
    setPage(toEnd ? 9999 : 0)
    setParams({ section: String(id) }, { replace: true })
    if (window.innerWidth < 1100) setPanel(null)
  }
  useEffect(() => { if (manifest && page >= manifest.pages.length) setPage(manifest.pages.length - 1) }, [manifest, page])

  const step = spread ? 2 : 1
  const base = manifest ? Math.min(spread ? page - (page % 2) : page, manifest.pages.length - 1) : 0
  const next = useCallback(() => {
    if (!manifest) return
    setDir(1)
    if (base + step <= manifest.pages.length - 1) setPage(base + step)
    else goSection(manifest.next)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [manifest, base, step])
  const prev = useCallback(() => {
    if (!manifest) return
    setDir(-1)
    if (base > 0) setPage(Math.max(0, base - step))
    else goSection(manifest.prev, true)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [manifest, base, step])

  // Double page (livre ouvert) quand la zone de lecture est assez large pour deux pages entières.
  useEffect(() => {
    const el = stageRef.current
    if (!el) return
    const ro = new ResizeObserver(([e]) => {
      const { width, height } = e.contentRect
      setSpread(width >= 1000 && width >= ((height - 72) * 900) / 1300 * 2 + 140)
    })
    ro.observe(el)
    return () => ro.disconnect()
  }, [toc])

  // Affichage : la nouvelle page n'apparaît qu'une fois téléchargée et décodée (pas d'écran blanc),
  // puis glisse depuis le côté où l'on tourne. Les pages voisines et la section suivante sont préchargées.
  useEffect(() => {
    if (!manifest || !sectionId || manifest.section.id !== sectionId) return
    const n = manifest.pages.length
    const idxs = spread ? [base, base + 1].filter((i) => i < n) : [base]
    const keyOf = (sid: number, i: number) => `${sid}:${size}:${theme}:${i}`
    const vkey = idxs.map((i) => keyOf(sectionId, i)).join('|')
    if (viewRef.current?.key === vkey) return
    let alive = true
    const slow = setTimeout(() => alive && setWaiting(true), 220)
    Promise.all(idxs.map((i) => loadPage(keyOf(sectionId, i), manifest.pages[i])))
      .then((srcs) => {
        if (!alive) return
        const old = viewRef.current
        if (old) setLeaving({ ...old, dir })
        const v = { key: vkey, srcs, pos: 0 }
        viewRef.current = v
        setView(v)
      })
      .catch((e) => { if (alive && (e.status === 410 || e.status === 403)) loadManifest(sectionId, true) })
      .finally(() => { clearTimeout(slow); if (alive) setWaiting(false) })
    // Préchargement : deux pas en avant, un en arrière.
    // Préchargement : jusqu'à 6 pages en avant (dans l'ordre de lecture), et la page d'avant.
    for (const i of [...Array.from({ length: 6 }, (_, k) => base + step + k), base - 1, base - step].filter((i) => i >= 0 && i < n))
      loadPage(keyOf(sectionId, i), manifest.pages[i]).catch(() => {})
    // Section suivante : manifeste et premières pages, dès l'avant-dernier pas.
    const readable = (id: number | null) => !!id && !!toc?.sections.find((x: any) => x.id === id)?.readable
    if (readable(manifest.next) && base + 4 * step >= n) {
      const nx = manifest.next!
      fetchManifest(nx).then((m) => m.pages.slice(0, 3).forEach((u, i) => loadPage(keyOf(nx, i), u).catch(() => {}))).catch(() => {})
    }
    if (readable(manifest.prev) && base === 0) fetchManifest(manifest.prev!).catch(() => {})
    return () => { alive = false; clearTimeout(slow) }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [manifest, sectionId, base, spread, size, theme])

  // Glisser au doigt : la page suit le doigt, puis tourne (ou revient) au relâchement.
  const onTouchStart = (e: React.TouchEvent) => { touch.current = { x: e.touches[0].clientX, y: e.touches[0].clientY, t: Date.now(), axis: '' }; dragged.current = false }
  const onTouchMove = (e: React.TouchEvent) => {
    const t = touch.current
    if (!t) return
    const dx = e.touches[0].clientX - t.x, dy = e.touches[0].clientY - t.y
    if (!t.axis && Math.abs(dx) + Math.abs(dy) > 8) t.axis = Math.abs(dx) > Math.abs(dy) ? 'x' : 'y'
    if (t.axis !== 'x') return
    dragged.current = true
    const edge = (dx > 0 && base === 0 && !manifest?.prev) || (dx < 0 && !!manifest && base + step > manifest.pages.length - 1 && !manifest.next)
    setDrag(edge ? dx / 3 : dx)
  }
  const onTouchEnd = (e: React.TouchEvent) => {
    const t = touch.current
    touch.current = null
    if (!t || t.axis !== 'x') return
    const dx = e.changedTouches[0].clientX - t.x
    const fast = Math.abs(dx) / Math.max(1, Date.now() - t.t) > 0.45
    setDrag(0)
    if (Math.abs(dx) > 70 || (fast && Math.abs(dx) > 24)) (dx < 0 ? next : prev)()
  }
  // Clic sur la page : tiers gauche pour revenir, le reste pour avancer (comme une liseuse).
  const onStageClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (dragged.current) { dragged.current = false; return }
    const r = e.currentTarget.getBoundingClientRect()
    ;((e.clientX - r.left) / r.width < 0.33 ? prev : next)()
  }

  // Protections : raccourcis, clic droit, perte de focus.
  useEffect(() => {
    let tm: ReturnType<typeof setTimeout>
    const warn = () => { setBlocked(true); clearTimeout(tm); tm = setTimeout(() => setBlocked(false), 3500) }
    const onKey = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase()
      if ((e.ctrlKey || e.metaKey) && ['s', 'p', 'c', 'a', 'u'].includes(k)) { e.preventDefault(); warn(); return }
      if (k === 'printscreen' || (e.metaKey && e.shiftKey && ['3', '4', '5'].includes(k))) { setHidden(true); return }
      if (k === 'arrowright' || k === 'pagedown' || (k === ' ' && !e.shiftKey)) { e.preventDefault(); next() }
      if (k === 'arrowleft' || k === 'pageup' || (k === ' ' && e.shiftKey)) { e.preventDefault(); prev() }
    }
    const block = (e: Event) => { e.preventDefault(); warn() }
    const onVis = () => { if (document.hidden) setHidden(true) }
    const onBlur = () => setHidden(true)
    window.addEventListener('keydown', onKey)
    document.addEventListener('contextmenu', block)
    document.addEventListener('copy', block)
    document.addEventListener('dragstart', block)
    document.addEventListener('visibilitychange', onVis)
    window.addEventListener('blur', onBlur)
    return () => {
      clearTimeout(tm)
      window.removeEventListener('keydown', onKey)
      document.removeEventListener('contextmenu', block)
      document.removeEventListener('copy', block)
      document.removeEventListener('dragstart', block)
      document.removeEventListener('visibilitychange', onVis)
      window.removeEventListener('blur', onBlur)
    }
  }, [next, prev])

  const addBookmark = async () => {
    if (!user) return
    const b = await post('/api/reader/bookmarks/', { section: sectionId, page })
    setToc((t: any) => ({ ...t, bookmarks: [{ ...b, created_at: new Date().toISOString() }, ...t.bookmarks] }))
  }
  const removeBookmark = async (id: number) => {
    await del(`/api/reader/bookmarks/${id}/`)
    setToc((t: any) => ({ ...t, bookmarks: t.bookmarks.filter((b: any) => b.id !== id) }))
  }
  const changeSize = (d: number) => {
    const i = Math.min(SIZES.length - 1, Math.max(0, SIZES.indexOf(size) + d))
    setSize(SIZES[i]); savePref('adj-reader-size', SIZES[i])
  }
  const changeTheme = (t: string) => { setTheme(t); savePref('adj-reader-theme', t) }

  if (error) return <div className="container-x py-10"><ErrorNote error={error} /></div>
  if (!toc) return <div className="grid min-h-screen place-items-center"><Spinner /></div>

  const dark = theme === 'dark'
  const unit = toc.work.unit_label === 'série' ? 'Série' : 'Histoire'
  const current = toc.sections.find((s: any) => s.id === sectionId)
  const idx = toc.sections.findIndex((s: any) => s.id === sectionId)
  const read: number[] = toc.progress?.sections_read ?? []
  const pct = Math.round((read.length / Math.max(1, toc.sections.length)) * 100)
  const bar = dark ? 'bg-[#0b1b4a] text-white shadow-[0_1px_0_rgba(255,255,255,.08)]' : 'bg-white shadow-[0_1px_0_#EFF0F2]'
  const chip = dark ? 'bg-white/10' : 'bg-paper'
  const stage = dark ? { background: 'radial-gradient(800px 500px at 50% 40%,#0B2E78 0%,#041C5C 50%,#020E30 100%)' } : theme === 'sepia' ? { background: '#EFE6D2' } : { background: '#F5F7FA' }
  const filtered = toc.sections.filter((s: any) => !search || `${s.number} ${s.title}`.toLowerCase().includes(search.toLowerCase()))

  return (
    <div className="reader-root no-copy fixed inset-0 z-50 flex flex-col" style={{ color: dark ? '#E6ECF5' : '#0E0F13' }}>
      {/* Barre du haut (14a) */}
      <div className={`flex shrink-0 items-center gap-3 px-3 py-3 md:gap-4 md:px-7 ${bar}`}>
        <Link to={user ? '/bibliotheque' : `/livres/${slug}`} className={`grid h-[42px] w-[42px] shrink-0 place-items-center rounded-[10px] ${chip}`} aria-label="Quitter le lecteur"><Icon name="arrow-small-left" /></Link>
        <img src={dark ? markWhite : markColor} alt="" className="hidden h-8 w-8 sm:block" />
        <div className="min-w-0 flex-1">
          <div className={`truncate text-xs ${dark ? 'text-white/60' : 'text-muted'}`}>{toc.work.title}</div>
          <b className="block truncate text-[15px] md:text-base">{current ? `${unit} ${current.number}${current.title ? ` — ${current.title}` : ''}` : ''}</b>
        </div>
        <div className={`hidden items-center gap-1 rounded-[10px] p-1 md:flex ${chip}`}>
          <button onClick={() => changeSize(-1)} className="h-[34px] w-9 text-[14px] font-semibold" aria-label="Réduire le texte">A−</button>
          <span className={`w-10 text-center text-xs ${dark ? 'text-white/60' : 'text-muted'}`}>{SIZE_PCT[size]} %</span>
          <button onClick={() => changeSize(1)} className="h-[34px] w-9 text-base font-semibold" aria-label="Agrandir le texte">A+</button>
        </div>
        <div className={`hidden gap-1 rounded-[10px] p-1 text-[14px] lg:flex ${chip}`} role="radiogroup" aria-label="Fond">
          {Object.entries(THEME_LABELS).map(([k, l]) => (
            <button key={k} role="radio" aria-checked={theme === k} onClick={() => changeTheme(k)}
              className={`rounded-lg px-3.5 py-2 ${theme === k ? (dark ? 'bg-white/15 font-semibold' : 'bg-white font-semibold shadow-[0_2px_6px_rgba(4,28,92,.1)]') : ''}`}>{l}</button>
          ))}
        </div>
        <button onClick={() => setPanel(panel === 'display' ? null : 'display')} className={`grid h-[42px] w-[42px] place-items-center rounded-[10px] text-[14px] font-semibold lg:hidden ${chip}`} aria-label="Affichage">Aa</button>
        {manifest && user && <button onClick={addBookmark} className={`hidden h-[42px] w-[42px] place-items-center rounded-[10px] sm:grid ${chip}`} aria-label="Ajouter un signet" title="Ajouter un signet"><Icon name="bookmark" /></button>}
        <button onClick={() => setPanel(panel === 'toc' ? null : 'toc')} aria-expanded={panel === 'toc'}
          className="flex h-[42px] items-center gap-1.5 rounded-[10px] bg-blue px-3 text-sm font-semibold text-white md:px-4">
          <Icon name="list" /><span className="hidden md:inline">Sommaire</span>
        </button>
      </div>

      <div className="relative flex min-h-0 flex-1">
        {/* Zone de lecture */}
        <div ref={stageRef} className="relative flex min-h-0 flex-1 touch-pan-y items-center justify-center overflow-hidden select-none" style={stage}
          onTouchStart={onTouchStart} onTouchMove={onTouchMove} onTouchEnd={onTouchEnd}>
          {locked ? <LockedSection reason={locked} work={toc.work} /> : !view ? <Spinner /> : (
            <>
              {/* Zone cliquable : tiers gauche = page précédente, le reste = page suivante */}
              <div className="absolute inset-0 z-[1] cursor-pointer" onClick={onStageClick} aria-hidden="true" />
              {leaving && <PageLayer v={leaving} spread={spread} hidden={hidden} className={leaving.dir > 0 ? 'rd-out-next' : 'rd-out-prev'} onDone={() => setLeaving(null)} />}
              <PageLayer v={view} spread={spread} hidden={hidden} drag={drag} label={`${unit} ${current?.number}, page ${base + 1}`}
                className={leaving ? (leaving.dir > 0 ? 'rd-in-next' : 'rd-in-prev') : ''} />
              <button onClick={prev} disabled={base === 0 && !manifest?.prev} aria-label="Page précédente"
                className="absolute top-1/2 left-3 z-10 hidden h-[52px] w-[52px] -translate-y-1/2 place-items-center rounded-full bg-white text-ink shadow-[0_10px_20px_-10px_rgba(4,28,92,.4)] transition hover:scale-105 disabled:opacity-30 md:left-7 md:grid"><Icon name="angle-small-left" /></button>
              <button onClick={next} disabled={!!manifest && base + step > manifest.pages.length - 1 && !manifest.next} aria-label="Page suivante"
                className="absolute top-1/2 right-3 z-10 hidden h-[52px] w-[52px] -translate-y-1/2 place-items-center rounded-full bg-blue text-white shadow-[0_10px_20px_-8px_rgba(47,104,183,.7)] transition hover:scale-105 disabled:opacity-30 md:right-7 md:grid"><Icon name="angle-small-right" /></button>
              {waiting && <span className="absolute top-4 left-1/2 z-10 -translate-x-1/2 rounded-full bg-white/90 px-3 py-1.5 text-[12px] font-medium text-ink shadow"><Spinner /></span>}
            </>
          )}

          {/* Hors focus : contenu masqué (14c) */}
          {hidden && (
            <div className="absolute inset-0 z-20 flex flex-col items-center justify-center p-10 text-center text-white" style={{ background: 'linear-gradient(125deg,rgba(4,28,92,.94),rgba(21,96,220,.9))' }}>
              <span className="grid h-20 w-20 place-items-center rounded-full bg-white/10 text-4xl"><Icon name="eye-crossed" /></span>
              <h2 className="mt-5 text-[28px]">Lecture en pause</h2>
              <p className="mt-2.5 max-w-[380px] leading-relaxed opacity-85">Le texte est masqué quand vous quittez l'onglet. Il réapparaît dès votre retour.</p>
              <button onClick={() => setHidden(false)} className="btn btn-primary mt-6 shadow-orange">Reprendre la lecture</button>
            </div>
          )}

          {/* Copie bloquée (14b) */}
          {blocked && (
            <div role="status" className="absolute right-4 bottom-4 z-30 flex items-center gap-3 rounded-[14px] bg-white px-4 py-3.5 text-[14px] text-ink shadow-[0_20px_40px_-14px_rgba(0,0,0,.6)] md:right-7 md:bottom-7">
              <span className="grid h-[34px] w-[34px] place-items-center rounded-[10px] bg-orange-tint text-orange"><Icon name="ban" /></span>
              <div><b>Copie désactivée</b><div className="text-muted">Ctrl+C, Ctrl+S et Ctrl+P sont bloqués pour protéger l'œuvre.</div></div>
            </div>
          )}

          {/* Réglages d'affichage en mobile (14f) */}
          {panel === 'display' && (
            <div className="absolute inset-x-3.5 bottom-3.5 z-30 flex flex-col gap-3.5 rounded-[20px] p-5 text-white shadow-[0_20px_40px_-14px_rgba(4,28,92,.6)] lg:hidden" style={{ background: 'linear-gradient(125deg,#041C5C,#1560DC)' }}>
              <div className="flex justify-between"><b>Affichage</b><button onClick={() => setPanel(null)} aria-label="Fermer"><Icon name="cross-small" /></button></div>
              <div className="flex items-center gap-3">
                <span className="text-[14px]">A</span>
                <input type="range" min={0} max={3} value={SIZES.indexOf(size)} onChange={(e) => { const v = SIZES[Number(e.target.value)]; setSize(v); savePref('adj-reader-size', v) }} className="flex-1 accent-orange" aria-label="Taille du texte" />
                <span className="text-xl">A</span>
              </div>
              <div className="grid grid-cols-3 gap-2 text-center text-[14px]">
                <button onClick={() => changeTheme('light')} className={`rounded-[10px] bg-white p-2.5 text-ink ${theme === 'light' ? 'font-semibold ring-2 ring-orange' : ''}`}>Clair</button>
                <button onClick={() => changeTheme('sepia')} className={`rounded-[10px] bg-[#F3E9D4] p-2.5 text-ink ${theme === 'sepia' ? 'font-semibold ring-2 ring-orange' : ''}`}>Sépia</button>
                <button onClick={() => changeTheme('dark')} className={`rounded-[10px] border border-white/20 bg-[#020E30] p-2.5 ${theme === 'dark' ? 'font-semibold ring-2 ring-orange' : ''}`}>Sombre</button>
              </div>
            </div>
          )}
        </div>

        {/* Sommaire (14a) */}
        {panel === 'toc' && (
          <aside className="absolute inset-y-0 right-0 z-40 flex w-[min(92vw,360px)] flex-col gap-1 overflow-hidden px-5 py-6 text-white lg:static" style={{ background: 'linear-gradient(180deg,#041C5C,#0A3A9E 70%,#1560DC)' }}>
            <div className="mb-3.5 flex items-center justify-between"><b className="text-lg">Sommaire</b><button onClick={() => setPanel(null)} className="opacity-60 hover:opacity-100" aria-label="Fermer le sommaire"><Icon name="cross-small" /></button></div>
            <input className="mb-2.5 w-full rounded-[10px] bg-white/10 px-3.5 py-2.5 text-[14px] text-white outline-none placeholder:text-white/70" placeholder={`Chercher une ${unit.toLowerCase()}…`} value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Chercher dans le sommaire" />
            {toc.bookmarks.length > 0 && (
              <div className="mb-2 rounded-xl bg-white/8 p-2 text-[14px]">
                <div className="px-2 pb-1 text-xs opacity-70">Mes signets</div>
                {toc.bookmarks.map((b: any) => {
                  const s = toc.sections.find((x: any) => x.id === b.section)
                  return (
                    <div key={b.id} className="flex items-center gap-2 px-2 py-1">
                      <button className="flex-1 text-left hover:underline" onClick={() => { goSection(b.section); setPage(b.page) }}>{unit} {s?.number}, page {b.page + 1}</button>
                      <button onClick={() => removeBookmark(b.id)} aria-label="Supprimer le signet" className="opacity-60">×</button>
                    </div>
                  )
                })}
              </div>
            )}
            <ol className="-mx-1 flex-1 overflow-y-auto px-1">
              {filtered.map((s: any) => {
                const isCur = s.id === sectionId
                const isRead = read.includes(s.id)
                return (
                  <li key={s.id}>
                    <button onClick={() => goSection(s.id)} aria-current={isCur ? 'true' : undefined}
                      className={`flex w-full items-center gap-3 rounded-[10px] px-3.5 py-[11px] text-left text-sm ${isCur ? 'bg-white font-semibold text-blue-dark' : isRead ? 'opacity-55 hover:bg-white/10' : 'hover:bg-white/10'}`}>
                      <b className={`w-6 tabular-nums ${isCur ? '' : 'opacity-60'}`}>{s.number}</b>
                      <span className="flex-1 truncate">{s.title || `${unit} ${s.number}`}</span>
                      {isCur && manifest ? <span className="text-xs text-orange">{base + 1}/{manifest.pages.length}</span>
                        : !s.readable ? <Icon name="lock" className="opacity-60" />
                        : isRead ? <Icon name="check" /> : s.free && !toc.full_access ? <span className="text-[12px] opacity-70">extrait</span> : null}
                    </button>
                  </li>
                )
              })}
            </ol>
            {user && toc.full_access && (
              <div className="mt-2 rounded-xl border border-white/15 bg-white/10 p-4">
                <div className="flex justify-between text-[14px]"><span>Progression</span><b>{pct} %</b></div>
                <div className="mt-2.5 h-1.5 rounded-full bg-white/15"><div className="h-full rounded-full bg-orange shadow-[0_0_10px_rgba(255,107,41,.8)]" style={{ width: `${pct}%` }} /></div>
              </div>
            )}
          </aside>
        )}
      </div>

      {/* Barre du bas */}
      {manifest && (
        <div className={`flex shrink-0 items-center gap-3 px-4 py-3.5 text-xs md:gap-4 md:px-7 ${bar} ${dark ? 'text-white/70' : 'text-muted'}`}>
          <button onClick={prev} className={`grid h-11 w-11 place-items-center rounded-full md:hidden ${chip}`} aria-label="Page précédente"><Icon name="angle-small-left" /></button>
          <span className="hidden tabular-nums md:inline">{idx + 1} / {toc.sections.length}</span>
          <div className="relative hidden h-[5px] flex-1 rounded-full bg-[#EFF0F2]/80 md:block">
            <div className="h-full rounded-full" style={{ width: `${((idx + (base + 1) / manifest.pages.length) / toc.sections.length) * 100}%`, background: 'linear-gradient(90deg,#1560DC,#3FA2FF)' }} />
            <span className="absolute -top-1.5 h-4 w-4 -translate-x-1/2 rounded-full border-[3px] border-bright bg-white" style={{ left: `${((idx + (base + 1) / manifest.pages.length) / toc.sections.length) * 100}%` }} />
          </div>
          <span className="flex-1 text-center md:hidden">{base + 1} / {manifest.pages.length} · {pct} %</span>
          <span className="hidden lg:inline">Lecture protégée · position synchronisée</span>
          <button onClick={next} className="grid h-11 w-11 place-items-center rounded-full bg-blue text-white md:hidden" aria-label="Page suivante"><Icon name="angle-small-right" /></button>
        </div>
      )}
    </div>
  )
}

/** Une page (ou deux, en livre ouvert), centrée dans la zone de lecture. */
function PageLayer({ v, spread, hidden, drag = 0, className = '', label, onDone }: { v: View; spread: boolean; hidden: boolean; drag?: number; className?: string; label?: string; onDone?: () => void }) {
  const two = spread && v.srcs.length > 1
  return (
    <div className={`pointer-events-none absolute inset-0 flex items-center justify-center p-3 md:p-9 ${className}`} onAnimationEnd={onDone} aria-hidden={!label}
      style={{ transform: drag ? `translateX(${drag}px) rotate(${drag / 90}deg)` : undefined, transition: drag ? 'none' : 'transform .28s cubic-bezier(.2,.8,.2,1)' }}>
      <div className={`relative flex h-full max-h-full items-center justify-center transition-[filter] duration-300 ${hidden ? 'blur-2xl' : ''}`}>
        {v.srcs.map((src, i) => (
          <img key={src} src={src} alt={i === 0 ? label ?? '' : ''} draggable={false}
            className={`h-auto max-h-full w-auto object-contain shadow-[0_40px_80px_-40px_rgba(4,28,92,.45)] ${two ? (i === 0 ? 'max-w-[50%] rounded-l-[14px]' : 'max-w-[50%] rounded-r-[14px]') : 'max-w-full rounded-[14px]'}`} />
        ))}
        {/* Pli central du livre ouvert */}
        {two && <span className="absolute inset-y-0 left-1/2 w-10 -translate-x-1/2" style={{ background: 'linear-gradient(90deg,rgba(0,0,0,0),rgba(0,0,0,.10) 45%,rgba(0,0,0,.16) 50%,rgba(0,0,0,.10) 55%,rgba(0,0,0,0))' }} />}
      </div>
    </div>
  )
}

/** Œuvre verrouillée ou session expirée (maquette 14e). */
function LockedSection({ reason, work }: { reason: string; work: any }) {
  const cart = useCart()
  const content: Record<string, { title: string; text: React.ReactNode; primary?: React.ReactNode; secondary?: React.ReactNode }> = {
    login_required: {
      title: 'Connectez-vous pour continuer',
      text: <>La suite de <b className="text-ink">{work.title}</b> est réservée aux lecteurs inscrits.</>,
      primary: <Link to={`/connexion?suivant=/lire/${work.slug}`} className="btn btn-primary">Se connecter</Link>,
      secondary: <Link to={`/inscription?suivant=/lire/${work.slug}`} className="btn btn-ghost">Créer un compte</Link>,
    },
    purchase_required: {
      title: 'Cette œuvre est verrouillée',
      text: <>Vous avez lu l'extrait gratuit. Achetez <b className="text-ink">{work.title}</b> pour lire toutes les {work.unit_label}s.</>,
      primary: <Link to="/paiement" onClick={() => cart.add({ type: 'work', id: work.id, label: work.title, price: work.price_xof })} className="btn btn-primary">Acheter · {fcfa(work.price_xof)}</Link>,
      secondary: <Link to={`/connexion?suivant=/lire/${work.slug}`} className="btn btn-ghost">Se reconnecter</Link>,
    },
    form_required: {
      title: 'Ce livre est offert',
      text: 'Répondez à quelques questions et la lecture s’ouvre immédiatement.',
      primary: <Link to={`/acces/${work.slug}`} className="btn btn-primary">Recevoir le livre</Link>,
    },
    claim: { title: 'Ce livre est offert', text: 'Ajoutez-le à votre bibliothèque pour le lire.', primary: <Link to={`/livres/${work.slug}`} className="btn btn-primary">Ajouter à ma bibliothèque</Link> },
    preorder: { title: 'Bientôt disponible', text: 'Votre précommande est enregistrée. La lecture s’ouvrira le jour de la sortie.', primary: <Link to="/bibliotheque" className="btn btn-primary">Ma bibliothèque</Link> },
  }
  const c = content[reason] ?? { title: 'Section indisponible', text: '' }
  return (
    <div className="flex w-full max-w-[440px] flex-col gap-3.5 rounded-[20px] bg-white p-9 text-center text-ink shadow-[0_40px_80px_-30px_rgba(4,28,92,.45)]">
      <span className="mx-auto grid h-20 w-20 place-items-center rounded-[22px] text-3xl text-white shadow-[0_16px_30px_-12px_rgba(4,28,92,.7)]" style={{ background: 'linear-gradient(135deg,#3386C9,#041C5C)' }}><Icon name="lock" /></span>
      <h2 className="mt-2 text-2xl">{c.title}</h2>
      <p className="text-sm leading-relaxed text-muted">{c.text}</p>
      {c.primary}
      {c.secondary}
    </div>
  )
}
