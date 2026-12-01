import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Icon, initials } from '../components/ui'
import { get } from '../lib/api'

type Online = { count: number; today: number; window_minutes: number; readers: { id: number; name: string; email: string; city: string; device: string; last_seen_at: string; since: string; activity: { kind: string; label: string; detail: string } }[] }

/** Lecteurs actifs ces 5 dernières minutes, rafraîchi toutes les 30 secondes. */
export function useOnline() {
  const [data, setData] = useState<Online | null>(null)
  const [denied, setDenied] = useState(false)
  useEffect(() => {
    let alive = true
    let t: ReturnType<typeof setInterval>
    const load = () => get<Online>('/api/backoffice/online/').then((d) => alive && setData(d)).catch((e) => { if (e?.status === 403) { setDenied(true); clearInterval(t) } })
    load()
    t = setInterval(load, 30_000)
    return () => { alive = false; clearInterval(t) }
  }, [])
  return { data, denied }
}

const ago = (iso: string) => {
  const s = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 1000))
  return s < 60 ? "à l'instant" : `il y a ${Math.round(s / 60)} min`
}
const duration = (iso: string) => {
  const m = Math.round((Date.now() - new Date(iso).getTime()) / 60000)
  return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')}`
}

export function LiveDot() {
  return <span className="relative inline-flex h-2.5 w-2.5"><span className="absolute inset-0 animate-ping rounded-full bg-[#22C55E] opacity-60" /><span className="relative h-2.5 w-2.5 rounded-full bg-[#22C55E]" /></span>
}

/** Liste des lecteurs en ligne : qui, sur quel appareil, et ce qu'il fait (lecture en cours ou page du site). */
export function OnlineList({ data, limit, compact = false }: { data: Online | null; limit?: number; compact?: boolean }) {
  if (!data) return <p className="text-sm text-muted">Chargement…</p>
  const rows = limit ? data.readers.slice(0, limit) : data.readers
  if (!rows.length) return <p className="rounded-xl bg-paper p-4 text-[13.5px] text-muted">Aucun lecteur en ligne en ce moment. {data.today > 0 && <>{data.today} lecteur{data.today > 1 ? 's' : ''} sont venus aujourd'hui.</>}</p>
  return (
    <ul className="divide-y divide-line">
      {rows.map((r) => (
        <li key={r.id}>
          <Link to={`/admin/utilisateurs/${r.id}`} className="flex items-center gap-3.5 py-3 hover:bg-paper/60">
            <span className="relative shrink-0">
              <span className="grid h-10 w-10 place-items-center rounded-full bg-blue-tint text-[13px] font-bold text-blue">{initials(r.name)}</span>
              <span className="absolute -right-0.5 -bottom-0.5 h-3 w-3 rounded-full border-2 border-[var(--card)] bg-[#22C55E]" />
            </span>
            <span className="min-w-0 flex-1">
              <b className="block truncate text-[14px]">{r.name}</b>
              <span className={`flex items-center gap-1.5 truncate text-[12.5px] ${r.activity.kind === 'reading' ? 'text-blue' : 'text-muted'}`}>
                <Icon name={r.activity.kind === 'reading' ? 'book-open-reader' : 'globe'} />
                <span className="truncate">{r.activity.label}{r.activity.kind === 'reading' && <span className="text-muted"> · {r.activity.detail}</span>}</span>
              </span>
            </span>
            {!compact && <span className="hidden shrink-0 text-right text-[12.5px] text-muted sm:block"><span className="block">{r.device || 'Appareil inconnu'}{r.city ? ` · ${r.city}` : ''}</span><span>connecté depuis {duration(r.since)}</span></span>}
            <span className="shrink-0 text-[12px] text-faint">{ago(r.last_seen_at)}</span>
          </Link>
        </li>
      ))}
    </ul>
  )
}
