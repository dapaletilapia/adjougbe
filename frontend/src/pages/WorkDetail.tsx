import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { ErrorNote, Icon, PayLogo, Spinner, Stars, WorkCover } from '../components/ui'
import { post } from '../lib/api'
import { useAuth } from '../lib/auth'
import { useCart } from '../lib/cart'
import { dateFr, fcfa, PAYMENT_METHODS } from '../lib/format'
import { useApi, useTitle } from '../lib/hooks'
import { useToast } from '../lib/toast'

function Countdown({ until }: { until: string }) {
  const [now, setNow] = useState(Date.now())
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(t)
  }, [])
  const ms = Math.max(0, new Date(until).getTime() - now)
  const d = Math.floor(ms / 864e5), h = Math.floor((ms % 864e5) / 36e5), m = Math.floor((ms % 36e5) / 6e4), s = Math.floor((ms % 6e4) / 1e3)
  return <span className="chip chip-orange tabular-nums">Prix de lancement encore {d} j {h} h {m} min {s} s</span>
}

export default function WorkDetail() {
  const { slug } = useParams()
  const { data: w, loading, error, reload } = useApi(`/api/catalog/works/${slug}/`)
  const { user } = useAuth()
  const cart = useCart()
  const nav = useNavigate()
  const toast = useToast()
  useTitle(w?.title ?? '')
  if (loading) return <div className="container-x"><Spinner /></div>
  if (error || !w) return <div className="container-x py-10"><ErrorNote error={error} /></div>

  const buyNow = () => {
    cart.add({ type: 'work', id: w.id, label: w.title, price: w.current_price_xof })
    nav('/paiement')
  }
  const claim = async () => {
    if (!user) return nav(`/connexion?suivant=/livres/${w.slug}`)
    await post(`/api/reader/works/${w.slug}/claim/`)
    toast('Ajouté à votre bibliothèque.')
    nav(`/lire/${w.slug}`)
  }

  const free = w.access_mode !== 'paid'
  const freeSections = w.sections.filter((x: any) => x.free)
  const minutes = Math.max(1, Math.round((w.sections.length * 2) / 60))

  return (
    <div>
      <div className="container-x pt-8">
        <nav className="text-[14px] text-muted" aria-label="Fil d'Ariane"><Link to="/">Accueil</Link> / <Link to="/boutique">Œuvres</Link> / <span aria-current="page" className="text-ink">{w.title}</span></nav>
        <div className="mt-8 grid gap-12 md:grid-cols-[minmax(220px,300px)_1fr] lg:gap-16">
          <div className="mx-auto w-full max-w-[220px] md:sticky md:top-32 md:max-w-[300px] md:self-start"><WorkCover work={w} /></div>
          <div className="grid content-start gap-5">
            <div className="flex flex-wrap gap-2">
              {w.title.split(/ — /)[1] && <span className="chip chip-blue">{w.title.split(/ — /)[1]}</span>}
              <span className="chip">{w.kind === 'punchlines' ? 'Développement personnel' : 'Histoires'}</span>
              {free && <span className="chip chip-orange">Œuvre offerte</span>}
              {w.status === 'preorder' && <span className="chip chip-blue">Précommande</span>}
            </div>
            <h1 className="text-[34px] leading-[1.1] md:text-[46px]">{w.title.split(/ — /)[0]}{w.title.split(/ — /)[1] && <><br /><span className="text-blue">{w.title.split(/ — /)[1]}</span></>}</h1>
            {/* Preuve sociale : seulement quand elle rassure (pas de « 1 lecteur »). */}
            {(w.rating.count > 0 || w.readers_count >= 20) && (
              <p className="flex flex-wrap items-center gap-2 text-sm text-muted">
                {w.rating.count > 0 && <><Stars value={w.rating.average} /> <b className="text-ink">{String(w.rating.average).replace('.', ',')}</b> <span>({w.rating.count} avis)</span></>}
                {w.rating.count > 0 && w.readers_count >= 20 && ' · '}
                {w.readers_count >= 20 && `${w.readers_count.toLocaleString('fr-FR')} lecteurs`}
              </p>
            )}
            <p className="max-w-2xl text-[17px] leading-relaxed text-ink-soft">{w.summary}</p>
            <div className="flex flex-wrap gap-6 text-sm">
              <span className="flex items-center gap-2"><Icon name="book-alt" className="text-blue" />{w.sections.length} {w.unit_label}s</span>
              <span className="flex items-center gap-2"><Icon name="clock" className="text-blue" />≈ {minutes} h de lecture</span>
              <span className="flex items-center gap-2"><Icon name="devices" className="text-blue" />2 appareils</span>
            </div>
            <div className="card grid max-w-xl gap-4 p-6">
              {!free && !w.owned && (
                <div className="flex flex-wrap items-end gap-3">
                  <div><div className="text-xs text-muted">Prix</div>
                    <div className="text-[32px] leading-none font-bold">{w.is_promo_active && <s className="mr-2 text-base font-normal text-faint">{fcfa(w.price_xof)}</s>}{fcfa(w.current_price_xof)}</div></div>
                  {w.is_promo_active && w.promo_ends_at && <Countdown until={w.promo_ends_at} />}
                </div>
              )}
              <div className="flex flex-wrap gap-3">
                {w.owned ? <Link to={`/lire/${w.slug}`} className="btn btn-blue flex-1">Continuer la lecture</Link>
                  : w.status === 'preorder' ? <button className="btn btn-primary flex-1 shadow-orange" onClick={buyNow}>Précommander</button>
                  : !free ? <button className="btn btn-primary flex-1 shadow-orange" onClick={buyNow}>Acheter maintenant</button>
                  : w.access_mode === 'free_form' ? <Link to={user ? `/acces/${w.slug}` : `/connexion?suivant=/acces/${w.slug}`} className="btn btn-primary flex-1 shadow-orange">Recevoir le livre</Link>
                  : w.access_mode === 'free_account' ? <button className="btn btn-primary flex-1" onClick={claim}>Ajouter à ma bibliothèque</button>
                  : <Link to={`/lire/${w.slug}`} className="btn btn-primary flex-1">Lire</Link>}
                {!w.owned && <Link to={`/lire/${w.slug}`} className="btn btn-ghost flex-1">Lire l'extrait</Link>}
                {!free && !w.owned && (
                  <button className="btn btn-ghost" disabled={cart.has('work', w.id)} aria-label="Ajouter au panier" title="Ajouter au panier"
                    onClick={() => { cart.add({ type: 'work', id: w.id, label: w.title, price: w.current_price_xof }); toast('Ajouté au panier.') }}>
                    <Icon name={cart.has('work', w.id) ? 'check' : 'shopping-bag'} />
                  </button>
                )}
              </div>
              {!free && <div className="flex flex-wrap items-center gap-2 text-xs text-muted">{PAYMENT_METHODS.map((m) => <PayLogo key={m.value} method={m.value} size={26} />)}<span className="ml-1">Orange Money · MTN · Moov · Wave · Visa</span></div>}
            </div>
            {w.bundles.map((b: any) => (
              <div key={b.id} className="flex max-w-xl flex-wrap items-center gap-3 rounded-xl bg-blue-tint px-5 py-4 text-sm sm:flex-nowrap">
                <span><b>{b.title}</b> — {fcfa(b.price_xof)} au lieu de {fcfa(b.full_price_xof)}</span>
                <button className="btn btn-blue btn-sm ml-auto shrink-0" onClick={() => { cart.add({ type: 'bundle', id: b.id, label: b.title, price: b.price_xof }); nav('/paiement') }}>Prendre le pack</button>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Extrait gratuit : un bandeau d'appel vers le lecteur */}
      {freeSections.length > 0 && !w.owned && (
        <div className="container-x mt-16">
          <div className="relative flex flex-col items-start gap-5 overflow-hidden rounded-[22px] bg-blue-tint px-6 py-7 sm:flex-row sm:items-center md:px-10">
            <span className="pointer-events-none absolute inset-0 opacity-[.05]" style={{ backgroundImage: 'url(/mark-mono.svg)', backgroundSize: '72px 72px' }} />
            <span className="relative grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-white text-2xl text-blue shadow-sm"><Icon name="book-open-reader" /></span>
            <div className="relative flex-1">
              <b className="block text-[19px]">Goûtez avant de choisir</b>
              <span className="mt-1 block text-[15px] text-ink-soft">
                {freeSections.length === 1 ? 'Les premières pages sont' : `Les ${freeSections.length} premières ${w.unit_label}s sont`} en lecture libre, sans compte.
              </span>
            </div>
            <Link to={`/lire/${w.slug}?section=${freeSections[0].id}`} className="btn btn-blue relative shrink-0">Lire un extrait <Icon name="arrow-small-right" /></Link>
          </div>
        </div>
      )}

      {/* Barre d'achat collante en mobile (maquette 16f) */}
      {!free && !w.owned && (
        <div className="fixed inset-x-0 bottom-[84px] z-30 flex items-center gap-3.5 bg-[var(--card)] px-5 py-3 shadow-[0_-10px_30px_-14px_rgba(4,28,92,.3)] md:hidden">
          <div><div className="text-[12px] text-muted">Prix</div><b className="text-xl">{w.current_price_xof.toLocaleString('fr-FR')} F</b></div>
          <button className="btn btn-primary flex-1" onClick={buyNow}>Acheter</button>
        </div>
      )}
      <div className={`container-x grid gap-10 py-20 ${w.related.length ? 'lg:grid-cols-[minmax(0,1fr)_340px] lg:gap-14' : ''}`}>
        <Reviews work={w} onPosted={reload} />
        {w.related.length > 0 && <Related works={w.related} />}
      </div>
    </div>
  )
}

/** Colonne « À lire aussi » : cartes compactes couverture + titre + prix. */
function Related({ works }: { works: any[] }) {
  return (
    <aside aria-labelledby="related-title" className="lg:sticky lg:top-28 lg:self-start">
      <div className="text-xs font-semibold tracking-[.14em] text-orange">DU MÊME AUTEUR</div>
      <h2 id="related-title" className="mt-2 text-[26px]">À lire aussi</h2>
      <ul className="mt-6 grid gap-3">
        {works.map((r: any) => (
          <li key={r.id}>
            <Link to={`/livres/${r.slug}`} className="card group flex items-center gap-4 p-3.5 pr-5 transition hover:-translate-y-0.5 hover:ring-2 hover:ring-blue-tint">
              <div className="w-[64px] shrink-0 transition-transform duration-300 group-hover:-rotate-2"><WorkCover work={r} /></div>
              <div className="min-w-0 flex-1">
                <b className="block text-[15px] leading-snug">{r.title}</b>
                {r.sections_count > 0 && <span className="mt-0.5 block text-[13px] text-muted">{r.sections_count} {r.unit_label}s</span>}
                <span className={`mt-2 inline-block text-sm font-bold ${r.access_mode === 'paid' ? 'text-ink' : 'text-orange'}`}>{r.access_mode === 'paid' ? fcfa(r.current_price_xof) : 'Offert'}</span>
              </div>
              <Icon name="arrow-small-right" className="text-lg text-blue transition-transform group-hover:translate-x-1" />
            </Link>
          </li>
        ))}
      </ul>
    </aside>
  )
}

function initials(name: string) {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map((x) => x[0]).join('').toUpperCase() || 'L'
}

function Reviews({ work, onPosted }: { work: any; onPosted: () => void }) {
  const [rating, setRating] = useState(0)
  const [body, setBody] = useState('')
  const [msg, setMsg] = useState('')
  const [err, setErr] = useState<unknown>(null)
  const send = async () => {
    try {
      const r = await post(`/api/catalog/works/${work.slug}/reviews/`, { rating, body })
      setMsg(r.message)
      onPosted()
    } catch (e) {
      setErr(e)
    }
  }
  const reviews: any[] = work.reviews
  const n = work.rating.count || reviews.length
  const avg = work.rating.average
  const dist = [5, 4, 3, 2, 1].map((k) => [k, reviews.filter((r) => r.rating === k).length] as const)
  return (
    <section aria-labelledby="reviews-title">
      <div className="text-xs font-semibold tracking-[.14em] text-orange">CE QU'EN DISENT LES LECTEURS</div>
      <h2 id="reviews-title" className="mt-2 text-[26px]">Avis des lecteurs</h2>

      {n > 0 ? (
        <>
          <div className="card mt-6 grid items-center gap-6 p-6 sm:grid-cols-[auto_1fr] sm:gap-10">
            <div className="text-center sm:pr-10 sm:border-r sm:border-line">
              <div className="text-[52px] leading-none font-bold tracking-tight">{String(avg).replace('.', ',')}</div>
              <div className="mt-2 text-lg"><Stars value={avg} /></div>
              <div className="mt-1 text-sm text-muted">{n} avis</div>
            </div>
            <ul className="grid gap-1.5">
              {dist.map(([k, c]) => (
                <li key={k} className="flex items-center gap-3 text-sm">
                  <span className="w-6 tabular-nums text-muted">{k} ★</span>
                  <span className="h-2 flex-1 overflow-hidden rounded-full bg-paper"><span className="block h-full rounded-full bg-orange" style={{ width: `${reviews.length ? (c / reviews.length) * 100 : 0}%` }} /></span>
                  <span className="w-6 text-right tabular-nums text-muted">{c}</span>
                </li>
              ))}
            </ul>
          </div>
          <ul className="mt-4 grid gap-4 md:grid-cols-2">
            {reviews.map((r) => (
              <li key={r.id} className="card relative flex flex-col p-6">
                <span aria-hidden="true" className="absolute top-3 right-5 font-serif text-[56px] leading-none text-blue-tint">”</span>
                <Stars value={r.rating} />
                <blockquote className="mt-3 flex-1 font-serif text-[17px] leading-relaxed text-ink-soft">{r.body}</blockquote>
                <figcaption className="mt-5 flex items-center gap-3 border-t border-line pt-4">
                  <span className="grid h-9 w-9 place-items-center rounded-full bg-blue-tint text-xs font-bold text-blue">{initials(r.author)}</span>
                  <span className="text-sm"><b className="block">{r.author}</b>{r.created_at && <span className="text-muted">{dateFr(r.created_at)}</span>}</span>
                </figcaption>
              </li>
            ))}
          </ul>
        </>
      ) : (
        <div className="card relative mt-6 flex flex-col items-center overflow-hidden px-6 py-12 text-center">
          <span className="pointer-events-none absolute inset-0 opacity-[.04]" style={{ backgroundImage: 'url(/mark-mono.svg)', backgroundSize: '72px 72px' }} />
          <span className="relative grid h-14 w-14 place-items-center rounded-2xl bg-orange-tint text-2xl text-orange"><Icon name="comment-alt" /></span>
          <b className="relative mt-5 text-lg">Aucun avis pour l'instant</b>
          <p className="relative mt-2 max-w-sm text-[15px] leading-relaxed text-muted">
            {work.owned ? 'Vous avez lu ce livre : donnez le premier avis, il aidera les prochains lecteurs.' : 'Les avis sont laissés par les lecteurs qui ont le livre. Le premier pourrait être le vôtre.'}
          </p>
          <div className="relative mt-4 text-2xl tracking-[4px] text-line">★★★★★</div>
        </div>
      )}

      {work.owned && (
        msg ? <p className="card mt-6 flex items-center gap-3 p-5 text-ok"><Icon name="check" />{msg}</p> : (
          <div className="card mt-6 grid gap-4 p-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <b className="text-lg">Votre avis</b>
              <div className="flex gap-1" role="radiogroup" aria-label="Note">
                {[1, 2, 3, 4, 5].map((k) => (
                  <button key={k} type="button" role="radio" aria-checked={rating === k} aria-label={`${k} sur 5`} onClick={() => setRating(k)}
                    className={`text-[28px] leading-none transition-transform hover:scale-110 ${k <= rating ? 'text-orange' : 'text-line'}`}>★</button>
                ))}
              </div>
            </div>
            <textarea className="input min-h-28" value={body} onChange={(e) => setBody(e.target.value)} placeholder="Qu'avez-vous pensé du livre ?" />
            <ErrorNote error={err} />
            <button className="btn btn-blue justify-self-start" disabled={!rating} onClick={send}>Publier mon avis</button>
          </div>
        )
      )}
    </section>
  )
}
