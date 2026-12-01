import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useSearchParams } from 'react-router-dom'
import { ErrorNote, Icon, Spinner } from '../components/ui'
import { TopBar } from './AdminLayout'
import { ApiError } from '../lib/api'
import { useApi } from '../lib/hooks'

export function AdminPage({ title, actions, children, intro, crumb, search = false }: {
  title: ReactNode; actions?: ReactNode; children: ReactNode; intro?: ReactNode; crumb?: ReactNode; search?: boolean
}) {
  useEffect(() => { document.title = `${typeof title === 'string' ? title : 'Studio'} — Studio Adjougbe` }, [title])
  return (
    <div className="grid gap-5">
      <header className="flex flex-col gap-3 lg:flex-row lg:flex-wrap lg:items-end lg:gap-4">
        <div className="min-w-0 lg:flex-1">
          {crumb && <div className="text-[14px] text-muted">{crumb}</div>}
          <h1 className="mt-0.5 text-[24px] md:text-[28px]">{title}</h1>
          {intro && <div className="mt-1 text-sm text-muted">{intro}</div>}
        </div>
        {(actions || search) && <div className="flex flex-wrap items-center gap-2">{search && <TopBar />}{actions}</div>}
      </header>
      {children}
    </div>
  )
}

export function Stat({ label, value, sub, tone, subTone }: { label: string; value: ReactNode; sub?: ReactNode; tone?: 'navy' | 'orange'; subTone?: 'ok' }) {
  const cls = tone === 'navy' ? 'card-navy' : tone === 'orange' ? 'card-orange' : 'card'
  return (
    <div className={`${cls} relative p-5 md:p-[22px]`}>
      {tone === 'navy' && <img src="/mark-mono.svg" alt="" className="pointer-events-none absolute -right-8 -bottom-8 h-[150px] w-[150px] opacity-10" />}
      <div className={`text-xs font-semibold tracking-[.08em] uppercase ${tone ? 'opacity-85' : 'text-faint'}`}>{label}</div>
      <div className={`mt-2 font-bold tabular-nums ${tone === 'navy' ? 'text-[28px] md:text-[34px]' : 'text-[26px] md:text-[30px]'}`}>{value}</div>
      {sub && <div className={`text-[14px] ${tone ? 'opacity-90' : subTone === 'ok' ? 'text-ok' : 'text-muted'}`}>{sub}</div>}
    </div>
  )
}

export function Tabs({ tabs, value, onChange }: { tabs: { value: string; label: ReactNode }[]; value: string; onChange: (v: string) => void }) {
  return (
    <div className="seg max-w-full overflow-x-auto" role="tablist">
      {tabs.map((t) => (
        <button key={t.value} role="tab" aria-selected={value === t.value} onClick={() => onChange(t.value)} className="whitespace-nowrap">
          {t.label}
        </button>
      ))}
    </div>
  )
}

/** Filtres en pastilles (maquettes Journal, Commandes). */
export function Pills({ options, value, onChange }: { options: [string, ReactNode][]; value: string; onChange: (v: string) => void }) {
  return (
    <div className="flex flex-wrap gap-2 text-[14px]">
      {options.map(([v, l]) => (
        <button key={v} onClick={() => onChange(v)} aria-pressed={value === v}
          className={`rounded-full px-3.5 py-2 ${value === v ? 'bg-ink font-semibold text-white' : 'bg-[var(--card)]'}`}>{l}</button>
      ))}
    </div>
  )
}

export function Panel({ title, action, children, className = '' }: { title?: ReactNode; action?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={`card min-w-0 p-5 md:p-[22px] ${className}`}>
      {(title || action) && <div className="mb-3 flex flex-wrap items-center justify-between gap-3"><h2 className="text-[15px] font-semibold">{title}</h2>{action}</div>}
      {children}
    </section>
  )
}

