import { useEffect, useRef, useState } from 'react'
import { Icon, Spinner } from '../components/ui'
import { post } from '../lib/api'

type Tool = { label: string; icon?: string; text?: string; run: () => void; active?: () => boolean }

/** Éditeur riche léger : le HTML produit est nettoyé côté serveur (liste blanche de balises). */
export function RichEditor({ value, onChange, bare = false }: { value: string; onChange: (html: string) => void; bare?: boolean }) {
  const ref = useRef<HTMLDivElement>(null)
  const [, force] = useState(0)
  const [busy, setBusy] = useState(false)
  const [words, setWords] = useState(0)
  useEffect(() => {
    if (ref.current && ref.current.innerHTML !== value) ref.current.innerHTML = value
    setWords(count(ref.current?.innerText ?? ''))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  // L'état des boutons (gras actif, intertitre…) suit le curseur.
  useEffect(() => {
    const on = () => { if (ref.current?.contains(document.getSelection()?.anchorNode ?? null)) force((n) => n + 1) }
    document.addEventListener('selectionchange', on)
    return () => document.removeEventListener('selectionchange', on)
  }, [])
  const changed = () => { onChange(ref.current?.innerHTML ?? ''); setWords(count(ref.current?.innerText ?? '')) }
  const exec = (cmd: string, arg?: string) => { ref.current?.focus(); document.execCommand(cmd, false, arg); changed() }
  const block = () => String(document.queryCommandValue('formatBlock') || '').toLowerCase()
  const addImage = async (file: File) => {
    setBusy(true)
    try {
      const fd = new FormData()
      fd.append('file', file)
      const r = await post('/api/backoffice/media/', fd)
      exec('insertImage', r.url)
    } finally { setBusy(false) }
  }
  const groups: Tool[][] = [
    [
      { label: 'Gras (Ctrl+B)', icon: 'bold', run: () => exec('bold'), active: () => document.queryCommandState('bold') },
      { label: 'Italique (Ctrl+I)', icon: 'italic', run: () => exec('italic'), active: () => document.queryCommandState('italic') },
    ],
    [
      { label: 'Intertitre', text: 'H2', run: () => exec('formatBlock', block() === 'h2' ? 'p' : 'h2'), active: () => block() === 'h2' },
      { label: 'Sous-titre', text: 'H3', run: () => exec('formatBlock', block() === 'h3' ? 'p' : 'h3'), active: () => block() === 'h3' },
      { label: 'Citation', icon: 'quote-right', run: () => exec('formatBlock', block() === 'blockquote' ? 'p' : 'blockquote'), active: () => block() === 'blockquote' },
    ],
    [
      { label: 'Liste à puces', icon: 'list', run: () => exec('insertUnorderedList'), active: () => document.queryCommandState('insertUnorderedList') },
      { label: 'Liste numérotée', text: '1.', run: () => exec('insertOrderedList'), active: () => document.queryCommandState('insertOrderedList') },
    ],
    [
      { label: 'Lien', icon: 'link', run: () => { const u = prompt('Adresse du lien (https://… ou /livres/…)'); if (u) exec('createLink', u) } },
    ],
    [
      { label: 'Annuler', icon: 'undo', run: () => exec('undo') },
      { label: 'Rétablir', icon: 'redo', run: () => exec('redo') },
    ],
  ]
  return (
    <div className={bare ? '' : 'card overflow-hidden'}>
      <div className="sticky top-0 z-[2] flex flex-wrap items-center gap-1 border-y border-line bg-[var(--card)]/95 px-3 py-2 backdrop-blur" role="toolbar" aria-label="Mise en forme">
        {groups.map((g, i) => (
          <div key={i} className={`flex items-center gap-0.5 ${i ? 'border-l border-line pl-1.5 ml-0.5' : ''}`}>
            {g.map((t) => {
              const on = t.active?.() ?? false
              return (
                <button key={t.label} type="button" title={t.label} aria-label={t.label} aria-pressed={t.active ? on : undefined} onMouseDown={(e) => { e.preventDefault(); t.run() }}
                  className={`grid h-9 min-w-9 place-items-center rounded-lg px-2 text-[14px] font-semibold transition ${on ? 'bg-blue-tint text-blue' : 'text-ink-soft hover:bg-paper hover:text-ink'}`}>
                  {t.icon ? <Icon name={t.icon} /> : t.text}
                </button>
              )
            })}
          </div>
        ))}
        <label className="ml-auto inline-flex h-9 cursor-pointer items-center gap-2 rounded-lg px-3 text-[13.5px] font-semibold text-blue hover:bg-blue-tint" title="Insérer une image">
          {busy ? <Spinner /> : <Icon name="picture" />} Image
          <input type="file" accept="image/*" className="sr-only" onChange={(e) => { const f = e.target.files?.[0]; if (f) addImage(f); e.target.value = '' }} />
        </label>
      </div>
      <div ref={ref} contentEditable suppressContentEditableWarning role="textbox" aria-multiline="true" aria-label="Contenu de l'article"
        data-placeholder="Écrivez votre article ici. Sélectionnez un mot pour le mettre en forme."
        className="rich-editor prose-adj min-h-[420px] max-w-none px-6 py-6 outline-none md:px-10" onInput={changed} />
      <div className="flex justify-between border-t border-line px-5 py-2.5 text-[12.5px] text-muted">
        <span>{words} mot{words > 1 ? 's' : ''}</span>
        <span>≈ {Math.max(1, Math.round(words / 200))} min de lecture</span>
      </div>
    </div>
  )
}

const count = (t: string) => (t.trim() ? t.trim().split(/\s+/).length : 0)
