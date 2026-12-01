import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { ErrorNote, Field, Icon, Spinner, WorkCover } from '../components/ui'
import { api, del, patch, post } from '../lib/api'
import { fcfa } from '../lib/format'
import { useApi } from '../lib/hooks'
import { useToast } from '../lib/toast'
import { AdminPage, Affix, ChoiceCards, ColorField, Confirm, Counter, Drawer, FormSection, ImageDrop, SaveBar, TableWrap, Tabs, ToggleRow, toFormData, useEditor } from './kit'

const ACCESS = [['paid', 'Payant'], ['free_form', 'Gratuit avec formulaire'], ['free_account', 'Gratuit avec compte'], ['public', 'Extrait public (sans compte)']]
const STATUS = [['draft', 'Brouillon'], ['published', 'Publié'], ['preorder', 'Précommande'], ['archived', 'Archivé']]

export function WorksList() {
  const { data, loading, error } = useApi('/api/backoffice/works/')
  const statusLabel: Record<string, [string, string]> = { published: ['En vente', 'chip-ok'], draft: ['Brouillon', ''], preorder: ['Précommande', 'chip-blue'], archived: ['Archivé', ''] }
  return (
    <AdminPage title="Œuvres" search actions={<Link to="/admin/oeuvres/nouvelle" className="btn btn-primary !min-h-[42px]">+ Nouvelle œuvre</Link>}>
      {loading ? <Spinner /> : error ? <ErrorNote error={error} /> : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {data?.results.map((w: any) => {
            const free = w.access_mode !== 'paid'
            const [lbl, tone] = free && w.status === 'published' ? ['Offerte', 'chip-orange'] : statusLabel[w.status] ?? [w.status, '']
            return (
              <article key={w.id} className="card flex gap-4 p-4">
                <Link to={`/admin/oeuvres/${w.id}`} className="block w-[84px] shrink-0 sm:w-[100px]"><WorkCover work={w} size="sm" /></Link>
                <div className="flex min-w-0 flex-1 flex-col">
                  <span className={`chip ${tone} self-start`}>{lbl}</span>
                  <Link to={`/admin/oeuvres/${w.id}`} className="mt-2 text-[15px] leading-snug font-bold">{w.title}</Link>
                  <dl className="mt-3 grid grid-cols-3 gap-2 text-center">
                    <div className="rounded-lg bg-paper py-2"><dd className="text-sm font-bold">{free ? '0 F' : `${(w.promo_price_xof ?? w.price_xof).toLocaleString('fr-FR')} F`}</dd><dt className="text-[12px] text-muted">Prix</dt></div>
                    <div className="rounded-lg bg-paper py-2"><dd className="text-sm font-bold">{free ? w.readers_count : w.sales_count}</dd><dt className="text-[12px] text-muted">{free ? 'Lecteurs' : 'Ventes'}</dt></div>
                    <div className="rounded-lg bg-paper py-2"><dd className="text-sm font-bold">{w.sections_count}</dd><dt className="text-[12px] text-muted">{w.kind === 'punchlines' ? 'Séries' : 'Histoires'}</dt></div>
                  </dl>
                  <div className="mt-auto flex flex-wrap gap-2 pt-3 text-[14px]">
                    <Link to={`/admin/oeuvres/${w.id}`} className="btn btn-blue btn-sm flex-1">Modifier</Link>
                    <a href={`/livres/${w.slug}`} target="_blank" rel="noreferrer" className="btn btn-ghost btn-sm flex-1">Aperçu</a>
                  </div>
                </div>
              </article>
            )
          })}
        </div>
      )}
      <BundlesAndPromos />
    </AdminPage>
  )
}

