import { useMemo, useState, type FormEvent } from 'react'
import { ApiError, post } from '../lib/api'
import { ErrorNote, Icon, Spinner } from './ui'

export type FormField = {
  key: string; label: string; type: string; required: boolean; options: string[]
  help_text: string; placeholder: string; condition: { field: string; equals: string } | null
}
export type PublicForm = {
  slug: string; title: string; description: string; consent_text: string; newsletter_optin: boolean
  success_message: string; fields: FormField[]
}

/** Rend un formulaire créé dans le back-office (champs, logique conditionnelle, consentement). */
export function DynamicForm({ form, query = '', submitLabel = 'Envoyer', onDone, initial }: {
  form: PublicForm; query?: string; submitLabel?: string; onDone?: (r: any) => void; initial?: Record<string, string>
}) {
  // Valeurs pré-remplies (ex. sujet choisi depuis un lien) : seulement pour des champs et options existants.
  const [values, setValues] = useState<Record<string, any>>(() => Object.fromEntries(Object.entries(initial ?? {}).filter(([k, v]) => {
    const f = form.fields.find((x) => x.key === k)
    return f && (!f.options?.length || f.options.includes(v))
  })))
  const [files, setFiles] = useState<Record<string, File>>({})
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [error, setError] = useState<unknown>(null)
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState('')
  const hasFile = form.fields.some((f) => f.type === 'file')

  const visible = useMemo(() => form.fields.filter((f) => {
    if (!f.condition?.field) return true
    const v = values[f.condition.field]
    return Array.isArray(v) ? v.includes(f.condition.equals) : String(v ?? '') === String(f.condition.equals)
  }), [form.fields, values])

  const set = (k: string, v: any) => setValues((s) => ({ ...s, [k]: v }))

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true); setErrors({}); setError(null)
    try {
      let body: any = { ...values }
      if (hasFile) {
        const fd = new FormData()
        Object.entries(values).forEach(([k, v]) => (Array.isArray(v) ? v.forEach((x) => fd.append(k, x)) : fd.append(k, String(v))))
        Object.entries(files).forEach(([k, f]) => fd.append(k, f))
        body = fd
      }
      const r = await post(`/api/forms/${form.slug}/submit/${query}`, body)
      setDone(r.message)
      onDone?.(r)
    } catch (err) {
      if (err instanceof ApiError) {
        const fields = (err.data.fields || {}) as Record<string, string>
        setErrors({ ...fields, _consent: (err.data._consent as string) || '' })
        const first = Object.keys(fields)[0]
        if (first) setTimeout(() => { const el = document.getElementById(`f-${first}`); el?.scrollIntoView({ behavior: 'smooth', block: 'center' }); el?.querySelector<HTMLElement>('input,textarea,select,button')?.focus({ preventScroll: true }) }, 50)
        if (!Object.keys(fields).length && !err.data._consent) setError(err)
      } else setError(err)
    } finally {
      setBusy(false)
    }
  }

  if (done) return <p className="rounded-xl bg-ok/10 px-5 py-4 font-medium text-ok" role="status">{done}</p>

  return (
    <form onSubmit={submit} className="grid gap-5" noValidate>
      {/* Champ piège anti-robot : masqué aux humains et aux lecteurs d'écran. */}
      <input type="text" name="_website" tabIndex={-1} autoComplete="off" aria-hidden="true" className="absolute -left-[9999px] h-0 w-0 opacity-0"
        value={values._website ?? ''} onChange={(e) => set('_website', e.target.value)} />
      {visible.map((f) => (
        <div key={f.key} className="field" id={`f-${f.key}`}>
          <span id={`l-${f.key}`}>{f.label}{f.required ? <span className="ml-0.5 text-orange" aria-hidden="true">*</span> : <span className="opt">facultatif</span>}</span>
          {f.help_text && <small id={`h-${f.key}`} className="-mt-0.5">{f.help_text}</small>}
          <FieldInput field={f} value={values[f.key]} invalid={!!errors[f.key]} onChange={(v) => set(f.key, v)} onFile={(file) => setFiles((s) => ({ ...s, [f.key]: file }))} file={files[f.key]} />
          {errors[f.key] && <span className="err" role="alert"><Icon name="exclamation" />{errors[f.key]}</span>}
        </div>
      ))}
      <label className={`flex cursor-pointer items-start gap-3 rounded-xl border p-3.5 text-[14px] leading-relaxed transition ${errors._consent ? 'border-danger bg-[#FEF2F2]' : 'border-line bg-paper'}`}>
        <input type="checkbox" className="mt-0.5 h-[18px] w-[18px] accent-blue" checked={!!values._consent} onChange={(e) => set('_consent', e.target.checked)} />
        <span>{form.consent_text} <a href="/confidentialite" className="link" target="_blank">Politique de confidentialité</a></span>
      </label>
      {errors._consent && <span className="err -mt-3" role="alert"><Icon name="exclamation" />{errors._consent}</span>}
      {/* Case « newsletter » retirée : la newsletter n'est plus proposée sur le site. */}
      <ErrorNote error={error} />
      <button className="btn btn-primary !py-4 shadow-orange" disabled={busy}>{busy ? <><Spinner /> Envoi…</> : submitLabel}</button>
    </form>
  )
}

