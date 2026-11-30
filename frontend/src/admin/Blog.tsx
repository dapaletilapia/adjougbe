import { useMemo, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { ErrorNote, Field, Icon, initials, Spinner } from '../components/ui'
import { api, del, patch, post } from '../lib/api'
import { dateTime } from '../lib/format'
import { useApi } from '../lib/hooks'
import { useToast } from '../lib/toast'
import { AdminPage, ChoiceCards, Confirm, Counter, FilterSelect, ImageDrop, ListToolbar, Pager, Pills, SideSection, StatusChip, TableWrap, Tabs, TagInput, toFormData, ToggleRow, useEditor, useList } from './kit'
import { RichEditor } from './RichEditor'
import { ArticleBanner, BANNER_POSITIONS, PostBanner, type Banner } from '../components/ArticleBanner'

const KINDS: [string, string][] = [['punchline', 'Punchline du jour'], ['papo', 'Papo de Tiékar'], ['article', 'Article'], ['media', 'Vidéo / audio'], ['event', 'Annonce / événement']]

function postState(p: any) {
  if (p.status === 'draft') return { status: 'draft', label: 'Brouillon' }
  if (!p.is_live) return { status: 'upcoming', label: `Programmé ${dateTime(p.published_at)}` }
  return { status: 'published', label: 'Publié' }
}

export function BlogList() {
  const [params, setParams] = useSearchParams()
  const tab = params.get('onglet') ?? 'articles'
  const setTab = (v: string) => { const p = new URLSearchParams(); if (v !== 'articles') p.set('onglet', v); setParams(p, { replace: true }) }
  return (
    <AdminPage title="Blog" search actions={<Link to="/admin/blog/nouveau" className="btn btn-primary !min-h-[42px]">+ Nouvel article</Link>}>
      <Tabs value={tab === 'moderation' ? 'articles' : tab} onChange={setTab} tabs={[
        { value: 'articles', label: 'Articles et modération' }, { value: 'calendar', label: 'Calendrier éditorial' },
        { value: 'reviews', label: 'Avis sur les livres' }, { value: 'categories', label: 'Catégories' },
      ]} />
      {(tab === 'articles' || tab === 'moderation') && (
        <div className="grid gap-4 xl:grid-cols-[1.5fr_1fr]">
          <PostTable />
          <CommentQueue />
        </div>
      )}
      {tab === 'calendar' && <Calendar />}
      {tab === 'reviews' && <ReviewsModeration />}
      {tab === 'categories' && <Categories />}
    </AdminPage>
  )
}

function PostTable() {
  const list = useList('/api/backoffice/posts/')
  const counts = useApi<Record<string, number>>('/api/backoffice/posts/counts/')
  const c = counts.data ?? {}
  const state = list.params.get('state') ?? ''
  return (
    <section className="grid content-start gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <Pills value={state} onChange={(v) => list.setParam('state', v)} options={[
          ['', `Tous · ${c.all ?? 0}`], ['live', 'Publiés'], ['scheduled', `Programmés · ${c.scheduled ?? 0}`], ['draft', `Brouillons · ${c.draft ?? 0}`],
        ]} />
        <FilterSelect list={list} name="kind" label="Toutes les rubriques" options={KINDS} />
      </div>
      {list.loading ? <Spinner /> : !list.data?.results.length ? <p className="card p-8 text-muted">Aucune publication.</p> : (
        <ul className="grid gap-2.5">
          {list.data.results.map((p: any) => {
            const st = postState(p)
            return (
              <li key={p.id}>
                <Link to={`/admin/blog/${p.id}`} className="card flex items-center gap-4 p-3.5 hover:ring-2 hover:ring-blue-tint">
                  {p.cover ? <img src={p.cover} alt="" className="h-14 w-20 shrink-0 rounded-lg object-cover" />
                    : <span className="grid h-14 w-20 shrink-0 place-items-center rounded-lg text-xl text-white" style={{ background: 'var(--grad-navy)' }}>{p.kind === 'punchline' ? '«' : <Icon name="document" />}</span>}
                  <span className="min-w-0 flex-1">
                    <b className="block truncate text-sm">{p.kind === 'punchline' ? `« ${p.quote} »` : p.title}</b>
                    <span className="text-xs text-muted">
                      {p.category?.name ?? KINDS.find((k) => k[0] === p.kind)?.[1]} · {st.status === 'upcoming' ? dateTime(p.published_at) : `${p.view_count} vues`}
                      {p.pending_comments > 0 && <> · <span className="text-orange">{p.pending_comments} à modérer</span></>}
                    </span>
                  </span>
                  <StatusChip status={st.status} label={st.status === 'upcoming' ? 'Programmé' : st.label} />
                </Link>
              </li>
            )
          })}
        </ul>
      )}
      <Pager list={list} />
    </section>
  )
}

