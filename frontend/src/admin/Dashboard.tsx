import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Icon, initials, Spinner } from '../components/ui'
import { download, post } from '../lib/api'
import { useAuth } from '../lib/auth'
import { useApi } from '../lib/hooks'
import { useToast } from '../lib/toast'
import { AdminPage, Panel, StatusChip } from './kit'
import { BarList, DataTable, LineChart, SegmentBar, Sparkline } from './charts'
import { LiveDot, OnlineList, useOnline } from './Online'
import { nf } from '../lib/format'

const RANGES: [string, string][] = [['7', '7 jours'], ['30', '30 jours'], ['90', '90 jours'], ['365', '12 mois']]
const PERIOD_TXT: Record<string, string> = { '7': 'aux 7 jours précédents', '30': 'aux 30 jours précédents', '90': 'aux 90 jours précédents', '365': 'aux 12 mois précédents' }

/** Évolution vs période précédente : flèche + texte (jamais la couleur seule). */
function Delta({ now, prev, invert = false, tone }: { now: number; prev: number; invert?: boolean; tone?: 'navy' }) {
  if (!prev) return now ? <span className={`inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[12.5px] font-semibold ${tone ? 'bg-white/18 text-white' : 'bg-blue-tint text-blue'}`}>Nouveau</span> : <span className={tone ? 'text-white/60' : 'text-faint'}>—</span>
  const pct = Math.round(((now - prev) / prev) * 100)
  const good = invert ? pct < 0 : pct > 0
  const cls = tone ? 'bg-white/18 text-white' : pct === 0 ? 'bg-paper text-muted' : good ? 'bg-[#DCFCE7] text-[#15803D]' : 'bg-[#FEE2E2] text-[#B91C1C]'
  return <span className={`inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[12.5px] font-semibold ${cls}`}>{pct > 0 ? '▲' : pct < 0 ? '▼' : '='} {Math.abs(pct)} %</span>
}

function Kpi({ label, value, now, prev, spark, sub, hero = false }: { label: string; value: string; now: number; prev: number; spark?: number[]; sub?: string; hero?: boolean }) {
  return (
    <div className={`${hero ? 'card-navy' : 'card'} relative flex flex-col gap-1 overflow-hidden p-5`}>
      {hero && <img src="/mark-mono.svg" alt="" className="pointer-events-none absolute -right-8 -bottom-8 h-[140px] w-[140px] opacity-10" />}
      <span className={`text-[13.5px] ${hero ? 'text-white/80' : 'text-muted'}`}>{label}</span>
      <b className={`font-bold ${hero ? 'text-[34px] md:text-[40px]' : 'text-[26px]'} leading-tight`}>{value}</b>
      <span className="flex flex-wrap items-center gap-1.5 text-[12.5px]"><Delta now={now} prev={prev} tone={hero ? 'navy' : undefined} />{sub && <span className={hero ? 'text-white/75' : 'text-muted'}>{sub}</span>}</span>
      {spark && <div className="mt-2"><Sparkline values={spark} color={hero ? '#ffffff' : 'var(--chart-1)'} /></div>}
    </div>
  )
}

