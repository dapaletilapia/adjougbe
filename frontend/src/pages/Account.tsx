import { useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { Link, Navigate, Route, Routes, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { ClientShell } from '../components/ClientShell'
import { Empty, ErrorNote, Field, Icon, Spinner, WorkCover } from '../components/ui'
import { del, download, patch, post } from '../lib/api'
import { useAuth } from '../lib/auth'
import { dateTime, downloadIcs, fcfa, shortDate } from '../lib/format'
import { useApi, useTitle } from '../lib/hooks'
import { useToast } from '../lib/toast'
import { PaymentPicker } from './Cart'

const PREFS = [
  { value: 'leadership', label: 'Leadership', icon: 'crown' }, { value: 'resilience', label: 'Résilience', icon: 'heart' },
  { value: 'ecriture', label: 'Écriture', icon: 'pencil-paintbrush' }, { value: 'entraide', label: 'Entraide', icon: 'hand-holding-heart' },
  { value: 'papos', label: 'Papos de Tiékar', icon: 'comment-alt' }, { value: 'formations', label: 'Formations', icon: 'graduation-cap' }, { value: 'evenements', label: 'Dédicaces et événements', icon: 'calendar-star' },
]

/** En-tête de carte du profil : icône, titre et une ligne d'explication. */
function CardHead({ icon, title, sub, light = false, right }: { icon: string; title: string; sub?: string; light?: boolean; right?: ReactNode }) {
  return (
    <div className="flex items-start gap-3.5">
      <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl text-[17px] ${light ? 'bg-white/15 text-white' : 'bg-blue-tint text-blue'}`}><Icon name={icon} /></span>
      <div className="min-w-0 flex-1"><h2 className="text-[17px] leading-tight">{title}</h2>{sub && <p className={`mt-1 text-[13.5px] leading-snug ${light ? 'text-white/75' : 'text-muted'}`}>{sub}</p>}</div>
      {right}
    </div>
  )
}

/** Ligne d'action (sécurité) : icône, libellé, explication, chevron. */
function ActionRow({ icon, title, sub, onClick, open, danger = false }: { icon: string; title: string; sub: string; onClick: () => void; open?: boolean; danger?: boolean }) {
  return (
    <button type="button" onClick={onClick} aria-expanded={open} className={`group flex w-full items-center gap-3.5 rounded-xl border-[1.5px] px-4 py-3.5 text-left transition ${danger ? 'border-[#FBD5C2] hover:bg-orange-tint/40' : 'border-line hover:border-[#cdd2db] hover:bg-paper'}`}>
      <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-lg ${danger ? 'bg-orange-tint text-[#C2410C]' : 'bg-paper text-ink-soft group-hover:bg-white'}`}><Icon name={icon} /></span>
      <span className="min-w-0 flex-1"><b className={`block text-[14.5px] ${danger ? 'text-[#C2410C]' : ''}`}>{title}</b><span className="block text-[12.5px] text-muted">{sub}</span></span>
      <Icon name="angle-small-right" className={`text-lg text-faint transition-transform ${open ? 'rotate-90' : ''}`} />
    </button>
  )
}

export default function Account() {
  useTitle('Mon compte')
  const loc = useLocation()
  const titles: Record<string, string> = { '/compte': 'Profil et préférences', '/compte/commandes': 'Mes commandes', '/compte/formations': 'Mes formations' }
  return (
    <ClientShell>
      <h1 className="mb-6 text-[28px] md:text-[30px]">{titles[loc.pathname.replace(/\/$/, '')] ?? 'Mon compte'}</h1>
      <Routes>
        <Route index element={<Profile />} />
        <Route path="commandes" element={<Orders />} />
        <Route path="formations" element={<MyTrainings />} />
        <Route path="securite" element={<Navigate to="/compte#appareils" replace />} />
      </Routes>
    </ClientShell>
  )
}

/** Profil, préférences, appareils, sécurité et données (maquette 13i). */
function Profile() {
  const { user, setUser, logout } = useAuth()
  const toast = useToast()
  const nav = useNavigate()
  const [params] = useSearchParams()
  const [f, setF] = useState({ ...user! })
  const [error, setError] = useState<unknown>(null)
  const devices = useApi<any[]>('/api/auth/devices/')
  const loc = useLocation()
  useEffect(() => { if (loc.hash && devices.data) document.querySelector(loc.hash)?.scrollIntoView({ behavior: 'smooth' }) }, [loc.hash, devices.data])
  const [pwOpen, setPwOpen] = useState(false)
  const [pw, setPw] = useState({ current_password: '', new_password: '' })
  const [pwErr, setPwErr] = useState<unknown>(null)
  const [delOpen, setDelOpen] = useState(false)
  const [delPw, setDelPw] = useState('')
  const [delReason, setDelReason] = useState('')
  const [delErr, setDelErr] = useState<unknown>(null)
  if (!user) return null
  const set = (k: string, v: unknown) => setF((s) => ({ ...s, [k]: v }))
  const save = async (body: Record<string, unknown>, msg = 'Profil enregistré.') => {
    try { const r = await patch('/api/auth/profile/', body); setUser(r.user); toast(msg) } catch (err) { setError(err) }
  }
  const submitInfo = (e: FormEvent) => {
    e.preventDefault()
    save({ full_name: f.full_name, phone: f.phone, country: f.country, city: f.city, birth_date: f.birth_date || null })
  }
  const togglePref = (v: string) => {
    const next = f.preferences.includes(v) ? f.preferences.filter((x) => x !== v) : [...f.preferences, v]
    set('preferences', next)
    save({ preferences: next }, 'Centres d’intérêt mis à jour.')
  }

  const dirty = (['full_name', 'phone', 'city', 'birth_date'] as const).some((k) => (f as any)[k] !== (user as any)[k])
  const nDev = devices.data?.length ?? 0
  return (
    <div className="grid gap-5">
      {params.get('bienvenue') && <p className="flex items-center gap-3 rounded-2xl bg-[#DCFCE7] px-5 py-4 text-ok-dark"><Icon name="check-circle" /> Bienvenue ! Votre compte est créé.</p>}
      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
        <form onSubmit={submitInfo} className="card grid min-w-0 grid-cols-[minmax(0,1fr)] gap-5 p-6 md:p-7">
          <CardHead icon="user" title="Informations personnelles" sub="Votre nom figure sur vos reçus et en filigrane dans vos livres." />
          <div className="grid items-start gap-4 sm:grid-cols-2 [&>*]:min-w-0">
            <Field label="Nom complet"><span className="input-icon"><Icon name="user" /><input className="input" autoComplete="name" value={f.full_name} onChange={(e) => set('full_name', e.target.value)} /></span></Field>
            <Field label="Ville"><span className="input-icon"><Icon name="marker" /><input className="input" autoComplete="address-level2" value={f.city} onChange={(e) => set('city', e.target.value)} /></span></Field>
            <div className="field min-w-0 sm:col-span-2">
              <span>Adresse e-mail</span>
              <div className="flex min-h-[50px] items-center gap-3 rounded-xl bg-paper px-4">
                <Icon name="envelope" className="text-faint" />
                <span className="min-w-0 flex-1 truncate">{user.email}</span>
                {user.email_verified ? <span className="chip chip-ok shrink-0"><Icon name="check-circle" /> Vérifiée</span>
                  : <button type="button" className="btn btn-sm shrink-0 bg-orange-tint text-orange-dark" onClick={async () => { await post('/api/auth/resend-verification/'); toast('Lien de vérification envoyé.') }}>Vérifier l'adresse</button>}
              </div>
            </div>
            <Field label="Téléphone"><span className="input-icon"><Icon name="phone-call" /><input className="input" type="tel" autoComplete="tel" value={f.phone} onChange={(e) => set('phone', e.target.value)} placeholder="+225 07 00 00 00 00" /></span></Field>
            <Field label="Date de naissance" hint="Pour une petite surprise le jour J."><span className="input-icon"><Icon name="cake-birthday" /><input className="input" type="date" value={f.birth_date ?? ''} onChange={(e) => set('birth_date', e.target.value)} /></span></Field>
          </div>
          <ErrorNote error={error} />
          <div className="flex items-center justify-end gap-3 border-t border-line pt-5">
            {dirty && <span className="text-[13px] text-muted">Modifications non enregistrées</span>}
            <button className="btn btn-blue" disabled={!dirty}>Enregistrer</button>
          </div>
        </form>

        <div className="grid gap-5">
          <section className="card grid gap-5 p-6 md:p-7">
            <CardHead icon="sparkles" title="Mes centres d'intérêt" sub="Nous mettons en avant ce qui vous parle. Touchez pour choisir."
              right={<span className="chip shrink-0">{f.preferences.length} choisi{f.preferences.length > 1 ? 's' : ''}</span>} />
            <div className="grid grid-cols-2 gap-2.5">
              {PREFS.map((p) => {
                const on = f.preferences.includes(p.value)
                return (
                  <button key={p.value} type="button" aria-pressed={on} onClick={() => togglePref(p.value)}
                    className={`flex items-center gap-2.5 rounded-xl border-[1.5px] px-3 py-2.5 text-left text-[14px] font-medium transition ${on ? 'border-blue bg-blue-tint/60 text-blue' : 'border-line hover:border-[#cdd2db]'} ${p.value === 'evenements' ? 'col-span-2' : ''}`}>
                    <span className={`grid h-8 w-8 shrink-0 place-items-center rounded-lg ${on ? 'bg-blue text-white' : 'bg-paper text-muted'}`}><Icon name={on ? 'check' : p.icon} /></span>
                    {p.label}
                  </button>
                )
              })}
            </div>
            {/* Newsletter retirée du site : seuls les abonnés existants gardent de quoi se désinscrire. */}
            {user.newsletter_consent && (
              <div className="flex items-center justify-between gap-3 rounded-xl bg-paper p-3.5">
                <span><b className="block text-sm">Punchline du jour par e-mail</b><span className="text-xs text-muted">Abonnement actif · désinscription en un clic</span></span>
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => save({ newsletter_consent: false }, 'Désinscription enregistrée.')}>Se désinscrire</button>
              </div>
            )}
          </section>

          <section id="appareils" className="hero-grad relative grid gap-4 overflow-hidden rounded-[22px] p-6 text-white shadow-[0_30px_60px_-30px_rgba(4,28,92,.7)] md:p-7">
            <span className="pointer-events-none absolute inset-0 opacity-[.06]" style={{ backgroundImage: 'url(/mark-mono.svg)', backgroundSize: '72px 72px' }} />
            <div className="relative"><CardHead light icon="laptop" title="Appareils connectés" sub="Vos livres sont lisibles sur deux appareils au plus."
              right={<span className="shrink-0 rounded-full bg-white/15 px-3 py-1 text-[13px] font-semibold tabular-nums">{nDev > 2 ? `${nDev} appareils` : `${nDev} / 2`}</span>} /></div>
            <div className="relative h-1.5 overflow-hidden rounded-full bg-white/15"><span className="block h-full rounded-full bg-white transition-all" style={{ width: `${Math.min(100, nDev * 50)}%` }} /></div>
            {devices.loading ? <Spinner /> : devices.data?.map((d) => (
              <div key={d.id} className="relative flex items-center gap-3.5 rounded-2xl border border-white/15 bg-white/10 p-3.5 backdrop-blur-sm">
                <span className="grid h-11 w-11 place-items-center rounded-xl bg-white text-lg text-blue-dark"><Icon name={/iPhone|Android|iPad/.test(d.label) ? 'mobile-notch' : 'laptop'} /></span>
                <div className="min-w-0 flex-1"><b className="block truncate text-[14.5px]">{d.label}</b><span className="text-[13px] text-white/75">{d.current ? 'Cet appareil · actif maintenant' : `Vu le ${dateTime(d.last_seen_at)}`}</span></div>
                {d.current ? <span className="flex items-center gap-1.5 text-[12.5px] font-semibold text-[#BBF7D0]"><span className="h-2 w-2 rounded-full bg-[#4ADE80] shadow-[0_0_0_4px_rgba(74,222,128,.25)]" />En ligne</span>
                  : <button className="shrink-0 rounded-full border border-white/45 px-4 py-2 text-[14px] font-semibold text-white transition-colors hover:bg-white/15" onClick={async () => { await del(`/api/auth/devices/${d.id}/`); devices.reload() }}>Déconnecter</button>}
              </div>
            ))}
            <p className="relative flex items-center gap-2 text-[13px] text-white/75"><Icon name="info" /> Un 3ᵉ appareil ferme automatiquement la session la plus ancienne.</p>
          </section>
        </div>

        <section className="card grid gap-3 p-6 md:p-7 xl:col-span-2">
          <CardHead icon="shield-check" title="Sécurité et données" sub="Votre mot de passe, vos données personnelles et votre compte." />
          <div className="mt-2 grid gap-3 lg:grid-cols-3">
            <ActionRow icon="key" title="Modifier mon mot de passe" sub="Recommandé tous les six mois" open={pwOpen} onClick={() => { setPwOpen(!pwOpen); setDelOpen(false) }} />
            <ActionRow icon="download" title="Exporter mes données" sub="Un fichier avec tout ce que nous savons de vous" onClick={() => download('/api/auth/export/', 'mes-donnees-adjougbe.json')} />
            {!user.deletion_requested_at && <ActionRow danger icon="trash" title="Supprimer mon compte" sub="Demande traitée sous 30 jours" open={delOpen} onClick={() => { setDelOpen(!delOpen); setPwOpen(false) }} />}
          </div>
          {pwOpen && (
            <form className="grid gap-4 rounded-2xl bg-paper p-5 sm:grid-cols-2" onSubmit={async (e) => {
              e.preventDefault()
              try { await post('/api/auth/password/', pw); toast('Mot de passe modifié.'); setPw({ current_password: '', new_password: '' }); setPwOpen(false) } catch (err) { setPwErr(err) }
            }}>
              <Field label="Mot de passe actuel"><input className="input" type="password" autoComplete="current-password" value={pw.current_password} onChange={(e) => setPw({ ...pw, current_password: e.target.value })} /></Field>
              <Field label="Nouveau mot de passe" hint="8 caractères au moins."><input className="input" type="password" autoComplete="new-password" value={pw.new_password} onChange={(e) => setPw({ ...pw, new_password: e.target.value })} /></Field>
              <div className="sm:col-span-2"><ErrorNote error={pwErr} /></div>
              <div className="flex gap-2 sm:col-span-2"><button className="btn btn-blue btn-sm">Enregistrer</button><button type="button" className="btn btn-ghost btn-sm" onClick={() => setPwOpen(false)}>Annuler</button></div>
            </form>
          )}
          {/* Suppression : le lecteur envoie une demande, le super administrateur la traite. */}
          {user.deletion_requested_at ? (
            <div className="flex flex-wrap items-center gap-3 rounded-2xl border-[1.5px] border-[#FDBA9B] bg-orange-tint/40 p-4 text-sm">
              <p className="min-w-0 flex-1"><b>Demande de suppression envoyée</b> le {shortDate(user.deletion_requested_at)}. L'équipe la traite sous 30 jours ; vous gardez l'accès à votre compte d'ici là.</p>
              <button className="btn btn-ghost btn-sm" onClick={async () => {
                try { await del('/api/auth/deletion-request/'); setUser({ ...user, deletion_requested_at: null }); toast('Demande annulée.') } catch (err) { setDelErr(err) }
              }}>Annuler la demande</button>
            </div>
          ) : delOpen && (
            <form className="grid gap-4 rounded-2xl border-[1.5px] border-[#FDBA9B] p-5 sm:grid-cols-2" onSubmit={async (e) => {
              e.preventDefault()
              try {
                const r = await post('/api/auth/deletion-request/', { password: delPw, reason: delReason })
                setUser({ ...user, deletion_requested_at: r.deletion_requested_at }); setDelOpen(false); setDelPw(''); toast('Demande de suppression envoyée.')
              } catch (err) { setDelErr(err) }
            }}>
              <p className="text-sm sm:col-span-2">Votre demande est transmise à l'administrateur, qui supprime le compte. Vous perdrez alors l'accès à vos livres ; les factures sont conservées de façon anonyme pour la comptabilité.</p>
              <Field label="Motif (facultatif)"><textarea className="input !min-h-[50px]" rows={1} maxLength={500} value={delReason} onChange={(e) => setDelReason(e.target.value)} /></Field>
              <Field label="Confirmez avec votre mot de passe"><input className="input" type="password" autoComplete="current-password" value={delPw} onChange={(e) => setDelPw(e.target.value)} /></Field>
              <div className="sm:col-span-2"><ErrorNote error={delErr} /></div>
              <div className="flex flex-wrap gap-2 sm:col-span-2">
                <button className="btn btn-danger btn-sm">Envoyer la demande</button>
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => setDelOpen(false)}>Annuler</button>
              </div>
            </form>
          )}
          <div className="mt-2 flex justify-end border-t border-line pt-4">
            <button className="inline-flex items-center gap-2 text-sm font-semibold text-muted hover:text-ink" onClick={async () => { await logout(); nav('/') }}><Icon name="sign-out-alt" /> Se déconnecter</button>
          </div>
        </section>
      </div>
    </div>
  )
}