const SPAM = /(gagne[rz]?|cliquez|bitcoin|crypto|whatsapp\s*\+|https?:\/\/|000\s?000)/i

/** File de modération des commentaires (colonne de droite de la maquette 15g). */
function CommentQueue() {
  const { data, reload } = useApi('/api/backoffice/comments/?status=pending&page_size=50')
  const [reply, setReply] = useState<Record<number, string>>({})
  const toast = useToast()
  const set = async (id: number, status: string) => { await patch(`/api/backoffice/comments/${id}/`, { status }); reload() }
  const items = data?.results ?? []
  return (
    <section className="card h-max p-5">
      <div className="mb-3 flex items-center gap-2">
        <h2 className="text-[15px] font-semibold">Commentaires à modérer</h2>
        <span className="ml-auto grid h-6 min-w-6 place-items-center rounded-full bg-orange px-1.5 text-xs font-bold text-white">{items.length}</span>
      </div>
      {items.length === 0 && <p className="text-sm text-muted">Tout est à jour.</p>}
      <ul className="grid gap-3">
        {items.map((c: any) => {
          const spam = SPAM.test(c.body)
          return (
            <li key={c.id} className={`rounded-xl p-3.5 text-[14px] ${spam ? 'bg-[#FFF4EF]' : 'bg-paper'}`}>
              <div className="flex gap-2.5">
                <span className="avatar h-8 w-8 text-[12px]">{initials(c.author)}</span>
                <div className="min-w-0 flex-1">
                  <p className="text-xs text-muted"><b className="text-ink">{c.author}</b> · sur « {c.post_title} »</p>
                  <p className="mt-1 leading-relaxed">{c.body}</p>
                  {spam && <span className="chip chip-danger mt-1.5">Spam probable</span>}
                  <div className="mt-2.5 flex gap-1.5">
                    <button className="flex-1 rounded-lg bg-ok py-2 font-semibold text-white" onClick={() => set(c.id, 'approved')}>Valider</button>
                    <button className="flex-1 rounded-lg border border-line bg-[var(--card)] py-2" onClick={() => set(c.id, 'rejected')}>Refuser</button>
                  </div>
                  <div className="mt-2 flex gap-1.5">
                    <input className="input !min-h-9 !bg-[var(--card)] text-xs" placeholder="Répondre en tant qu'auteur…" value={reply[c.id] ?? ''} onChange={(e) => setReply({ ...reply, [c.id]: e.target.value })} />
                    <button className="btn btn-blue btn-sm" disabled={!reply[c.id]} onClick={async () => {
                      await post(`/api/backoffice/comments/${c.id}/reply/`, { body: reply[c.id] }); setReply({ ...reply, [c.id]: '' }); reload(); toast('Réponse publiée.')
                    }}>Répondre</button>
                  </div>
                </div>
              </div>
            </li>
          )
        })}
      </ul>
      <Link to="/admin/moderation" className="mt-3 block text-[14px] font-semibold text-blue">Historique de modération</Link>
    </section>
  )
}