export default function Dashboard() {
  const [range, setRange] = useState('30')
  const [metric, setMetric] = useState('revenue')
  const { data: online, denied: noOnline } = useOnline()
  const { data: d, loading, reload } = useApi('/api/backoffice/dashboard/')
  const { data: a, loading: aLoading } = useApi(`/api/backoffice/analytics/?range=${range}`)
  const { user } = useAuth()
  const nav = useNavigate()
  const toast = useToast()
  if ((loading && !d) || (aLoading && !a)) return <Spinner />
  if (!d || !a) return null
  const finance = 'revenue' in a.kpis
  const alert = d.alerts?.[0]
  const session = d.upcoming_sessions?.[0]
  const moderation = d.pending_comments + d.pending_reviews
  const k = a.kpis
  const monthly = a.monthly
  const short = (iso: string) => new Date(iso + 'T12:00').toLocaleDateString('fr-FR', monthly ? { month: 'short', year: '2-digit' } : { day: 'numeric', month: 'short' })
  const full = (iso: string) => new Date(iso + 'T12:00').toLocaleDateString('fr-FR', monthly ? { month: 'long', year: 'numeric' } : { weekday: 'long', day: 'numeric', month: 'long' })
  const labels = a.series.map((x: any) => short(x.date))
  const fulls = a.series.map((x: any) => full(x.date))
  const col = (key: string, src = a.series) => src.map((x: any) => x[key] ?? 0)
  const funnelTop = Math.max(1, a.funnel[0].value)

  const moderationTotal = moderation
  const soon = session ? Math.ceil((new Date(session.starts_at).getTime() - Date.now()) / 864e5) : null
  type Task = { key: string; icon: string; tone: 'orange' | 'blue' | 'red' | 'ok'; title: string; text: string; to?: string; cta?: string; extra?: React.ReactNode }
  const tasks: Task[] = []
  if (!d.punchline_today) tasks.push({ key: 'punch', icon: 'quote-right', tone: 'orange', title: 'Punchline du jour', text: d.punchlines_scheduled ? `Rien aujourd'hui, mais ${d.punchlines_scheduled} programmée${d.punchlines_scheduled > 1 ? 's' : ''} pour les jours suivants.` : "Rien n'est publié aujourd'hui. Vos lecteurs l'attendent.", to: '/admin/blog/nouveau', cta: 'Écrire' })
  if (moderationTotal) tasks.push({ key: 'mod', icon: 'comment-alt', tone: 'blue', title: `${moderationTotal} élément${moderationTotal > 1 ? 's' : ''} à modérer`, text: `${d.pending_comments} commentaire${d.pending_comments > 1 ? 's' : ''}, ${d.pending_reviews} avis sur les livres.`, to: '/admin/moderation', cta: 'Modérer' })
  if (d.pending_orders) tasks.push({ key: 'orders', icon: 'clock', tone: 'blue', title: `${d.pending_orders} paiement${d.pending_orders > 1 ? 's' : ''} en attente`, text: 'Paniers commencés mais pas encore payés. Une relance part automatiquement.', to: '/admin/commandes', cta: 'Voir' })
  if (alert) tasks.push({ key: 'alert', icon: 'shield-exclamation', tone: 'red', title: 'Alerte lecture', text: `${alert.user_email} · ${alert.kind_label}`, to: `/admin/utilisateurs/${alert.user_id}`, cta: 'Voir le journal', extra: (
    <button className="btn btn-ghost btn-sm" onClick={async () => { await post(`/api/backoffice/users/${alert.user_id}/block/`, { blocked: true }); toast('Compte bloqué et déconnecté.'); reload() }}>Bloquer</button>
  ) })
  if (session && soon !== null && soon <= 14) tasks.push({ key: 'session', icon: 'graduation-cap', tone: 'ok', title: soon <= 0 ? "Formation aujourd'hui" : `Formation dans ${soon} jour${soon > 1 ? 's' : ''}`, text: `${session.training_title} · ${session.seats_taken} / ${session.capacity} inscrits`, to: `/admin/formations/sessions/${session.id}`, cta: 'Préparer' })
  const done: string[] = []
  if (d.punchline_today) done.push('Punchline du jour publiée')
  if (!moderationTotal) done.push('Aucun commentaire en attente')
  const TONE: Record<Task['tone'], string> = { orange: 'bg-orange-tint text-orange-dark', blue: 'bg-blue-tint text-blue', red: 'bg-[#FEE2E2] text-[#B91C1C]', ok: 'bg-[#DCFCE7] text-[#15803D]' }
  const QUICK: [string, string, string, string][] = [
    ['document', 'Nouvel article', 'Blog, papo, annonce', '/admin/blog/nouveau?type=article'],
    ['book-alt', 'Nouvelle œuvre', 'Livre, prix, extrait', '/admin/oeuvres/nouvelle'],
    ['graduation-cap', 'Nouvelle formation', 'Dates, places, prix', '/admin/formations/nouvelle'],
    ['users', 'Lecteurs', 'Comptes et accès', '/admin/utilisateurs'],
  ]
  const METRICS = ([
    finance && ['revenue', "Chiffre d'affaires", (n: number) => `${nf.format(n)} F`],
    ['visitors', 'Visiteurs', (n: number) => nf.format(n)],
    finance && ['orders', 'Commandes', (n: number) => nf.format(n)],
    ['signups', 'Comptes créés', (n: number) => nf.format(n)],
  ].filter(Boolean)) as [string, string, (n: number) => string][]
  const m = METRICS.find((x) => x[0] === metric) ?? METRICS[0]
  const summary = finance
    ? <>Sur {RANGES.find((r) => r[0] === range)?.[1]} : <b className="text-ink">{nf.format(k.revenue.value)} F</b> de ventes, <b className="text-ink">{nf.format(k.orders.value)}</b> commande{k.orders.value > 1 ? 's' : ''} payée{k.orders.value > 1 ? 's' : ''} et <b className="text-ink">{nf.format(k.signups.value)}</b> nouveau{k.signups.value > 1 ? 'x' : ''} compte{k.signups.value > 1 ? 's' : ''}.</>
    : <>Sur {RANGES.find((r) => r[0] === range)?.[1]} : <b className="text-ink">{nf.format(k.visitors.value)}</b> visiteurs et <b className="text-ink">{nf.format(k.signups.value)}</b> nouveaux comptes.</>

  return (
    <AdminPage
      crumb={<span className="capitalize">{new Date().toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })}</span>}
      title={`${new Date().getHours() < 18 ? 'Bonjour' : 'Bonsoir'}, ${user?.full_name.split(' ')[0] ?? ''}`}
      intro={<span className="text-[15px] text-muted">{summary}</span>}
      search
      actions={<>
        {finance && <button className="btn btn-ghost btn-sm !min-h-[42px]" onClick={() => download('/api/backoffice/finance/export/?format=xlsx', 'ventes.xlsx')}><Icon name="download" /> Export comptable</button>}
        <NewMenu />
      </>}>

      {/* À traiter : ce qui demande une action aujourd'hui, avant les chiffres. */}
      <section aria-labelledby="todo" className="grid gap-3">
        <div className="flex items-baseline justify-between gap-3">
          <h2 id="todo" className="text-[17px]">À traiter aujourd'hui</h2>
          {done.length > 0 && <span className="hidden flex-wrap gap-x-4 gap-y-1 text-[13px] text-muted sm:flex">{done.map((t) => <span key={t} className="inline-flex items-center gap-1.5"><Icon name="check-circle" className="text-ok" />{t}</span>)}</span>}
        </div>
        {tasks.length ? (
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {tasks.map((t) => (
              <div key={t.key} className={`card flex items-start gap-3.5 p-4 ${t.tone === 'red' ? 'ring-1 ring-[#FCA5A5]' : ''}`}>
                <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl text-[17px] ${TONE[t.tone]}`}><Icon name={t.icon} /></span>
                <div className="min-w-0 flex-1">
                  <b className="block text-[14.5px]">{t.title}</b>
                  <p className="mt-0.5 line-clamp-2 text-[13px] leading-snug text-muted">{t.text}</p>
                  {(t.to || t.extra) && <div className="mt-3 flex flex-wrap gap-2">{t.to && <Link to={t.to} className="btn btn-blue btn-sm">{t.cta} <Icon name="arrow-small-right" /></Link>}{t.extra}</div>}
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="card flex items-center gap-3.5 p-4"><span className="grid h-10 w-10 place-items-center rounded-xl bg-[#DCFCE7] text-[17px] text-[#15803D]"><Icon name="check-circle" /></span><span><b className="block text-[14.5px]">Tout est à jour</b><span className="text-[13px] text-muted">Rien n'attend votre action. Profitez-en pour programmer les punchlines de la semaine.</span></span></div>
        )}
      </section>

      {/* Raccourcis, comme sur les CMS : les gestes les plus fréquents en un clic. */}
      <nav aria-label="Actions rapides" className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        {QUICK.map(([icon, t, sub, to]) => (
          <Link key={to} to={to} className="group card flex items-center gap-2.5 p-3 transition sm:gap-3 sm:p-3.5 hover:-translate-y-0.5 hover:ring-2 hover:ring-blue-tint">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-paper text-[17px] text-blue transition group-hover:bg-blue group-hover:text-white"><Icon name={icon} /></span>
            <span className="min-w-0 flex-1"><b className="block text-[13.5px] leading-tight sm:truncate sm:text-[14px]">{t}</b><span className="hidden truncate text-[12.5px] text-muted sm:block">{sub}</span></span>
            <Icon name="plus" className="hidden text-faint group-hover:text-blue sm:inline" />
          </Link>
        ))}
      </nav>

      {/* Un seul filtre, au-dessus de tout ce qu'il règle */}
      <div className="mt-2 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-6">
        <h2 className="text-[17px]">Performances</h2>
        <div className="flex flex-wrap items-center gap-3">
          <span className="hidden text-[13px] text-muted sm:inline">Comparé {PERIOD_TXT[range]}</span>
          <div className="seg shadow-sm" role="tablist" aria-label="Période analysée">
            {RANGES.map(([v, l]) => <button key={v} role="tab" aria-selected={range === v} onClick={() => setRange(v)}>{l}</button>)}
          </div>
        </div>
      </div>

      <div className={`grid gap-4 transition-opacity ${aLoading ? 'opacity-50' : ''}`} aria-busy={aLoading}>
        <div className="grid grid-cols-2 gap-3 md:gap-4 xl:grid-cols-4">
          <div className="col-span-2 xl:col-span-1">
            {finance
              ? <Kpi hero label="Chiffre d'affaires" value={`${nf.format(k.revenue.value)} F`} now={k.revenue.value} prev={k.revenue.prev} spark={col('revenue')} />
              : <Kpi hero label="Visiteurs" value={nf.format(k.visitors.value)} now={k.visitors.value} prev={k.visitors.prev} spark={col('visitors')} />}
          </div>
          {finance && <Kpi label="Visiteurs" value={nf.format(k.visitors.value)} now={k.visitors.value} prev={k.visitors.prev} spark={col('visitors')} />}
          {finance
            ? <Kpi label="Commandes payées" value={nf.format(k.orders.value)} now={k.orders.value} prev={k.orders.prev} sub={k.orders.value ? `panier moyen ${nf.format(k.avg_order.value)} F` : undefined} spark={col('orders')} />
            : <Kpi label="Pages vues" value={nf.format(k.views.value)} now={k.views.value} prev={k.views.prev} sub={`${String(k.pages_per_visit.value).replace('.', ',')} par visite`} spark={col('views')} />}
          <Kpi label="Comptes créés" value={nf.format(k.signups.value)} now={k.signups.value} prev={k.signups.prev} spark={col('signups')} />
          {!finance && <Kpi label="Taux de conversion" value={`${String(k.conversion.value).replace('.', ',')} %`} now={k.conversion.value} prev={k.conversion.prev} sub="visiteurs devenus acheteurs" />}
        </div>

        <div className="grid gap-4 xl:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
          <Panel title={`Évolution par ${monthly ? 'mois' : 'jour'}`} action={
            <div className="seg !flex max-w-full overflow-x-auto !bg-paper !p-1 !text-[13px] [scrollbar-width:none] [&>button]:shrink-0 [&>button]:whitespace-nowrap" role="tablist" aria-label="Indicateur affiché">
              {METRICS.map(([key, l]) => <button key={key} role="tab" aria-selected={m[0] === key} onClick={() => setMetric(key)} className="!px-3 !py-1.5">{l}</button>)}
            </div>}>
            <LineChart label={`${m[1]} par ${monthly ? 'mois' : 'jour'}, comparé à la période précédente`} labels={labels} fullLabels={fulls} format={m[2]} height={280}
              series={[
                { key: 'prev', name: 'Période précédente', color: 'var(--chart-prev)', values: col(m[0], a.previous), muted: true },
                { key: 'cur', name: m[1], color: 'var(--chart-1)', values: col(m[0]) },
              ]} />
            <div className="mt-3 flex items-center justify-between gap-3">
              <span className="flex items-center gap-4 text-[12.5px] text-muted">
                <span className="flex items-center gap-1.5"><span className="h-0.5 w-4 rounded-full bg-[var(--chart-1)]" />Période</span>
                <span className="flex items-center gap-1.5"><span className="h-0.5 w-4 rounded-full bg-[var(--chart-prev)]" />Précédente</span>
              </span>
            </div>
            <DataTable caption="Données par date" head={['Date', 'Visiteurs', 'Pages vues', 'Comptes créés', ...(finance ? ['Chiffre d’affaires (F)', 'Commandes'] : [])]}
              rows={a.series.map((x: any) => [full(x.date), nf.format(x.visitors), nf.format(x.views), nf.format(x.signups), ...(finance ? [nf.format(x.revenue), nf.format(x.orders)] : [])])} />
          </Panel>
          <Panel title="Audience">
            <p className="mb-2 text-[12.5px] font-semibold tracking-[.06em] text-muted uppercase">D'où viennent les visiteurs</p>
            <BarList format={(n) => nf.format(n)} rows={a.sources.map((s: any) => ({ key: s.key, label: s.label, value: s.visitors, hint: k.visitors.value ? `${Math.round((s.visitors / k.visitors.value) * 100)} %` : undefined }))} />
            <p className="mt-5 mb-2 border-t border-line pt-4 text-[12.5px] font-semibold tracking-[.06em] text-muted uppercase">Appareils</p>
            <SegmentBar label="Visiteurs par appareil" parts={a.devices.map((x: any, i: number) => ({ key: x.key, label: x.label, value: x.visitors, color: ['var(--chart-1)', 'var(--chart-2)', 'var(--chart-3)'][i] }))} />
            <dl className="mt-5 grid grid-cols-2 gap-3 border-t border-line pt-4 text-[13.5px]">
              <div><dt className="text-muted">Conversion</dt><dd className="text-[20px] font-bold">{String(k.conversion.value).replace('.', ',')} %</dd><dd><Delta now={k.conversion.value} prev={k.conversion.prev} /></dd></div>
              <div><dt className="text-muted">Pages par visite</dt><dd className="text-[20px] font-bold">{String(k.pages_per_visit.value).replace('.', ',')}</dd><dd><Delta now={k.pages_per_visit.value} prev={k.pages_per_visit.prev} /></dd></div>
            </dl>
          </Panel>
        </div>

        {/* Lecture : quand, combien, jusqu'où */}
        {a.reading && (
          <div className="grid gap-4 xl:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
            <Panel title="Quand vos lecteurs lisent" action={a.reading.best_slot && <span className="chip chip-blue">Pic : {a.reading.best_slot.day} {a.reading.best_slot.hour} h</span>}>
              <Heatmap grid={a.reading.heatmap} days={a.reading.weekdays} />
              <p className="mt-4 text-[13px] leading-relaxed text-muted">
                {a.reading.best_slot
                  ? <>Pages lues par jour et par heure. Programmez la punchline du jour un peu avant le pic (<b className="text-ink">{a.reading.best_slot.day} vers {Math.max(0, a.reading.best_slot.hour - 1)} h</b>) : elle sera en tête au moment où l'on vous lit.</>
                  : 'La carte se remplira dès les premières lectures de la période.'}
              </p>
            </Panel>
            <Panel title="Engagement de lecture">
              <div className="grid grid-cols-2 gap-4">
                <div><div className="text-[13px] text-muted">Pages lues</div><div className="text-[26px] leading-tight font-bold">{nf.format(a.reading.pages.value)}</div><Delta now={a.reading.pages.value} prev={a.reading.pages.prev} /></div>
                <div><div className="text-[13px] text-muted">Lecteurs actifs</div><div className="text-[26px] leading-tight font-bold">{nf.format(a.reading.readers.value)}</div><Delta now={a.reading.readers.value} prev={a.reading.readers.prev} /></div>
              </div>
              <div className="mt-4 rounded-xl bg-paper p-3.5 text-[13px]"><b className="text-[18px]">{String(a.reading.pages_per_reader).replace('.', ',')}</b> <span className="text-muted">pages lues en moyenne par lecteur actif</span></div>
              <p className="mt-4 mb-2 border-t border-line pt-4 text-[12.5px] font-semibold tracking-[.06em] text-muted uppercase">Les plus lues</p>
              <BarList format={(n) => `${nf.format(n)} p.`} empty="Aucune lecture sur la période." rows={a.reading.works.filter((w: any) => w.pages).slice(0, 4).map((w: any) => ({ key: String(w.id), label: w.title, value: w.pages, hint: `${w.readers} lecteur${w.readers > 1 ? 's' : ''}` }))} />
            </Panel>
          </div>
        )}

        <div className={`grid gap-4 ${finance ? 'xl:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]' : ''}`}>
          {a.reading && (
            <Panel title="Lecture par œuvre" action={<span className="text-[12.5px] text-muted">Depuis le lancement pour la progression</span>}>
              <div className="-mx-1 overflow-x-auto">
                <table className="table min-w-[560px]">
                  <thead><tr><th>Œuvre</th><th className="text-right">Lecteurs</th><th className="text-right">Pages lues</th><th className="text-right">Commencée</th><th className="text-right">Terminée</th><th className="w-[28%]">Progression moyenne</th></tr></thead>
                  <tbody>
                    {a.reading.works.map((w: any) => (
                      <tr key={w.id}>
                        <td className="min-w-[190px] font-semibold">{w.title}</td>
                        <td className="text-right tabular-nums">{nf.format(w.readers)}</td>
                        <td className="text-right tabular-nums">{nf.format(w.pages)}</td>
                        <td className="text-right tabular-nums">{nf.format(w.started)}</td>
                        <td className="text-right tabular-nums">{nf.format(w.finished)}{w.started ? <span className="ml-1 text-[12px] text-muted">({Math.round((w.finished / w.started) * 100)} %)</span> : null}</td>
                        <td>
                          <div className="flex items-center gap-2.5">
                            <div className="h-2 flex-1 overflow-hidden rounded-full bg-paper"><div className="h-full rounded-full bg-[var(--chart-1)]" style={{ width: `${w.avg_progress}%` }} /></div>
                            <span className="w-10 text-right text-[12.5px] tabular-nums">{w.avg_progress} %</span>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="mt-3 text-[12.5px] leading-relaxed text-muted">Une œuvre souvent commencée mais peu terminée mérite un coup d'œil : rythme, longueur des séries, moment où l'on décroche.</p>
            </Panel>
          )}
          {finance && a.commerce && (
            <Panel title="Paiements">
              <div className="flex items-end gap-4">
                <div>
                  <div className="text-[13px] text-muted">Paiements réussis</div>
                  <div className="text-[30px] leading-tight font-bold">{a.commerce.success_rate === null ? '—' : `${a.commerce.success_rate} %`}</div>
                </div>
                <div className="pb-1.5 text-[12.5px] text-muted">{nf.format(a.commerce.attempts)} tentative{a.commerce.attempts > 1 ? 's' : ''} · {nf.format(a.commerce.failed)} échec{a.commerce.failed > 1 ? 's' : ''} · {nf.format(a.commerce.abandoned)} abandon{a.commerce.abandoned > 1 ? 's' : ''}</div>
              </div>
              {a.commerce.methods.length > 0 && (
                <div className="mt-4"><SegmentBar label="Chiffre d'affaires par moyen de paiement" parts={a.commerce.methods.map((x: any, i: number) => ({ key: x.key, label: `${x.label} · ${nf.format(x.revenue)} F`, value: x.revenue, color: ['var(--chart-1)', 'var(--chart-2)', 'var(--chart-3)', '#8B5CF6', '#94A3B8'][i % 5] }))} /></div>
              )}
              <dl className="mt-5 grid grid-cols-2 gap-3 border-t border-line pt-4 text-[13.5px]">
                <div><dt className="text-muted">Par acheteur</dt><dd className="text-[19px] font-bold">{nf.format(a.commerce.revenue_per_buyer)} F</dd></div>
                <div><dt className="text-muted">Clients fidèles</dt><dd className="text-[19px] font-bold">{a.commerce.buyers ? Math.round((a.commerce.repeat_buyers / a.commerce.buyers) * 100) : 0} %</dd><dd className="text-[12px] text-muted">ont acheté plus d'une fois</dd></div>
              </dl>
              <p className="mt-5 mb-2 border-t border-line pt-4 text-[12.5px] font-semibold tracking-[.06em] text-muted uppercase">Villes des acheteurs</p>
              <BarList format={(n) => nf.format(n)} color="var(--chart-2)" empty="Aucun acheteur sur la période." rows={a.commerce.cities.map((c: any) => ({ key: c.label, label: c.label, value: c.buyers }))} />
            </Panel>
          )}
        </div>

        <div className={`grid gap-4 ${finance ? 'xl:grid-cols-3' : 'xl:grid-cols-2'}`}>
          {finance && (
            <Panel title="Meilleures ventes">
              <BarList format={(n) => `${nf.format(n)} F`} color="var(--chart-2)" empty="Aucune vente sur la période."
                rows={(a.top_products ?? []).map((p: any, i: number) => ({ key: String(i), label: p.label, value: p.revenue, hint: `${p.sold} vendu${p.sold > 1 ? 's' : ''}` }))} />
            </Panel>
          )}
          <Panel title="Pages les plus vues">
            <BarList format={(n) => nf.format(n)} rows={a.top_pages.slice(0, 6).map((p: any) => ({ key: p.path, label: p.label, value: p.views, hint: p.entries ? `${nf.format(p.entries)} entrée${p.entries > 1 ? 's' : ''}` : undefined }))} />
          </Panel>
          <Panel title="Du visiteur à l'acheteur">
            <BarList format={(n) => nf.format(n)} color="var(--chart-3)" rows={a.funnel.map((f: any) => ({ key: f.key, label: f.label, value: f.value, hint: f.key === 'visitors' ? undefined : `${String(Math.round((f.value / funnelTop) * 1000) / 10).replace('.', ',')} %` }))} />
            <p className="mt-4 text-[12.5px] leading-relaxed text-muted">Part des visiteurs qui ont créé un compte, puis payé une commande.</p>
          </Panel>
        </div>
      </div>

      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        {finance ? (
          <Panel title="Dernières commandes" action={<Link to="/admin/commandes" className="text-[14px] font-semibold text-blue">Tout voir</Link>}>
            {d.latest_orders.length ? (
              <ul className="divide-y divide-line">
                {d.latest_orders.map((o: any) => (
                  <li key={o.id}>
                    <button className="flex w-full items-center gap-3.5 py-3 text-left hover:bg-paper/60" onClick={() => nav(`/admin/commandes?q=${o.reference}`)}>
                      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-blue-tint text-[13px] font-bold text-blue">{initials(o.customer.name)}</span>
                      <span className="min-w-0 flex-1"><b className="block truncate text-[14px]">{o.customer.name}</b><span className="block truncate text-[12.5px] text-muted">{o.items.map((i: any) => i.label).join(', ')} · {o.reference}</span></span>
                      <span className="text-right"><b className="block text-[14px] tabular-nums">{nf.format(o.total)} F</b><StatusChip status={o.status} label={o.status_label} /></span>
                    </button>
                  </li>
                ))}
              </ul>
            ) : <p className="text-sm text-muted">Aucune commande pour l'instant.</p>}
          </Panel>
        ) : (
          <Panel title="Commentaires récents">
            <ul className="grid gap-3 text-sm">{d.latest_comments.map((c: any) => <li key={c.id}><b>{c.author}</b> · {c.body}</li>)}</ul>
          </Panel>
        )}
        <div className="grid content-start gap-4">
          {!noOnline && <Panel title={<span className="flex items-center gap-2.5"><LiveDot /> En ligne maintenant <span className="rounded-full bg-[#DCFCE7] px-2 py-0.5 text-[12.5px] font-bold text-[#15803D]">{online?.count ?? '…'}</span></span>}
            action={<Link to="/admin/utilisateurs" className="text-[14px] font-semibold text-blue">Tout voir</Link>}>
            <OnlineList data={online} limit={5} compact />
          </Panel>}
          <Panel title="Prochaines sessions" action={<Link to="/admin/formations" className="text-[14px] font-semibold text-blue">Formations</Link>}>
            {d.upcoming_sessions?.length ? (
              <ul className="grid gap-3.5">
                {d.upcoming_sessions.map((x: any) => (
                  <li key={x.id}>
                    <Link to={`/admin/formations/sessions/${x.id}`} className="flex items-center gap-3.5">
                      <div className="flex h-[52px] w-[48px] shrink-0 flex-col items-center justify-center rounded-xl text-white" style={{ background: 'linear-gradient(135deg,#1560DC,#041C5C)' }}>
                        <b className="text-[19px] leading-none">{new Date(x.starts_at).getDate()}</b>
                        <span className="text-[9.5px] font-semibold text-white/80 uppercase">{new Date(x.starts_at).toLocaleDateString('fr-FR', { month: 'short' })}</span>
                      </div>
                      <div className="min-w-0 flex-1">
                        <b className="block truncate text-[14px]">{x.training_title}</b>
                        <div className="mt-1.5 h-1.5 rounded-full bg-paper"><div className="h-full rounded-full" style={{ width: `${Math.min(100, (x.seats_taken / Math.max(1, x.capacity)) * 100)}%`, background: 'linear-gradient(90deg,#1560DC,#3FA2FF)' }} /></div>
                        <div className="mt-1 text-[12px] text-muted">{x.seats_taken} / {x.capacity} inscrits</div>
                      </div>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : <p className="text-sm text-muted">Aucune session programmée.</p>}
          </Panel>
          <dl className="card grid grid-cols-2 gap-4 p-5 text-[13px]">
            {([
              ['Comptes lecteurs', d.accounts_total, 'users'],
              ["Actifs aujourd'hui", d.active_readers_today, 'eye'],
              ['Abonnés newsletter', d.subscribers, 'envelope'],
              ['Inscriptions formations', k.enrollments.value, 'graduation-cap'],
            ] as [string, number, string][]).map(([l, v, ic]) => (
              <div key={l} className="flex items-center gap-3">
                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-paper text-muted"><Icon name={ic} /></span>
                <span><dd className="text-[18px] leading-tight font-bold">{nf.format(v)}</dd><dt className="text-muted">{l}</dt></span>
              </div>
            ))}
          </dl>
        </div>
      </div>
    </AdminPage>
  )
}

/** Bouton « Nouveau » à choix, comme dans les CMS : on crée directement le bon type de contenu. */
function NewMenu() {
  const [open, setOpen] = useState(false)
  const items: [string, string, string][] = [
    ['quote-right', 'Punchline du jour', '/admin/blog/nouveau'],
    ['document', 'Article de blog', '/admin/blog/nouveau?type=article'],
    ['book-alt', 'Œuvre', '/admin/oeuvres/nouvelle'],
    ['graduation-cap', 'Formation', '/admin/formations/nouvelle'],
  ]
  return (
    <div className="relative" onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setOpen(false) }}>
      <button className="btn btn-primary !min-h-[42px] shadow-orange" aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen(!open)}><Icon name="plus" /> Nouveau <Icon name="angle-small-down" /></button>
      {open && (
        <div role="menu" className="absolute right-0 z-30 mt-2 w-60 overflow-hidden rounded-2xl bg-[var(--card)] p-1.5 shadow-[0_24px_50px_-20px_rgba(4,28,92,.45)] ring-1 ring-line">
          {items.map(([ic, l, to]) => (
            <Link key={l} role="menuitem" to={to} className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-[14px] font-medium hover:bg-paper" onClick={() => setOpen(false)}>
              <span className="grid h-8 w-8 place-items-center rounded-lg bg-blue-tint text-blue"><Icon name={ic} /></span>{l}
            </Link>
          ))}
        </div>
      )}
    </div>
  )
}

/** Carte de chaleur jour × heure : plus la case est foncée, plus on lit à ce moment-là. */
function Heatmap({ grid, days }: { grid: number[][]; days: string[] }) {
  const max = Math.max(1, ...grid.flat())
  return (
    <div className="overflow-x-auto">
      <div className="min-w-[560px]">
        <div className="grid grid-cols-[36px_repeat(24,minmax(0,1fr))] gap-[3px]" role="img" aria-label="Pages lues par jour de la semaine et par heure">
          {grid.map((row, d) => (
            <div key={d} className="contents">
              <span className="self-center text-[11.5px] text-muted">{days[d]}</span>
              {row.map((v, h) => (
                <span key={h} title={`${days[d]} ${h} h : ${v} page${v > 1 ? 's' : ''}`} className="aspect-square rounded-[4px]"
                  style={{ background: v ? `color-mix(in srgb, var(--chart-1) ${Math.round(18 + (v / max) * 82)}%, transparent)` : 'var(--color-paper)' }} />
              ))}
            </div>
          ))}
          <span />
          {Array.from({ length: 24 }, (_, h) => <span key={h} className="text-center text-[10.5px] text-faint">{h % 3 === 0 ? `${h}h` : ''}</span>)}
        </div>
        <div className="mt-3 flex items-center justify-end gap-2 text-[11.5px] text-muted">
          Moins {[0.18, 0.4, 0.6, 0.8, 1].map((o) => <span key={o} className="h-3 w-3 rounded-[3px]" style={{ background: `color-mix(in srgb, var(--chart-1) ${o * 100}%, transparent)` }} />)} Plus
        </div>
      </div>
    </div>
  )
}