/** Commandes et reçu (maquette 13g). */
function Orders() {
  const { user } = useAuth()
  const { data, loading } = useApi<any[]>('/api/shop/orders/')
  const works = useApi<any[]>('/api/catalog/works/')
  const bundles = useApi<any[]>('/api/catalog/bundles/')
  const [sel, setSel] = useState<string | null>(null)
  const [retry, setRetry] = useState(false)
  const [method, setMethod] = useState('orange_money')
  if (loading) return <Spinner />
  if (!data?.length) return <Empty icon="receipt" title="Aucune commande" action={<Link to="/boutique" className="btn btn-primary">Voir les œuvres</Link>} />
  const o = data.find((x) => x.reference === sel) ?? data[0]
  const coversOf = (order: any) => order.items.flatMap((i: any) => i.work_slug ? (works.data ?? []).filter((w) => w.slug === i.work_slug)
    : ((bundles.data ?? []).find((b) => b.title === i.label)?.works ?? []))
  const tone: Record<string, string> = { paid: 'text-ok', pending: 'text-warn', failed: 'text-danger', refunded: 'text-blue', cancelled: 'text-muted' }
  const readable = o.items.find((i: any) => i.work_slug)
  return (
    <div className="grid gap-7 xl:grid-cols-[1.3fr_1fr]">
      <ul className="grid content-start gap-3">
        {data.map((x) => {
          const covers = coversOf(x)
          return (
            <li key={x.reference}>
              <button onClick={() => { setSel(x.reference); setRetry(false) }} aria-pressed={x.reference === o.reference}
                className={`card flex w-full items-center gap-4 px-5 py-4 text-left ${x.reference === o.reference ? 'ring-2 ring-blue' : ''}`}>
                <div className="flex shrink-0">
                  {covers.length ? covers.slice(0, 2).map((w: any, k: number) => <div key={w.id} className="w-9" style={{ marginLeft: k ? -12 : 0 }}><WorkCover work={w} /></div>)
                    : <span className="grid h-[54px] w-9 place-items-center rounded-md bg-orange-tint font-bold text-orange">F</span>}
                </div>
                <div className="min-w-0 flex-1"><b className="block truncate">{x.items.map((i: any) => i.label).join(', ')}</b><span className="text-xs text-muted">{x.reference} · {shortDate(x.created_at)}</span></div>
                <div className="text-right"><b>{x.total.toLocaleString('fr-FR')} F</b><div className={`text-xs font-semibold ${tone[x.status]}`}>{x.total === 0 && x.status === 'paid' ? 'Offerte' : x.status_label}</div></div>
              </button>
            </li>
          )
        })}
      </ul>
      <aside className="card h-max p-7 text-sm xl:sticky xl:top-32">
        <div className="flex items-center justify-between"><b className="text-sm">Adjougbe</b><span className="text-[12px] font-semibold tracking-[.2em] text-faint">{o.status === 'paid' ? 'REÇU' : 'COMMANDE'}</span></div>
        <div className="mt-5 text-[30px] font-bold">{fcfa(o.total)}</div>
        <div className="text-muted">{o.status === 'paid' ? `Payé le ${dateTime(o.paid_at)} · ${o.payment_method_label}` : o.status_label}</div>
        <div className="my-5 border-t-2 border-dashed border-[#EFF0F2]" />
        <dl className="grid gap-2">
          <div className="flex justify-between"><dt className="text-muted">Commande</dt><dd className="font-bold">{o.reference}</dd></div>
          {o.items.map((i: any, k: number) => <div key={k} className="flex justify-between gap-4"><dt className="text-muted">Article</dt><dd className="text-right">{i.label}</dd></div>)}
          {o.discount > 0 && <div className="flex justify-between"><dt className="text-muted">Remise</dt><dd className="text-ok">− {fcfa(o.discount)}</dd></div>}
          <div className="flex justify-between"><dt className="text-muted">Client</dt><dd>{user?.full_name}</dd></div>
          {o.is_gift && <div className="flex justify-between"><dt className="text-muted">Cadeau pour</dt><dd>{o.gift_recipient_email}</dd></div>}
        </dl>
        <div className="my-5 border-t-2 border-dashed border-[#EFF0F2]" />
        {o.status === 'paid' || o.status === 'refunded' ? (
          <div className="flex flex-wrap gap-2.5 [&>*]:min-w-[150px]">
            <button className="btn btn-blue btn-sm flex-1" onClick={() => download(`/api/shop/orders/${o.reference}/receipt/`, `recu-${o.reference}.pdf`)}>Télécharger le reçu</button>
            {readable ? <Link to={`/lire/${readable.work_slug}`} className="btn btn-ghost btn-sm flex-1">Lire l'œuvre</Link>
              : <Link to="/bibliotheque" className="btn btn-ghost btn-sm flex-1">Ma bibliothèque</Link>}
          </div>
        ) : ['pending', 'failed'].includes(o.status) && (
          retry ? (
            <div className="grid gap-3">
              <PaymentPicker value={method} onChange={setMethod} />
              <button className="btn btn-primary" onClick={async () => { const r = await post(`/api/shop/orders/${o.reference}/retry/`, { payment_method: method }); window.location.href = r.redirect_url }}>Payer {fcfa(o.total)}</button>
            </div>
          ) : <button className="btn btn-primary w-full shadow-orange" onClick={() => setRetry(true)}>Finaliser le paiement</button>
        )}
      </aside>
    </div>
  )
}