/** Vue mensuelle des publications ; glisser-déposer une publication sur un autre jour la reprogramme. */
function Calendar() {
  const [month, setMonth] = useState(() => { const d = new Date(); d.setDate(1); return d })
  const from = new Date(month.getFullYear(), month.getMonth(), 1)
  const to = new Date(month.getFullYear(), month.getMonth() + 1, 0)
  const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
  const { data, reload } = useApi(`/api/backoffice/posts/?from=${iso(from)}&to=${iso(to)}&page_size=200&ordering=published_at`)
  const toast = useToast()
  const days = useMemo(() => {
    const out: (Date | null)[] = Array((from.getDay() + 6) % 7).fill(null)
    for (let i = 1; i <= to.getDate(); i++) out.push(new Date(month.getFullYear(), month.getMonth(), i))
    return out
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [month])
  const move = async (id: string, day: Date) => {
    const p = data?.results.find((x: any) => String(x.id) === id)
    if (!p) return
    const old = new Date(p.published_at)
    const nd = new Date(day.getFullYear(), day.getMonth(), day.getDate(), old.getHours(), old.getMinutes())
    await patch(`/api/backoffice/posts/${id}/`, { published_at: nd.toISOString() })
    toast('Publication reprogrammée.')
    reload()
  }
  return (
    <div className="grid gap-3">
      <div className="flex items-center gap-3">
        <button className="btn btn-ghost btn-sm" onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() - 1, 1))}>‹</button>
        <h2 className="min-w-48 text-center text-lg capitalize">{month.toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' })}</h2>
        <button className="btn btn-ghost btn-sm" onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() + 1, 1))}>›</button>
      </div>
      <div className="grid grid-cols-7 gap-1 text-xs text-muted">{['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim'].map((d) => <span key={d} className="px-2">{d}</span>)}</div>
      <div className="grid grid-cols-7 gap-1">
        {days.map((d, i) => (
          <div key={i} className={`min-h-28 rounded-lg p-1.5 ${d ? 'border border-line bg-[var(--card)]' : ''}`}
            onDragOver={(e) => d && e.preventDefault()} onDrop={(e) => d && move(e.dataTransfer.getData('text/plain'), d)}>
            {d && <span className="text-xs text-muted">{d.getDate()}</span>}
            {d && data?.results.filter((p: any) => new Date(p.published_at).toDateString() === d.toDateString()).map((p: any) => (
              <Link key={p.id} to={`/admin/blog/${p.id}`} draggable onDragStart={(e) => e.dataTransfer.setData('text/plain', String(p.id))}
                className={`mt-1 block truncate rounded px-1.5 py-1 text-[.72rem] ${p.kind === 'punchline' ? 'bg-blue text-white' : p.status === 'draft' ? 'bg-mist' : 'bg-orange/15'}`}>
                {p.kind === 'punchline' ? p.quote : p.title}
              </Link>
            ))}
          </div>
        ))}
      </div>
      <p className="text-sm text-muted">Glissez une publication sur un autre jour pour la reprogrammer.</p>
    </div>
  )
}

function Categories() {
  const { data, reload } = useApi<any[]>('/api/backoffice/categories/')
  const [name, setName] = useState('')
  return (
    <div className="grid max-w-lg gap-3">
      <div className="flex gap-2">
        <input className="input" placeholder="Nouvelle catégorie" value={name} onChange={(e) => setName(e.target.value)} />
        <button className="btn btn-dark" disabled={!name} onClick={async () => {
          await post('/api/backoffice/categories/', { name, slug: name.toLowerCase().normalize('NFD').replace(/[^\w]+/g, '-').replace(/^-|-$/g, '') })
          setName(''); reload()
        }}>Ajouter</button>
      </div>
      <ul className="divide-y divide-line">
        {data?.map((c) => (
          <li key={c.id} className="flex items-center py-2"><span className="flex-1">{c.name}</span>
            <Confirm text="Supprimer ?" danger onConfirm={async () => { await del(`/api/backoffice/categories/${c.id}/`); reload() }}><button className="text-sm text-danger">Supprimer</button></Confirm>
          </li>
        ))}
      </ul>
    </div>
  )
}

const local = (iso: string) => { const d = new Date(iso); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 16) }

export function PostEdit() {
  const { id } = useParams()
  const isNew = id === 'nouveau'
  const { data, loading } = useApi(isNew ? null : `/api/backoffice/posts/${id}/`)
  const kind = useSearchParams()[0].get('type') ?? 'punchline'
  if (!isNew && (loading || !data)) return <Spinner />
  const p = isNew ? { title: '', kind, excerpt: '', body: '', quote: '', media_url: '', banners: [], category: null, tags: [], status: 'draft', published_at: new Date().toISOString(), members_only: false, allow_comments: true, seo_description: '' } : data
  return <PostForm key={p.id ?? 'new'} post={p} />
}