/** Saisie automatique du navigateur selon le nom du champ (nom, e-mail, téléphone, ville…). */
function autoFor(key: string, type: string) {
  const k = key.toLowerCase()
  if (type === 'email' || k.includes('mail')) return 'email'
  if (type === 'phone' || k.includes('tel') || k.includes('phone')) return 'tel'
  if (k.includes('prenom') || k === 'first_name') return 'given-name'
  if (k.includes('nom') || k.includes('name')) return 'name'
  if (k.includes('ville') || k.includes('city')) return 'address-level2'
  if (k.includes('pays') || k.includes('country')) return 'country-name'
  if (k.includes('entreprise') || k.includes('organisation') || k.includes('company')) return 'organization'
  return 'off'
}

const pill = (on: boolean) => `inline-flex items-center gap-2 rounded-xl border px-3.5 py-2.5 text-[14px] font-medium transition ${on ? 'border-blue bg-blue-tint/60 text-blue' : 'border-[#d9dde5] bg-[var(--card)] hover:border-[#bfc5d0]'}`

function FieldInput({ field: f, value, invalid, onChange, onFile, file }: { field: FormField; value: any; invalid: boolean; onChange: (v: any) => void; onFile: (f: File) => void; file?: File }) {
  const common = { 'aria-labelledby': `l-${f.key}`, 'aria-describedby': f.help_text ? `h-${f.key}` : undefined, 'aria-invalid': invalid || undefined, required: f.required, placeholder: f.placeholder || undefined }
  switch (f.type) {
    case 'textarea':
      return <textarea className="input" rows={4} {...common} value={value ?? ''} onChange={(e) => onChange(e.target.value)} />
    case 'select':
      if (f.options.length <= 6 && f.options.every((o) => o.length <= 28))
        return (
          <div className="flex flex-wrap gap-2" role="radiogroup" aria-labelledby={`l-${f.key}`}>
            {f.options.map((o) => (
              <button type="button" role="radio" aria-checked={value === o} key={o} onClick={() => onChange(o)} className={pill(value === o)}>
                <span className={`grid h-4 w-4 place-items-center rounded-full border-2 ${value === o ? 'border-blue' : 'border-[#c5cad3]'}`}>{value === o && <span className="h-1.5 w-1.5 rounded-full bg-blue" />}</span>{o}
              </button>
            ))}
          </div>
        )
      return (
        <select className="input" {...common} value={value ?? ''} onChange={(e) => onChange(e.target.value)}>
          <option value="">Choisir…</option>
          {f.options.map((o) => <option key={o}>{o}</option>)}
        </select>
      )
    case 'multi':
      return (
        <div className="flex flex-wrap gap-2" role="group" aria-labelledby={`l-${f.key}`}>
          {f.options.map((o) => {
            const on = (value ?? []).includes(o)
            return (
              <button type="button" key={o} aria-pressed={on} onClick={() => onChange(on ? value.filter((x: string) => x !== o) : [...(value ?? []), o])} className={pill(on)}>
                <span className={`grid h-4 w-4 place-items-center rounded-[5px] border-2 text-[10px] text-white ${on ? 'border-blue bg-blue' : 'border-[#c5cad3]'}`}>{on && <Icon name="check" />}</span>{o}
              </button>
            )
          })}
        </div>
      )
    case 'checkbox':
      return (
        <button type="button" role="switch" aria-checked={!!value} aria-labelledby={`l-${f.key}`} onClick={() => onChange(!value)} className="flex items-center gap-3 self-start text-[14px]">
          <span className="toggle" aria-checked={!!value} />{value ? 'Oui' : 'Non'}
        </button>
      )
    case 'rating':
      return (
        <div className="flex gap-1" role="radiogroup" aria-labelledby={`l-${f.key}`}>
          {[1, 2, 3, 4, 5].map((n) => (
            <button type="button" key={n} role="radio" aria-checked={value === n} aria-label={`${n} sur 5`} onClick={() => onChange(n)}
              className={`text-[28px] leading-none transition hover:scale-110 ${n <= (value ?? 0) ? 'text-orange' : 'text-line'}`}>★</button>
          ))}
        </div>
      )
    case 'file':
      return (
        <label className={`flex cursor-pointer items-center gap-3.5 rounded-xl border-[1.5px] border-dashed p-3.5 transition hover:border-blue hover:bg-blue-tint/40 ${invalid ? 'border-danger' : 'border-[#cdd2db]'}`}>
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-blue-tint text-blue"><Icon name={file ? 'document' : 'cloud-upload'} /></span>
          <span className="min-w-0 flex-1"><b className="block truncate text-[14px]">{file ? file.name : 'Choisir un fichier'}</b><span className="text-[12.5px] text-muted">{file ? `${Math.ceil(file.size / 1024)} Ko · cliquer pour changer` : 'PDF, image ou Word · 10 Mo maximum'}</span></span>
          <input type="file" className="sr-only" aria-labelledby={`l-${f.key}`} accept=".pdf,.jpg,.jpeg,.png,.webp,.doc,.docx" onChange={(e) => e.target.files?.[0] && onFile(e.target.files[0])} />
        </label>
      )
    default: {
      const t = { email: 'email', phone: 'tel', date: 'date', number: 'number' }[f.type] ?? 'text'
      const mode = ({ email: 'email', phone: 'tel', number: 'numeric' } as Record<string, 'email' | 'tel' | 'numeric'>)[f.type]
      return <input type={t} inputMode={mode} autoComplete={autoFor(f.key, f.type)} className="input" {...common} value={value ?? ''} onChange={(e) => onChange(e.target.value)} />
    }
  }
}