function BundlesAndPromos() {
  const bundles = useApi('/api/backoffice/bundles/')
  const works = useApi('/api/backoffice/works/')
  const [editing, setEditing] = useState<any>(null)
  return (
    <section className="grid gap-3">
      {bundles.data?.map((b: any) => (
        <div key={b.id} className="card-navy flex flex-wrap items-center gap-4 p-5">
          <span className="grid h-12 w-12 place-items-center rounded-xl bg-orange text-xl font-bold">%</span>
          <div className="flex-1">
            <b className="text-[15px]">{b.title} {!b.is_active && <span className="chip ml-2">Inactif</span>}</b>
            <div className="text-[14px] opacity-80">{fcfa(b.price_xof)} au lieu de {b.full_price_xof.toLocaleString('fr-FR')}</div>
          </div>
          <button className="btn btn-sm bg-white text-blue-dark" onClick={() => setEditing(b)}>Gérer le pack</button>
        </div>
      ))}
      <button className="justify-self-start text-sm font-semibold text-blue" onClick={() => setEditing({ title: '', slug: '', description: '', work_ids: [], price_xof: 0, is_active: true })}>+ Créer un pack</button>
      <Drawer open={!!editing} onClose={() => setEditing(null)} title={editing?.id ? 'Modifier le pack' : 'Nouveau pack'}>
        {editing && <BundleForm key={editing.id ?? 'new'} bundle={editing} works={works.data?.results ?? []} onDone={() => { setEditing(null); bundles.reload() }} />}
      </Drawer>
    </section>
  )
}

function BundleForm({ bundle, works, onDone }: { bundle: any; works: any[]; onDone: () => void }) {
  const ed = useEditor(bundle)
  const save = () => ed.run(async () => {
    const body = { ...ed.v, slug: ed.v.slug || ed.v.title.toLowerCase().normalize('NFD').replace(/[^\w]+/g, '-').replace(/^-|-$/g, '') }
    if (ed.v.id) await patch(`/api/backoffice/bundles/${ed.v.id}/`, body); else await post('/api/backoffice/bundles/', body)
    onDone()
  })
  return (
    <div className="grid gap-4">
      <Field label="Titre" error={ed.fe('title')}><input className="input" value={ed.v.title} onChange={(e) => ed.set('title', e.target.value)} /></Field>
      <Field label="Description"><textarea className="input" value={ed.v.description} onChange={(e) => ed.set('description', e.target.value)} /></Field>
      <Field label="Prix du pack (FCFA)" error={ed.fe('price_xof')}><input className="input" type="number" value={ed.v.price_xof} onChange={(e) => ed.set('price_xof', Number(e.target.value))} /></Field>
      <fieldset className="grid gap-2"><legend className="mb-1 text-sm font-medium">Œuvres incluses</legend>
        {works.map((w) => (
          <label key={w.id} className="flex items-center gap-2">
            <input type="checkbox" className="accent-orange" checked={ed.v.work_ids.includes(w.id)}
              onChange={(e) => ed.set('work_ids', e.target.checked ? [...ed.v.work_ids, w.id] : ed.v.work_ids.filter((x: number) => x !== w.id))} />
            {w.title}
          </label>
        ))}
      </fieldset>
      <div className="rounded-xl bg-paper px-4"><ToggleRow label="Visible en boutique" checked={ed.v.is_active} onChange={(x) => ed.set('is_active', x)} /></div>
      <ErrorNote error={ed.err} />
      <button className="btn btn-primary justify-self-start" onClick={save} disabled={ed.busy}>Enregistrer</button>
    </div>
  )
}

const EMPTY_WORK = {
  title: '', subtitle: '', kind: 'punchlines', cover_color: '#ec681c', summary: '', format_label: 'Livre numérique — lecture en ligne',
  price_xof: 0, price_eur: null, promo_price_xof: null, promo_ends_at: null, access_mode: 'paid', access_form_id: null,
  free_extract_count: 2, status: 'draft', release_date: null, is_featured: false, position: 0, related_ids: [],
  seo_description: '', buyers_group_link: '',
}