export function Drawer({ open, onClose, title, children, wide = false }: { open: boolean; onClose: () => void; title: string; children: ReactNode; wide?: boolean }) {
  useEffect(() => {
    if (!open) return
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', k)
    return () => window.removeEventListener('keydown', k)
  }, [open, onClose])
  if (!open) return null
  return (
    <div className="fixed inset-0 z-[60] flex justify-end" role="dialog" aria-modal="true" aria-label={title}>
      <button className="absolute inset-0 bg-ink/40" onClick={onClose} aria-label="Fermer" />
      <div className={`relative flex h-full w-full flex-col bg-[var(--bg)] shadow-2xl ${wide ? 'max-w-3xl' : 'max-w-xl'}`}>
        <div className="flex items-center gap-3 border-b border-line px-6 py-4">
          <h2 className="flex-1 text-lg">{title}</h2>
          <button onClick={onClose} className="rounded-full px-3 py-1 text-xl hover:bg-mist" aria-label="Fermer">×</button>
        </div>
        <div className="flex-1 overflow-y-auto p-6">{children}</div>
      </div>
    </div>
  )
}

export function Confirm({ text, onConfirm, children, danger = false }: { text: string; onConfirm: () => void; children: ReactNode; danger?: boolean }) {
  const [ask, setAsk] = useState(false)
  if (!ask) return <span onClick={() => setAsk(true)}>{children}</span>
  return (
    <span className="inline-flex items-center gap-2 rounded-full bg-mist px-3 py-1 text-sm">
      {text}
      <button className={`font-semibold ${danger ? 'text-danger' : 'text-blue'}`} onClick={() => { setAsk(false); onConfirm() }}>Oui</button>
      <button className="text-muted" onClick={() => setAsk(false)}>Non</button>
    </span>
  )
}

/** Liste paginée avec recherche et filtres synchronisés dans l'URL. */
export function useList(base: string, extra: Record<string, string> = {}) {
  const [params, setParams] = useSearchParams()
  const q = new URLSearchParams(params)
  Object.entries(extra).forEach(([k, v]) => v && q.set(k, v))
  const search = q.get('q') ?? ''
  if (search) q.set('search', search)
  q.delete('q')
  const url = `${base}${base.includes('?') ? '&' : '?'}${q.toString()}`
  const res = useApi(url)
  const setParam = (k: string, v: string) => {
    const p = new URLSearchParams(params)
    if (v) p.set(k, v); else p.delete(k)
    if (k !== 'page') p.delete('page')
    setParams(p, { replace: true })
  }
  return { ...res, params, setParam, search }
}

export function ListToolbar({ list, placeholder = 'Rechercher…', children }: { list: ReturnType<typeof useList>; placeholder?: string; children?: ReactNode }) {
  const [v, setV] = useState(list.search)
  return (
    <div className="flex flex-wrap items-center gap-2">
      <form onSubmit={(e) => { e.preventDefault(); list.setParam('q', v) }} className="min-w-[220px] flex-1">
        <label className="sr-only" htmlFor="list-q">Rechercher</label>
        <input id="list-q" className="input" placeholder={placeholder} value={v} onChange={(e) => setV(e.target.value)} />
      </form>
      {children}
    </div>
  )
}