function PostForm({ post: p }: { post: any }) {
  const ed = useEditor({ ...p, category_id: p.category?.id ?? null, tag_names: p.tags.map((t: any) => t.name).join(', ') })
  const cats = useApi<any[]>('/api/backoffice/categories/')
  const [cover, setCover] = useState<File | null>(null)
  const nav = useNavigate()
  const toast = useToast()
  const v = ed.v
  const save = (status?: string) => ed.run(async () => {
    const body: any = {
      title: v.kind === 'punchline' && !v.title ? `Punchline du ${new Date(v.published_at).toLocaleDateString('fr-FR')}` : v.title,
      kind: v.kind, excerpt: v.excerpt || (v.kind === 'punchline' ? v.quote.slice(0, 300) : ''), body: v.body, quote: v.quote,
      media_url: v.media_url, banners: v.banners ?? [], category_id: v.category_id, status: status ?? v.status, published_at: v.published_at,
      members_only: v.members_only, allow_comments: v.allow_comments, seo_description: v.seo_description,
      tag_names: v.tag_names.split(',').map((t: string) => t.trim()).filter(Boolean),
    }
    const saved = v.id ? await patch(`/api/backoffice/posts/${v.id}/`, body) : await post('/api/backoffice/posts/', body)
    if (cover) await api(`/api/backoffice/posts/${saved.id}/`, { method: 'PATCH', body: toFormData({ cover }) })
    toast(body.status === 'draft' ? 'Brouillon enregistré.' : new Date(body.published_at) > new Date() ? 'Publication programmée.' : 'Publié.')
    if (!v.id) nav(`/admin/blog/${saved.id}`, { replace: true }); else ed.setV({ ...v, ...saved, category_id: saved.category?.id ?? null, tag_names: saved.tags.map((t: any) => t.name).join(', ') })
  }).catch(() => {})
  const future = new Date(v.published_at) > new Date()
  const punch = v.kind === 'punchline'
  const coverUrl = cover ? URL.createObjectURL(cover) : v.cover
  const state = !v.id ? ['Nouvelle', 'chip'] : v.status === 'draft' ? ['Brouillon', 'chip'] : future ? ['Programmée', 'chip chip-blue'] : ['En ligne', 'chip chip-ok']
  return (
    <AdminPage crumb={<Link to="/admin/blog">Blog /</Link>} title={v.id ? 'Modifier la publication' : 'Nouvelle publication'}
      intro={<span className="flex flex-wrap items-center gap-3"><span className={state[1]}>{state[0]}</span>{v.id && v.is_live && <Link to={`/blog/${v.slug}`} target="_blank" className="link inline-flex items-center gap-1.5"><Icon name="eye" /> Voir en ligne</Link>}</span>}
      actions={<>
        {v.id && <Confirm text="Supprimer ?" danger onConfirm={async () => { await del(`/api/backoffice/posts/${v.id}/`); nav('/admin/blog') }}><button className="btn btn-ghost btn-sm text-danger" aria-label="Supprimer"><Icon name="trash" /></button></Confirm>}
        <button className="btn btn-ghost btn-sm" onClick={() => save('draft')} disabled={ed.busy}>Enregistrer le brouillon</button>
        <button className="btn btn-primary btn-sm shadow-orange" onClick={() => save('published')} disabled={ed.busy}><Icon name={future ? 'clock' : 'paper-plane'} /> {future ? 'Programmer' : 'Publier'}</button>
      </>}>
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_340px]">
        <div className="grid min-w-0 content-start gap-6">
          <section>
            <p className="mb-2.5 text-[13px] font-semibold tracking-[.08em] text-muted uppercase">Type de publication</p>
            <ChoiceCards label="Type de publication" value={v.kind} onChange={(k) => ed.set('kind', k)} options={KIND_CARDS} />
          </section>

          {punch ? (
            <section className="overflow-hidden rounded-[22px] text-white shadow-[0_30px_60px_-34px_rgba(4,28,92,.7)]" style={{ background: 'linear-gradient(125deg,#041C5C 0%,#0A3A9E 45%,#1560DC 100%)' }}>
              <div className="relative p-7 md:p-10">
                <span className="pointer-events-none absolute inset-0 opacity-[.06]" style={{ backgroundImage: 'url(/mark-mono.svg)', backgroundSize: '80px 80px' }} />
                <div className="relative flex items-center justify-between gap-3 text-[13px] text-white/75"><span className="font-semibold tracking-[.14em] uppercase">La punchline du jour</span><Counter value={v.quote} max={280} /></div>
                <textarea aria-label="La punchline" className="input-bare relative mt-4 min-h-[150px] font-serif text-[26px] leading-snug !text-white placeholder:!text-white/40 md:text-[30px]" maxLength={280}
                  placeholder="« Écrivez ici la phrase du jour… »" value={v.quote} onChange={(e) => ed.set('quote', e.target.value)} />
                {ed.fe('quote') && <p className="relative mt-2 text-sm text-peach">{ed.fe('quote')}</p>}
                <p className="relative mt-4 text-[13px] text-white/70">Un visuel prêt à partager (WhatsApp, Instagram, TikTok) est créé automatiquement à l'enregistrement.</p>
              </div>
            </section>
          ) : (
            <section className="card overflow-hidden">
              <div className="grid gap-2 px-6 pt-7 md:px-10">
                <textarea aria-label="Titre" rows={1} className="input-bare text-[28px] leading-tight font-bold md:text-[34px]" placeholder="Titre de l'article"
                  value={v.title} onChange={(e) => { ed.set('title', e.target.value); e.target.style.height = 'auto'; e.target.style.height = e.target.scrollHeight + 'px' }} />
                {ed.fe('title') && <span className="err">{ed.fe('title')}</span>}
                <textarea aria-label="Chapeau" rows={2} maxLength={300} className="input-bare text-[17px] leading-relaxed text-ink-soft" placeholder="Chapeau : deux phrases qui donnent envie de lire (affichées dans les listes)."
                  value={v.excerpt} onChange={(e) => ed.set('excerpt', e.target.value)} />
                <div className="flex justify-end pb-3"><Counter value={v.excerpt} max={300} /></div>
                {v.kind === 'media' && (
                  <label className="input-icon mb-5"><Icon name="play-alt" /><input className="input" type="url" placeholder="Lien de la vidéo ou du fichier audio (YouTube, SoundCloud…)" value={v.media_url} onChange={(e) => ed.set('media_url', e.target.value)} /></label>
                )}
              </div>
              <RichEditor bare value={v.body} onChange={(html) => ed.set('body', html)} />
            </section>
          )}
          {!punch && <BannersEditor value={v.banners ?? []} onChange={(b) => ed.set('banners', b)} />}
          <ErrorNote error={ed.err} />
        </div>

        <aside className="grid content-start gap-4 xl:sticky xl:top-24 xl:self-start">
          <SideSection title="Publication" icon="calendar">
            <Field label="Date et heure" hint={future ? 'Date future : la publication partira toute seule à cette heure-là.' : 'Choisissez une date future pour programmer.'}>
              <input className="input" type="datetime-local" value={local(v.published_at)} onChange={(e) => e.target.value && ed.set('published_at', new Date(e.target.value).toISOString())} />
            </Field>
            <div className="divide-y divide-line">
              <ToggleRow label="Réservé aux membres" hint="Seuls les lecteurs connectés voient le texte complet." checked={v.members_only} onChange={(x) => ed.set('members_only', x)} />
              <ToggleRow label="Commentaires" hint="Publiés après votre validation." checked={v.allow_comments} onChange={(x) => ed.set('allow_comments', x)} />
            </div>
          </SideSection>

          {!punch && (
            <SideSection title="Image d'en-tête" icon="picture">
              <ImageDrop url={v.cover} file={cover} onFile={setCover} onClear={cover ? () => setCover(null) : undefined} hint="1600 × 900 px conseillé. Sans image, un visuel aux couleurs de la rubrique est utilisé." />
            </SideSection>
          )}

          <SideSection title="Classement" icon="folder">
            <Field label="Catégorie">
              <select className="input" value={v.category_id ?? ''} onChange={(e) => ed.set('category_id', e.target.value ? Number(e.target.value) : null)}>
                <option value="">Aucune</option>{cats.data?.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </Field>
            <div className="field"><span>Étiquettes</span><TagInput label="Étiquettes" value={v.tag_names} onChange={(x) => ed.set('tag_names', x)} /><small>Entrée ou virgule pour ajouter.</small></div>
          </SideSection>

          <SideSection title="Référencement Google" icon="search-alt" action={<Counter value={v.seo_description} max={160} />}>
            <textarea aria-label="Description pour Google" className="input !min-h-[84px]" rows={3} maxLength={160} placeholder="Une phrase qui résume la publication." value={v.seo_description} onChange={(e) => ed.set('seo_description', e.target.value)} />
            <div className="rounded-xl bg-paper p-3.5">
              <span className="block truncate text-[12px] text-ok">{window.location.host}/blog/{v.slug || '…'}</span>
              <b className="mt-0.5 line-clamp-1 block text-[15px] font-medium text-[#1a0dab]">{punch ? 'Punchline du jour — Adjougbe' : v.title || 'Titre de l’article'}</b>
              <span className="mt-0.5 line-clamp-2 block text-[12.5px] text-ink-soft">{v.seo_description || v.excerpt || (punch ? v.quote : 'La description apparaîtra ici.')}</span>
            </div>
          </SideSection>

          <SideSection title="Aperçu WhatsApp" icon="share">
            <div className="rounded-2xl bg-[#E7FFDB] p-2">
              <div className="overflow-hidden rounded-xl bg-white shadow-sm">
                {coverUrl ? <img src={coverUrl} alt="" className="h-32 w-full object-cover" />
                  : <div className="h-32"><PostBanner p={{ ...v, cover: null }} size="card" /></div>}
                <div className="p-3 text-[12.5px]"><b className="line-clamp-2 block text-ink">{punch ? 'Punchline du jour — Adjougbe' : v.title || 'Titre de l’article'}</b><span className="text-muted">{window.location.host}</span></div>
              </div>
            </div>
            {v.id && punch && (
              <div className="flex flex-wrap gap-2">
                <a href={`/api/blog/posts/${v.slug}/card.png?download=1`} className="btn btn-ghost btn-sm"><Icon name="download" /> Carré</a>
                <a href={`/api/blog/posts/${v.slug}/card.png?format=story&download=1`} className="btn btn-ghost btn-sm"><Icon name="download" /> Story</a>
              </div>
            )}
          </SideSection>
        </aside>
      </div>
    </AdminPage>
  )
}