export function WorkEdit() {
  const { id } = useParams()
  const isNew = id === 'nouvelle'
  const { data, loading, reload } = useApi(isNew ? null : `/api/backoffice/works/${id}/`)
  const [tab, setTab] = useState('fiche')
  if (!isNew && (loading || !data)) return <Spinner />
  const work = isNew ? EMPTY_WORK : data
  return (
    <AdminPage crumb={<Link to="/admin/oeuvres">Œuvres /</Link>} title={isNew ? 'Nouvelle œuvre' : work.title}
      actions={!isNew && <a href={`/lire/${work.slug}`} target="_blank" rel="noreferrer" className="btn btn-ghost btn-sm">Aperçu lecteur</a>}>
      {!isNew && <Tabs value={tab} onChange={setTab} tabs={[{ value: 'fiche', label: 'Fiche et accès' }, { value: 'contenu', label: `Contenu (${work.sections_count})` }]} />}
      {tab === 'fiche' ? <WorkForm key={work.id ?? 'new'} work={work} onSaved={reload} /> : <Sections work={work} onChanged={reload} />}
    </AdminPage>
  )
}

function WorkForm({ work, onSaved }: { work: any; onSaved: () => void }) {
  const ed = useEditor({ ...work })
  const forms = useApi('/api/backoffice/forms/?page_size=100')
  const works = useApi('/api/backoffice/works/')
  const [cover, setCover] = useState<File | null>(null)
  const nav = useNavigate()
  const toast = useToast()
  const v = ed.v
  const save = () => ed.run(async () => {
    const { cover: _c, sections_count: _s, sales_count: _a, readers_count: _r, created_at: _x, updated_at: _y, ...body } = v
    const saved = v.id ? await patch(`/api/backoffice/works/${v.id}/`, body) : await post('/api/backoffice/works/', body)
    if (cover) await api(`/api/backoffice/works/${saved.id}/`, { method: 'PATCH', body: toFormData({ cover }) })
    toast('Œuvre enregistrée.')
    setCover(null)
    ed.markSaved()
    if (!v.id) nav(`/admin/oeuvres/${saved.id}`, { replace: true }); else onSaved()
  }).catch(() => {})
  const num = (k: string, val: string) => ed.set(k, val === '' ? null : Number(val))
  const others = works.data?.results.filter((w: any) => w.id !== v.id) ?? []
  const promoPct = v.promo_price_xof && v.price_xof ? Math.round(100 - (v.promo_price_xof / v.price_xof) * 100) : 0
  return (
    <div className="grid gap-8 xl:grid-cols-[minmax(0,1fr)_300px]">
      <div className="grid min-w-0 content-start gap-8">
        <FormSection title="Informations" desc="Ce que les lecteurs voient en premier sur la fiche du livre.">
          <Field label="Titre" error={ed.fe('title')}><input className="input text-[16px] font-semibold" value={v.title} onChange={(e) => ed.set('title', e.target.value)} placeholder="Les Punchlines — Tome 3" /></Field>
          <Field label="Sous-titre" optional><input className="input" value={v.subtitle} onChange={(e) => ed.set('subtitle', e.target.value)} placeholder="120 séries pour se relever et oser" /></Field>
          <div className="field">
            <span className="flex items-center justify-between">Résumé <Counter value={v.summary ?? ''} max={600} /></span>
            <textarea className="input" rows={5} maxLength={600} value={v.summary} onChange={(e) => ed.set('summary', e.target.value)} placeholder="Trois à cinq phrases qui donnent envie de lire l'extrait." />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Type de livre">
              <select className="input" value={v.kind} onChange={(e) => ed.set('kind', e.target.value)}>
                <option value="punchlines">Punchlines (séries)</option><option value="stories">Histoires</option><option value="other">Autre</option>
              </select>
            </Field>
            <Field label="Format affiché" hint="Visible sous le prix."><input className="input" value={v.format_label} onChange={(e) => ed.set('format_label', e.target.value)} /></Field>
          </div>
        </FormSection>

        <FormSection title="Accès" desc="Qui peut lire, et combien de séries sont offertes en extrait.">
          <ChoiceCards label="Mode d'accès" value={v.access_mode} onChange={(k) => ed.set('access_mode', k)} cols="grid-cols-2 lg:grid-cols-4"
            options={ACCESS.map(([k, l]) => ({ value: k, label: l, icon: ACCESS_ICON[k] ?? 'lock' }))} />
          {v.access_mode === 'free_form' && (
            <Field label="Formulaire à remplir avant la lecture" error={ed.fe('access_form_id')}>
              <select className="input" value={v.access_form_id ?? ''} onChange={(e) => ed.set('access_form_id', e.target.value ? Number(e.target.value) : null)}>
                <option value="">Choisir un formulaire…</option>
                {forms.data?.results.map((f: any) => <option key={f.id} value={f.id}>{f.title}</option>)}
              </select>
            </Field>
          )}
          <Field label="Extrait gratuit" hint="Lisible sans compte ni paiement. 2 ou 3 séries suffisent à donner envie.">
            <span className="max-w-[220px]"><Affix after={v.kind === 'punchlines' ? 'séries' : 'histoires'}><input className="input" type="number" inputMode="numeric" min={0} value={v.free_extract_count} onChange={(e) => num('free_extract_count', e.target.value)} /></Affix></span>
          </Field>
        </FormSection>

        {v.access_mode === 'paid' && (
          <FormSection title="Prix" desc="En francs CFA pour le Mobile Money ; un prix en euros pour la diaspora si vous le souhaitez.">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Prix" error={ed.fe('price_xof')}><Affix after="FCFA"><input className="input" type="number" inputMode="numeric" min={0} step={100} value={v.price_xof} onChange={(e) => num('price_xof', e.target.value)} /></Affix></Field>
              <Field label="Prix diaspora" optional><Affix after="€"><input className="input" type="number" inputMode="decimal" step="0.01" min={0} value={v.price_eur ?? ''} onChange={(e) => ed.set('price_eur', e.target.value || null)} /></Affix></Field>
            </div>
            <div className="rounded-2xl bg-paper p-4">
              <p className="mb-3 flex items-center gap-2 text-[14px] font-semibold"><Icon name="badge-percent" className="text-orange" /> Promotion {promoPct > 0 && <span className="chip chip-orange">−{promoPct} %</span>}</p>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Prix promotionnel" optional hint="Vide = pas de promotion."><Affix after="FCFA"><input className="input" type="number" inputMode="numeric" min={0} step={100} value={v.promo_price_xof ?? ''} onChange={(e) => num('promo_price_xof', e.target.value)} /></Affix></Field>
                <Field label="Fin de la promotion" optional hint="Un compte à rebours s'affiche sur la fiche.">
                  <input className="input" type="datetime-local" value={v.promo_ends_at ? v.promo_ends_at.slice(0, 16) : ''} onChange={(e) => ed.set('promo_ends_at', e.target.value ? new Date(e.target.value).toISOString() : null)} />
                </Field>
              </div>
            </div>
          </FormSection>
        )}

        <FormSection title="Partage et référencement" desc="Comment le livre apparaît sur Google et ce que reçoivent les acheteurs.">
          <div className="field">
            <span className="flex items-center justify-between">Description pour Google <Counter value={v.seo_description ?? ''} max={160} /></span>
            <textarea className="input !min-h-[76px]" rows={2} maxLength={160} value={v.seo_description} onChange={(e) => ed.set('seo_description', e.target.value)} placeholder="Une phrase qui résume le livre et donne envie de cliquer." />
            <div className="mt-1 rounded-xl bg-paper p-3.5">
              <span className="block truncate text-[12px] text-ok">{window.location.host}/livres/{v.slug || '…'}</span>
              <b className="mt-0.5 line-clamp-1 block text-[15px] font-medium text-[#1a0dab]">{v.title || 'Titre du livre'} — Adjougbe</b>
              <span className="mt-0.5 line-clamp-2 block text-[12.5px] text-ink-soft">{v.seo_description || v.summary || 'La description apparaîtra ici.'}</span>
            </div>
          </div>
          <Field label="Groupe WhatsApp des acheteurs" optional hint="Proposé aux lecteurs juste après l'achat.">
            <Affix before={<Icon name="link" />}><input className="input" type="url" inputMode="url" value={v.buyers_group_link} onChange={(e) => ed.set('buyers_group_link', e.target.value)} placeholder="https://chat.whatsapp.com/…" /></Affix>
          </Field>
          {others.length > 0 && (
            <fieldset className="field">
              <span>À lire aussi <span className="opt">affiché sous la fiche</span></span>
              <div className="grid gap-2 sm:grid-cols-2">
                {others.map((w: any) => {
                  const on = v.related_ids.includes(w.id)
                  return (
                    <button key={w.id} type="button" aria-pressed={on} onClick={() => ed.set('related_ids', on ? v.related_ids.filter((x: number) => x !== w.id) : [...v.related_ids, w.id])}
                      className={`flex items-center gap-3 rounded-xl border p-2.5 text-left text-[14px] transition ${on ? 'border-blue bg-blue-tint/50' : 'border-line hover:border-[#bfc5d0]'}`}>
                      <span className="w-9 shrink-0"><WorkCover work={w} /></span>
                      <span className="min-w-0 flex-1 truncate font-medium">{w.title}</span>
                      <span className={`grid h-5 w-5 place-items-center rounded-md border text-[12px] ${on ? 'border-blue bg-blue text-white' : 'border-[#c5cad3]'}`}>{on && <Icon name="check" />}</span>
                    </button>
                  )
                })}
              </div>
            </fieldset>
          )}
        </FormSection>
        <ErrorNote error={ed.err} />
        <SaveBar dirty={ed.dirty || !!cover || !v.id} busy={ed.busy} onSave={save} onReset={() => { ed.reset(); setCover(null) }} label={v.id ? 'Enregistrer' : 'Créer l’œuvre'} />
      </div>

      <aside className="grid content-start gap-5 xl:sticky xl:top-6 xl:self-start">
        <section className="card grid gap-4 p-5">
          <h2 className="text-[15px] font-semibold">Publication</h2>
          <Field label="Statut">
            <select className="input" value={v.status} onChange={(e) => ed.set('status', e.target.value)}>
              {STATUS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
            </select>
          </Field>
          <Field label="Date de sortie" optional><input className="input" type="date" value={v.release_date ?? ''} onChange={(e) => ed.set('release_date', e.target.value || null)} /></Field>
          <div className="border-t border-line pt-1"><ToggleRow label="En avant sur l'accueil" hint="Dans le carrousel de la page d'accueil." checked={v.is_featured} onChange={(x) => ed.set('is_featured', x)} /></div>
        </section>
        <section className="card grid gap-4 p-5">
          <h2 className="text-[15px] font-semibold">Couverture</h2>
          <div className="mx-auto w-[150px]"><WorkCover work={{ ...v, cover: cover ? URL.createObjectURL(cover) : v.cover }} /></div>
          <ImageDrop url={null} file={cover} onFile={setCover} onClear={cover ? () => setCover(null) : undefined} aspect="h-[120px]" label={v.cover ? 'Remplacer la couverture' : 'Ajouter la couverture'} hint="Portrait 2:3, 1200 × 1800 px conseillé." />
          <div className="field"><span>Couleur d'accent</span><ColorField value={v.cover_color} onChange={(c) => ed.set('cover_color', c)} /><small>Utilisée quand la couverture n'a pas d'image.</small></div>
        </section>
      </aside>
    </div>
  )
}

const ACCESS_ICON: Record<string, string> = { paid: 'shopping-cart', free_form: 'document', free_account: 'user', public: 'globe' }

function Sections({ work, onChanged }: { work: any; onChanged: () => void }) {
  const { data, loading, reload } = useApi<any[]>(`/api/backoffice/sections/?work=${work.id}`)
  const [editing, setEditing] = useState<any>(null)
  const [importing, setImporting] = useState(false)
  const [dropped, setDropped] = useState<File | null>(null)
  const [over, setOver] = useState(false)
  const unit = work.kind === 'punchlines' ? 'Série' : 'Histoire'
  const next = (data?.reduce((m, s) => Math.max(m, s.number), 0) ?? 0) + 1
  const open = async (s: any) => setEditing(s.id ? await api(`/api/backoffice/sections/${s.id}/`) : s)
  return (
    <div className="grid gap-4">
      <label onDragOver={(e) => { e.preventDefault(); setOver(true) }} onDragLeave={() => setOver(false)}
        onDrop={(e) => { e.preventDefault(); setOver(false); const f = e.dataTransfer.files[0]; if (f) { setDropped(f); setImporting(true) } }}
        className={`flex cursor-pointer flex-col items-center gap-2 rounded-2xl border-2 border-dashed px-6 py-8 text-center transition-colors ${over ? 'border-blue bg-blue-tint' : 'border-[#C9D2E0] bg-[var(--card)]'}`}>
        <Icon name="cloud-upload-alt" className="text-3xl text-blue" />
        <span className="font-semibold">Glissez un fichier structuré <span className="text-muted">.docx, .xlsx, .md ou .txt</span></span>
        <span className="text-[14px] text-muted">Découpage automatique par {unit.toLowerCase()} · aperçu avant l'import</span>
        <input type="file" accept=".docx,.xlsx,.txt,.md" className="sr-only" onChange={(e) => { const f = e.target.files?.[0]; if (f) { setDropped(f); setImporting(true) } }} />
      </label>
      <div><button className="text-sm font-semibold text-blue" onClick={() => open({ work: work.id, number: next, title: '', preview: '' })}>+ Ajouter une {unit.toLowerCase()} à la main</button></div>
      <p className="text-sm text-muted">Le texte est chiffré sur le serveur et n'est jamais envoyé tel quel aux lecteurs : il est affiché en images filigranées. Corriger un texte crée une nouvelle édition, sans que les acheteurs perdent leur progression.</p>
      <TableWrap loading={loading} empty={!data?.length}>
        <table className="table">
          <thead><tr><th>N°</th><th>Titre</th><th>Début du texte</th><th>Mots</th><th>Éd.</th><th /></tr></thead>
          <tbody>
            {data?.map((s) => (
              <tr key={s.id}>
                <td className="tabular-nums">{s.number}{s.number <= work.free_extract_count && <span className="chip chip-ok ml-2">Extrait</span>}</td>
                <td>{s.title || `${unit} ${s.number}`}</td>
                <td className="max-w-md truncate text-muted">{s.preview}</td>
                <td className="tabular-nums">{s.word_count}</td>
                <td className="tabular-nums">{s.edition}</td>
                <td className="whitespace-nowrap text-right">
                  <button className="link text-sm" onClick={() => open(s)}>Modifier</button>{' '}
                  <Confirm text="Supprimer ?" danger onConfirm={async () => { await del(`/api/backoffice/sections/${s.id}/`); reload(); onChanged() }}>
                    <button className="ml-3 text-sm text-danger">Supprimer</button>
                  </Confirm>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </TableWrap>
      <Drawer open={!!editing} onClose={() => setEditing(null)} title={editing?.id ? `${unit} ${editing.number}` : `Nouvelle ${unit.toLowerCase()}`} wide>
        {editing && <SectionForm key={editing.id ?? 'new'} section={editing} onDone={() => { setEditing(null); reload(); onChanged() }} />}
      </Drawer>
      <Drawer open={importing} onClose={() => setImporting(false)} title="Import en masse" wide>
        <Importer key={dropped?.name ?? 'none'} work={work} initialFile={dropped} onDone={() => { setImporting(false); setDropped(null); reload(); onChanged() }} />
      </Drawer>
    </div>
  )
}

function SectionForm({ section, onDone }: { section: any; onDone: () => void }) {
  const ed = useEditor({ work: section.work, number: section.number, title: section.title, content: section.preview ?? '' })
  const save = () => ed.run(async () => {
    if (section.id) await patch(`/api/backoffice/sections/${section.id}/`, ed.v); else await post('/api/backoffice/sections/', ed.v)
    onDone()
  }).catch(() => {})
  return (
    <div className="grid gap-4">
      <div className="grid grid-cols-[120px_1fr] gap-3">
        <Field label="Numéro" error={ed.fe('number') || ed.fe('non_field_errors')}><input className="input" type="number" value={ed.v.number} onChange={(e) => ed.set('number', Number(e.target.value))} /></Field>
        <Field label="Titre (facultatif)"><input className="input" value={ed.v.title} onChange={(e) => ed.set('title', e.target.value)} /></Field>
      </div>
      <Field label="Texte" hint="Un paragraphe par bloc séparé d'une ligne vide. « # Titre » pour un intertitre, « > texte » pour une punchline mise en avant.">
        <textarea className="input font-serif text-base" rows={22} value={ed.v.content} onChange={(e) => ed.set('content', e.target.value)} />
      </Field>
      <ErrorNote error={ed.err} />
      <button className="btn btn-primary justify-self-start" onClick={save} disabled={ed.busy}>Enregistrer</button>
    </div>
  )
}

function Importer({ work, onDone, initialFile }: { work: any; onDone: () => void; initialFile?: File | null }) {
  const [file, setFile] = useState<File | null>(initialFile ?? null)
  const [preview, setPreview] = useState<any>(null)
  const [error, setError] = useState<unknown>(null)
  const [busy, setBusy] = useState(false)
  const send = async (dry: boolean) => {
    if (!file) return
    setBusy(true); setError(null)
    try {
      const fd = new FormData()
      fd.append('file', file)
      if (dry) fd.append('dry_run', '1')
      const r = await post(`/api/backoffice/works/${work.id}/import_sections/`, fd)
      if (dry) setPreview(r); else onDone()
    } catch (e) { setError(e) } finally { setBusy(false) }
  }
  return (
    <div className="grid gap-4">
      <p>Le fichier est découpé automatiquement à chaque intertitre « Série 1 », « Série 2 : Titre », « Histoire 3 — Titre »… Dans Excel : une ligne par section, colonnes numéro, titre, texte.</p>
      {file && <p className="rounded-lg bg-paper px-4 py-3 text-sm"><Icon name="document" className="mr-2 text-blue" />{file.name}</p>}
      <input type="file" accept=".docx,.xlsx,.txt,.md" className="input" aria-label="Choisir un autre fichier" onChange={(e) => { setFile(e.target.files?.[0] ?? null); setPreview(null) }} />
      <ErrorNote error={error} />
      {!preview ? (
        <button className="btn btn-dark justify-self-start" disabled={!file || busy} onClick={() => send(true)}>Prévisualiser le découpage</button>
      ) : (
        <>
          <p className="font-semibold">{preview.count} section(s) détectée(s). Les sections existantes portant le même numéro seront remplacées.</p>
          <ol className="max-h-96 overflow-y-auto rounded-xl border border-line">
            {preview.sections.map((s: any) => (
              <li key={s.number} className="border-b border-line px-4 py-2 text-sm"><strong>{s.number}. {s.title}</strong><br /><span className="text-muted">{s.content}…</span></li>
            ))}
          </ol>
          <button className="btn btn-primary justify-self-start" disabled={busy} onClick={() => send(false)}>Importer {preview.count} section(s)</button>
        </>
      )}
    </div>
  )
}