export function FilterSelect({ list, name, options, label }: { list: ReturnType<typeof useList>; name: string; options: [string, string][]; label: string }) {
  return (
    <select className="input !w-auto" aria-label={label} value={list.params.get(name) ?? ''} onChange={(e) => list.setParam(name, e.target.value)}>
      <option value="">{label}</option>
      {options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
    </select>
  )
}

export function Pager({ list }: { list: ReturnType<typeof useList> }) {
  const d = list.data
  if (!d || (!d.next && !d.previous)) return null
  const page = Number(list.params.get('page') || 1)
  return (
    <div className="flex items-center gap-3 text-sm">
      <button className="btn btn-ghost btn-sm" disabled={!d.previous} onClick={() => list.setParam('page', String(page - 1))}>Précédent</button>
      <span className="text-muted">Page {page} · {d.count} résultat(s)</span>
      <button className="btn btn-ghost btn-sm" disabled={!d.next} onClick={() => list.setParam('page', String(page + 1))}>Suivant</button>
    </div>
  )
}

export function TableWrap({ loading, error, empty, children }: { loading: boolean; error?: unknown; empty?: boolean; children: ReactNode }) {
  if (loading) return <Spinner />
  if (error) return <ErrorNote error={error} />
  if (empty) return <p className="card p-8 text-muted">Aucun élément pour le moment.</p>
  return <div className="card overflow-x-auto px-2 py-1 md:px-3">{children}</div>
}

/** État de formulaire d'édition avec erreurs par champ venant de DRF.
 * L'état initial n'est lu qu'une fois : remonter le composant (prop `key`) pour le réinitialiser. */
export function useEditor<T extends Record<string, any>>(initial: T) {
  const [v, setV] = useState<T>(initial)
  const [err, setErr] = useState<ApiError | null>(null)
  const [busy, setBusy] = useState(false)
  const set = (k: keyof T, val: unknown) => setV((s) => ({ ...s, [k]: val }))
  const run = async (fn: () => Promise<unknown>) => {
    setBusy(true); setErr(null)
    try { return await fn() } catch (e) { setErr(e as ApiError); throw e } finally { setBusy(false) }
  }
  const fe = (k: string) => err?.field?.(k)
  // Modifications non enregistrées : comparaison avec la dernière version enregistrée.
  const [base, setBase] = useState(() => JSON.stringify(initial))
  const dirty = JSON.stringify(v) !== base
  const markSaved = (next: T = v) => { setBase(JSON.stringify(next)); setV(next) }
  const reset = () => { setV(JSON.parse(base)); setErr(null) }
  return { v, set, setV, err, fe, busy, run, dirty, markSaved, reset }
}

/** Convertit un objet en FormData (envoi de fichiers). */
export function toFormData(obj: Record<string, any>) {
  const fd = new FormData()
  Object.entries(obj).forEach(([k, val]) => {
    if (val === undefined) return
    if (val instanceof File) fd.append(k, val)
    else if (val === null) fd.append(k, '')
    else if (Array.isArray(val)) val.forEach((x) => fd.append(k, String(x)))
    else if (typeof val === 'object') fd.append(k, JSON.stringify(val))
    else fd.append(k, String(val))
  })
  return fd
}

export function StatusChip({ status, label }: { status: string; label: string }) {
  const tone: Record<string, string> = {
    paid: 'chip-ok', approved: 'chip-ok', confirmed: 'chip-ok', published: 'chip-ok', open: 'chip-ok',
    pending: 'chip-warn', pending_payment: 'chip-warn', draft: '', preorder: 'chip-blue', waitlist: 'chip-blue', upcoming: 'chip-blue',
    failed: 'chip-danger', rejected: 'chip-danger', cancelled: 'chip-danger', refunded: 'chip-blue', full: 'chip-warn', done: '',
    archived: '',
  }
  return <span className={`chip ${tone[status] ?? ''}`}>{label}</span>
}

/** Courbe en aire (maquette 15a) avec le point le plus haut mis en avant. */


// ---------------------------------------------------------------------------
// Champs de formulaire du Studio (remplacent les contrôles natifs du navigateur)
// ---------------------------------------------------------------------------

/** Choix exclusif présenté en cartes cliquables (icône + libellé), au clavier comme à la souris. */
export function ChoiceCards({ options, value, onChange, label, cols = 'grid-cols-2 sm:grid-cols-3 xl:grid-cols-5' }: {
  options: { value: string; label: string; icon: string; hint?: string }[]; value: string; onChange: (v: string) => void; label: string; cols?: string
}) {
  return (
    <div role="radiogroup" aria-label={label} className={`grid gap-2.5 ${cols}`}>
      {options.map((o) => {
        const on = o.value === value
        return (
          <button key={o.value} type="button" role="radio" aria-checked={on} onClick={() => onChange(o.value)}
            className={`group relative flex flex-col items-start gap-2 rounded-2xl border-[1.5px] p-3.5 text-left transition ${on ? 'border-blue bg-blue-tint/60 shadow-[0_8px_20px_-12px_rgba(21,96,220,.6)]' : 'border-line bg-[var(--card)] hover:border-[#cdd2db]'}`}>
            <span className={`grid h-9 w-9 place-items-center rounded-xl text-[17px] transition ${on ? 'bg-blue text-white' : 'bg-paper text-muted group-hover:text-blue'}`}><Icon name={o.icon} /></span>
            <span className={`text-[14px] leading-tight font-semibold ${on ? 'text-blue' : ''}`}>{o.label}</span>
            {o.hint && <span className="text-[12px] leading-snug text-muted">{o.hint}</span>}
            {on && <Icon name="check-circle" className="absolute top-3 right-3 text-blue" />}
          </button>
        )
      })}
    </div>
  )
}

/** Dépôt d'image : glisser-déposer ou clic, aperçu immédiat, remplacer / retirer. */
export function ImageDrop({ url, file, onFile, onClear, hint, aspect = 'aspect-[16/9]', busy = false, label = 'Ajouter une image' }: {
  url?: string | null; file?: File | null; onFile: (f: File) => void; onClear?: () => void; hint?: string; aspect?: string; busy?: boolean; label?: string
}) {
  const input = useRef<HTMLInputElement>(null)
  const [over, setOver] = useState(false)
  const preview = useMemo(() => (file ? URL.createObjectURL(file) : url || ''), [file, url])
  useEffect(() => () => { if (file && preview) URL.revokeObjectURL(preview) }, [file, preview])
  const pick = (f?: File | null) => { if (f && f.type.startsWith('image/')) onFile(f) }
  const open = () => input.current?.click()
  return (
    <div className="grid gap-2">
      <div
        onDragOver={(e) => { e.preventDefault(); setOver(true) }} onDragLeave={() => setOver(false)}
        onDrop={(e) => { e.preventDefault(); setOver(false); pick(e.dataTransfer.files?.[0]) }}
        className={`group relative overflow-hidden rounded-2xl border-[1.5px] border-dashed transition ${aspect} ${over ? 'border-blue bg-blue-tint' : preview ? 'border-transparent' : 'border-[#cdd2db] bg-paper hover:border-blue hover:bg-blue-tint/50'}`}>
        {preview ? (
          <>
            <img src={preview} alt="" className="absolute inset-0 h-full w-full object-cover" />
            <div className="absolute inset-0 flex items-end justify-end gap-2 bg-gradient-to-t from-black/55 via-black/0 to-black/0 p-3 opacity-100 transition md:opacity-0 md:group-hover:opacity-100 md:focus-within:opacity-100">
              <button type="button" onClick={open} className="btn btn-sm bg-white text-ink"><Icon name="rotate-right" /> Remplacer</button>
              {onClear && <button type="button" onClick={onClear} className="btn btn-sm bg-white text-danger" aria-label="Retirer l'image"><Icon name="trash" /></button>}
            </div>
          </>
        ) : (
          <button type="button" onClick={open} className="absolute inset-0 flex flex-col items-center justify-center gap-2 px-4 text-center">
            <span className="grid h-11 w-11 place-items-center rounded-2xl bg-[var(--card)] text-xl text-blue shadow-sm"><Icon name="cloud-upload" /></span>
            <span className="text-[14px] font-semibold">{label}</span>
            <span className="text-[12.5px] text-muted">Glissez-la ici ou cliquez pour choisir</span>
          </button>
        )}
        {busy && <div className="absolute inset-0 grid place-items-center bg-white/70"><Spinner /></div>}
      </div>
      {hint && <small className="text-[12.5px] text-muted">{hint}</small>}
      <input ref={input} type="file" accept="image/*" className="sr-only" tabIndex={-1} onChange={(e) => { pick(e.target.files?.[0]); e.target.value = '' }} />
    </div>
  )
}

/** Étiquettes saisies une à une (Entrée ou virgule), affichées en pastilles. Valeur : texte séparé par des virgules. */
export function TagInput({ value, onChange, placeholder = 'Ajouter une étiquette…', label }: { value: string; onChange: (v: string) => void; placeholder?: string; label: string }) {
  const tags = value.split(',').map((t) => t.trim()).filter(Boolean)
  const [draft, setDraft] = useState('')
  const commit = (raw: string) => {
    const t = raw.trim().replace(/,+$/, '')
    if (t && !tags.some((x) => x.toLowerCase() === t.toLowerCase())) onChange([...tags, t].join(', '))
    setDraft('')
  }
  return (
    <div className="input flex !min-h-[50px] flex-wrap items-center gap-1.5 !py-2 focus-within:border-blue focus-within:shadow-[0_0_0_4px_rgba(21,96,220,.14)]">
      {tags.map((t) => (
        <span key={t} className="inline-flex items-center gap-1 rounded-lg bg-blue-tint py-1 pr-1 pl-2.5 text-[13px] font-medium text-blue">
          {t}
          <button type="button" className="grid h-5 w-5 place-items-center rounded-md hover:bg-white/70" aria-label={`Retirer ${t}`} onClick={() => onChange(tags.filter((x) => x !== t).join(', '))}><Icon name="cross-small" /></button>
        </span>
      ))}
      <input aria-label={label} value={draft} placeholder={tags.length ? '' : placeholder} className="min-w-[8rem] flex-1 bg-transparent py-1 outline-none placeholder:text-[#a3a8b3]"
        onChange={(e) => (e.target.value.endsWith(',') ? commit(e.target.value) : setDraft(e.target.value))}
        onKeyDown={(e) => {
          if (e.key === 'Enter') { e.preventDefault(); commit(draft) }
          else if (e.key === 'Backspace' && !draft && tags.length) onChange(tags.slice(0, -1).join(', '))
        }}
        onBlur={() => draft && commit(draft)} />
    </div>
  )
}

/** Interrupteur avec libellé et explication, pour les options oui / non. */
export function ToggleRow({ label, hint, checked, onChange }: { label: string; hint?: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <div className="flex items-start justify-between gap-4 py-2.5">
      <span className="min-w-0"><span className="block text-[14px] font-medium">{label}</span>{hint && <span className="mt-0.5 block text-[12.5px] leading-snug text-muted">{hint}</span>}</span>
      <button type="button" role="switch" aria-checked={checked} aria-label={label} className="toggle mt-0.5" onClick={() => onChange(!checked)} />
    </div>
  )
}

/** Bloc de la colonne latérale d'un formulaire : titre avec icône, contenu regroupé. */
export function SideSection({ title, icon, children, action }: { title: string; icon: string; children: ReactNode; action?: ReactNode }) {
  return (
    <section className="card p-5">
      <div className="mb-3.5 flex items-center justify-between gap-2">
        <h2 className="flex items-center gap-2.5 text-[14.5px] font-semibold"><span className="grid h-7 w-7 place-items-center rounded-lg bg-blue-tint text-[13px] text-blue"><Icon name={icon} /></span>{title}</h2>
        {action}
      </div>
      <div className="grid gap-3.5">{children}</div>
    </section>
  )
}

/** Compteur de caractères discret, orange à l'approche de la limite. */
export function Counter({ value, max }: { value: string; max: number }) {
  const n = value?.length ?? 0
  return <span className={`text-[12px] tabular-nums ${n > max * 0.9 ? 'text-orange' : 'text-faint'}`}>{n} / {max}</span>
}

/** Champ avec unité collée (FCFA, €, %, https://), comme dans les CMS de vente. */
export function Affix({ before, after, children }: { before?: ReactNode; after?: ReactNode; children: ReactNode }) {
  return <span className="affix">{before && <span className="unit">{before}</span>}{children}{after && <span className="unit">{after}</span>}</span>
}

const SWATCHES = ['#7A4A1F', '#1B2D4F', '#9C3B1E', '#2F68B7', '#0E0F13', '#FF6B29', '#15803D', '#6D28D9']

/** Couleur : pastilles proposées, pipette du système et code hexadécimal modifiable. */
export function ColorField({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const [txt, setTxt] = useState(value)
  useEffect(() => setTxt(value), [value])
  return (
    <div className="grid gap-2.5">
      <div className="flex flex-wrap gap-2">
        {SWATCHES.map((c) => (
          <button key={c} type="button" onClick={() => onChange(c)} aria-label={`Couleur ${c}`} aria-pressed={value.toLowerCase() === c.toLowerCase()}
            className={`h-8 w-8 rounded-full ring-offset-2 transition ${value.toLowerCase() === c.toLowerCase() ? 'ring-2 ring-blue' : 'ring-1 ring-black/10 hover:scale-110'}`} style={{ background: c }} />
        ))}
      </div>
      <div className="affix">
        <label className="unit cursor-pointer !px-2" title="Choisir une couleur">
          <span className="block h-7 w-7 rounded-lg ring-1 ring-black/10" style={{ background: value }} />
          <input type="color" className="sr-only" value={value} onChange={(e) => onChange(e.target.value)} />
        </label>
        <input className="input font-mono uppercase" value={txt} maxLength={7} aria-label="Code couleur"
          onChange={(e) => { setTxt(e.target.value); if (/^#[0-9a-f]{6}$/i.test(e.target.value)) onChange(e.target.value) }} />
      </div>
    </div>
  )
}

/** Section de formulaire : titre et explication à gauche, champs à droite sur grand écran (style Shopify). */
export function FormSection({ title, desc, children, aside = true }: { title: string; desc?: ReactNode; children: ReactNode; aside?: boolean }) {
  return (
    <section className={`grid gap-4 ${aside ? '2xl:grid-cols-[240px_minmax(0,1fr)] 2xl:gap-8' : ''}`}>
      <div>
        <h2 className="text-[16px] font-semibold">{title}</h2>
        {desc && <p className="mt-1 text-[13.5px] leading-relaxed text-muted">{desc}</p>}
      </div>
      <div className="card grid gap-5 p-5 md:p-6">{children}</div>
    </section>
  )
}

/** Barre d'enregistrement collée en bas : visible dès qu'il y a des modifications, comme sur Shopify ou WordPress. */
export function SaveBar({ dirty, busy, onSave, onReset, label = 'Enregistrer' }: { dirty: boolean; busy: boolean; onSave: () => void; onReset?: () => void; label?: string }) {
  return (
    <div className={`sticky bottom-20 z-20 mt-2 flex flex-wrap items-center justify-between gap-3 rounded-2xl px-5 py-3.5 shadow-[0_20px_40px_-18px_rgba(4,28,92,.55)] transition lg:bottom-4 ${dirty ? 'bg-ink text-white' : 'bg-[var(--card)] ring-1 ring-line'}`}>
      <span className="flex items-center gap-2 text-[14px]">
        {dirty ? <><span className="h-2 w-2 rounded-full bg-orange" /> Modifications non enregistrées</> : <><Icon name="check-circle" className="text-ok" /> Tout est enregistré</>}
      </span>
      <span className="flex gap-2">
        {dirty && onReset && <button type="button" className="btn btn-sm border border-white/25 text-white hover:bg-white/10" onClick={onReset} disabled={busy}>Annuler</button>}
        <button type="button" className="btn btn-primary btn-sm" onClick={onSave} disabled={busy || !dirty}>{busy ? 'Enregistrement…' : label}</button>
      </span>
    </div>
  )
}