/** Mes formations (maquette 13h). */
function MyTrainings() {
  const { data, loading, reload } = useApi<any[]>('/api/trainings/mine/')
  const [tab, setTab] = useState<'next' | 'past'>('next')
  if (loading) return <Spinner />
  if (!data?.length) return <Empty icon="graduation-cap" title="Aucune formation" action={<Link to="/formations" className="btn btn-primary">Voir les formations</Link>} />
  const now = Date.now()
  const active = data.filter((e) => e.status !== 'cancelled')
  const next = active.filter((e) => new Date(e.session.ends_at ?? e.session.starts_at).getTime() >= now)
  const past = active.filter((e) => !next.includes(e))
  const list = tab === 'next' ? next : past
  const chip = (e: any) => {
    const days = Math.ceil((new Date(e.session.starts_at).getTime() - now) / 864e5)
    if (tab === 'past') return ['', e.attended ? 'Présent' : 'Terminée']
    if (e.status === 'confirmed') return ['chip-ok', `Confirmée · J-${Math.max(0, days)}`]
    if (e.status === 'waitlist') return ['chip-blue', "Liste d'attente"]
    return ['chip-warn', 'Paiement en attente']
  }
  return (
    <>
      <div className="mb-5 flex gap-2">
        {([['next', `À venir · ${next.length}`], ['past', `Passées · ${past.length}`]] as const).map(([k, l]) => (
          <button key={k} onClick={() => setTab(k)} aria-pressed={tab === k} className={`rounded-full px-4 py-2 text-[14px] ${tab === k ? 'bg-ink font-semibold text-white' : 'bg-[var(--card)]'}`}>{l}</button>
        ))}
      </div>
      {!list.length && <p className="card p-6 text-muted">{tab === 'next' ? 'Aucune formation à venir.' : 'Aucune formation passée.'}</p>}
      <ul className="grid gap-4">
        {list.map((e, k) => {
          const d = new Date(e.session.starts_at)
          const [tone, label] = chip(e)
          const online = !e.session.location
          return (
            <li key={e.id} className="card grid items-center gap-5 p-5 sm:grid-cols-[110px_1fr_auto]">
              <Link to={`/compte/formations/${e.id}`} className="flex h-[110px] flex-col items-center justify-center rounded-[14px] text-white" style={{ background: k % 2 ? 'linear-gradient(135deg,#FF8A3D,#FF6B29)' : 'linear-gradient(135deg,#1560DC,#041C5C)' }}>
                <b className="text-[38px] leading-none">{String(d.getDate()).padStart(2, '0')}</b>
                <span className={`text-xs font-semibold uppercase ${k % 2 ? '' : 'text-peach'}`}>{d.toLocaleDateString('fr-FR', { month: 'short' })}</span>
              </Link>
              <div className="min-w-0">
                <span className={`chip ${tone}`}>{label}</span>
                <Link to={`/formations/${e.session.training.slug}`} className="mt-2.5 block text-lg font-semibold md:text-xl">{e.session.training.title}</Link>
                <p className="mt-1 text-sm text-muted">{d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })} · {e.session.location || 'En ligne'} · {e.number}</p>
              </div>
              <div className="flex flex-col gap-2">
                {tab === 'past' ? (e.attended && <button className="btn btn-blue btn-sm" onClick={() => download(`/api/trainings/enrollments/${e.id}/certificate/`, 'attestation.pdf')}>Attestation</button>) : (
                  <>
                    {e.status === 'pending_payment' && <Link to="/compte/commandes" className="btn btn-primary btn-sm">Payer</Link>}
                    {e.status === 'confirmed' && (online
                      ? (e.meeting_link ? <a href={e.meeting_link} target="_blank" rel="noopener noreferrer" className="btn btn-blue btn-sm">Rejoindre</a> : <span className="btn btn-sm bg-[#F2F3F5] text-faint">Lien bientôt dispo</span>)
                      : <a href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(e.session.location)}`} target="_blank" rel="noopener noreferrer" className="btn btn-blue btn-sm">Itinéraire</a>)}
                    {e.status === 'confirmed' && <button className="btn btn-ghost btn-sm" onClick={() => downloadIcs({ title: e.session.training.title, start: e.session.starts_at, end: e.session.ends_at ?? e.session.starts_at, location: e.session.location || e.meeting_link, description: e.number })}>Calendrier</button>}
                    {(e.status === 'waitlist' || e.status === 'pending_payment' || (e.status === 'confirmed' && !e.session.effective_price)) && (
                      <button className="text-xs text-muted underline" onClick={async () => { await post(`/api/trainings/enrollments/${e.id}/cancel/`); reload() }}>Annuler</button>
                    )}
                  </>
                )}
              </div>
            </li>
          )
        })}
      </ul>
    </>
  )
}