const KIND_CARDS = [
  { value: 'punchline', label: 'Punchline du jour', icon: 'quote-right' },
  { value: 'papo', label: 'Papo de Tiékar', icon: 'comment-alt' },
  { value: 'article', label: 'Article', icon: 'document' },
  { value: 'media', label: 'Vidéo / audio', icon: 'play-alt' },
  { value: 'event', label: 'Annonce', icon: 'megaphone' },
]

export function Moderation() {
  const [tab, setTab] = useState('comments')
  return (
    <AdminPage crumb={<Link to="/admin/blog">Blog /</Link>} title="Historique de modération">
      <Tabs value={tab} onChange={setTab} tabs={[{ value: 'comments', label: 'Commentaires du blog' }, { value: 'reviews', label: 'Avis sur les livres' }]} />
      {tab === 'comments' ? <CommentsModeration /> : <ReviewsModeration />}
    </AdminPage>
  )
}

function CommentsModeration() {
  const list = useList('/api/backoffice/comments/', {})
  const [sel, setSel] = useState<number[]>([])
  const [reply, setReply] = useState<Record<number, string>>({})
  const toast = useToast()
  const bulk = async (status: string) => { await post('/api/backoffice/comments/bulk/', { ids: sel, status }); setSel([]); list.reload(); toast('Commentaires mis à jour.') }
  const labels: Record<string, string> = { pending: 'En attente', approved: 'Publié', rejected: 'Refusé' }
  return (
    <>
      <ListToolbar list={list}>
        <FilterSelect list={list} name="status" label="Tous" options={[['pending', 'En attente'], ['approved', 'Publiés'], ['rejected', 'Refusés']]} />
        {sel.length > 0 && <>
          <button className="btn btn-dark btn-sm" onClick={() => bulk('approved')}>Publier ({sel.length})</button>
          <button className="btn btn-ghost btn-sm" onClick={() => bulk('rejected')}>Refuser ({sel.length})</button>
        </>}
      </ListToolbar>
      <TableWrap loading={list.loading} empty={!list.data?.results.length}>
        <ul className="divide-y divide-line">
          {list.data?.results.map((c: any) => (
            <li key={c.id} className="grid gap-2 p-4">
              <div className="flex flex-wrap items-center gap-3 text-sm">
                <input type="checkbox" className="accent-orange" aria-label="Sélectionner" checked={sel.includes(c.id)} onChange={(e) => setSel(e.target.checked ? [...sel, c.id] : sel.filter((x) => x !== c.id))} />
                <strong>{c.author}</strong><span className="text-muted">{c.author_email}</span>
                <span className="text-muted">sur <Link to={`/blog/${c.post_slug}`} target="_blank" className="link">{c.post_title}</Link> · {dateTime(c.created_at)}</span>
                <StatusChip status={c.status} label={labels[c.status]} />
              </div>
              <p className="whitespace-pre-line">{c.body}</p>
              <div className="flex flex-wrap items-center gap-2">
                {c.status !== 'approved' && <button className="btn btn-dark btn-sm" onClick={async () => { await patch(`/api/backoffice/comments/${c.id}/`, { status: 'approved' }); list.reload() }}>Publier</button>}
                {c.status !== 'rejected' && <button className="btn btn-ghost btn-sm" onClick={async () => { await patch(`/api/backoffice/comments/${c.id}/`, { status: 'rejected' }); list.reload() }}>Refuser</button>}
                {!c.is_author_reply && (
                  <span className="flex min-w-64 flex-1 gap-2">
                    <input className="input !min-h-9" placeholder="Répondre en tant qu'auteur…" value={reply[c.id] ?? ''} onChange={(e) => setReply({ ...reply, [c.id]: e.target.value })} />
                    <button className="btn btn-blue btn-sm" disabled={!reply[c.id]} onClick={async () => { await post(`/api/backoffice/comments/${c.id}/reply/`, { body: reply[c.id] }); setReply({ ...reply, [c.id]: '' }); list.reload(); toast('Réponse publiée.') }}>Répondre</button>
                  </span>
                )}
              </div>
            </li>
          ))}
        </ul>
      </TableWrap>
      <Pager list={list} />
    </>
  )
}

function ReviewsModeration() {
  const list = useList('/api/backoffice/reviews/')
  const labels: Record<string, string> = { pending: 'En attente', approved: 'Publié', rejected: 'Refusé' }
  const set = async (id: number, status: string) => { await patch(`/api/backoffice/reviews/${id}/`, { status }); list.reload() }
  return (
    <>
      <ListToolbar list={list}><FilterSelect list={list} name="status" label="Tous" options={[['pending', 'En attente'], ['approved', 'Publiés'], ['rejected', 'Refusés']]} /></ListToolbar>
      <TableWrap loading={list.loading} empty={!list.data?.results.length}>
        <table className="table">
          <tbody>
            {list.data?.results.map((r: any) => (
              <tr key={r.id}>
                <td><strong>{r.author}</strong><br /><span className="text-xs text-muted">{r.work_title} · {dateTime(r.created_at)}</span></td>
                <td className="text-orange">{'★'.repeat(r.rating)}</td>
                <td className="max-w-md">{r.body}</td>
                <td><StatusChip status={r.status} label={labels[r.status]} /></td>
                <td className="whitespace-nowrap text-right">
                  {r.status !== 'approved' && <button className="link text-sm" onClick={() => set(r.id, 'approved')}>Publier</button>}
                  {r.status !== 'rejected' && <button className="ml-3 text-sm text-danger" onClick={() => set(r.id, 'rejected')}>Refuser</button>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </TableWrap>
    </>
  )
}


const EMPTY_BANNER: Banner = { position: 'fin', image: '', title: '', text: '', cta: '', link: '' }

/** Bannières de l'article : promouvoir une œuvre, une formation ou un événement au fil du texte. */
function BannersEditor({ value, onChange }: { value: Banner[]; onChange: (b: Banner[]) => void }) {
  const toast = useToast()
  const [busy, setBusy] = useState<number | null>(null)
  const set = (i: number, k: keyof Banner, x: string) => onChange(value.map((b, j) => (j === i ? { ...b, [k]: x } : b)))
  const move = (i: number, d: number) => { const n = [...value]; [n[i], n[i + d]] = [n[i + d], n[i]]; onChange(n) }
  const upload = async (i: number, f?: File) => {
    if (!f) return
    setBusy(i)
    try {
      const r = await api('/api/backoffice/media/', { method: 'POST', body: toFormData({ file: f }) })
      set(i, 'image', r.url)
    } catch (e) { toast((e as Error).message) } finally { setBusy(null) }
  }
  return (
    <section className="card grid gap-4 p-5 md:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div><b className="block">Bannières</b><span className="text-sm text-muted">Mettez en avant une œuvre, une formation ou un événement dans l'article (4 maximum).</span></div>
        {value.length < 4 && <button type="button" className="btn btn-ghost btn-sm" onClick={() => onChange([...value, { ...EMPTY_BANNER }])}><Icon name="plus" /> Ajouter une bannière</button>}
      </div>
      {value.map((b, i) => (
        <div key={i} className="grid gap-4 rounded-xl bg-paper p-4 lg:grid-cols-[1fr_1fr]">
          <div className="grid content-start gap-3">
            <div className="flex items-center gap-2">
              <select className="input" aria-label="Emplacement" value={b.position} onChange={(e) => set(i, 'position', e.target.value)}>
                {BANNER_POSITIONS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
              </select>
              <button type="button" className="btn btn-ghost btn-sm" disabled={i === 0} onClick={() => move(i, -1)} aria-label="Monter"><Icon name="arrow-small-up" /></button>
              <button type="button" className="btn btn-ghost btn-sm" disabled={i === value.length - 1} onClick={() => move(i, 1)} aria-label="Descendre"><Icon name="arrow-small-down" /></button>
              <Confirm text="Retirer cette bannière ?" danger onConfirm={() => onChange(value.filter((_, j) => j !== i))}><button type="button" className="btn btn-ghost btn-sm text-danger" aria-label="Retirer"><Icon name="trash" /></button></Confirm>
            </div>
            <div className="field"><span>Image</span>
              <ImageDrop url={b.image} onFile={(f) => upload(i, f)} onClear={b.image ? () => set(i, 'image', '') : undefined} busy={busy === i} aspect="aspect-[3/1]" hint="Facultative. Seule, elle s'affiche en pleine largeur." />
            </div>
            <Field label="Titre"><input className="input" maxLength={120} value={b.title} onChange={(e) => set(i, 'title', e.target.value)} placeholder="Les Punchlines — Tome 2 est disponible" /></Field>
            <Field label="Texte"><textarea className="input" rows={2} maxLength={240} value={b.text} onChange={(e) => set(i, 'text', e.target.value)} /></Field>
            <div className="grid gap-3 sm:grid-cols-[1fr_1.4fr]">
              <Field label="Bouton"><input className="input" maxLength={40} value={b.cta} onChange={(e) => set(i, 'cta', e.target.value)} placeholder="Lire l'extrait" /></Field>
              <Field label="Lien" hint="/livres/… ou https://…"><input className="input" value={b.link} onChange={(e) => set(i, 'link', e.target.value)} placeholder="/livres/les-punchlines-tome-2" /></Field>
            </div>
          </div>
          <div className="min-w-0">
            <span className="text-[13px] font-semibold text-muted">Aperçu</span>
            {b.title || b.image ? <ArticleBanner b={b} /> : <p className="mt-3 text-sm text-faint">Ajoutez un titre ou une image.</p>}
          </div>
        </div>
      ))}
    </section>
  )
}
