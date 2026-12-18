import { useState } from 'react'
import { CircleHelp } from 'lucide-react'

function Help({ text, label, id }) {
  const [open, setOpen] = useState(false)
  return <span className="field-help">
    <button type="button" aria-label={'About ' + label.toLowerCase()} aria-expanded={open} aria-controls={id}
      onBlur={() => setOpen(false)} onClick={() => setOpen(!open)} onKeyDown={event => { if (event.key === 'Escape') setOpen(false) }}><CircleHelp size={14}/></button>
    {open && <span className="help-pop" id={id}>{text}</span>}
  </span>
}

export function Field({ label, field, row, index, onChange, errors, options, hint, disabled, placeholder, type = 'text', max, step, wide }) {
  const id = row.key + '-' + field
  const error = errors[index + '.' + field]
  const props = {
    id, name: field, value: row[field], disabled, required: true, 'data-path': index + '.' + field,
    'aria-invalid': Boolean(error), 'aria-describedby': error ? id + '-error' : undefined,
    onChange: event => onChange(field, event.target.value),
  }
  return <div className={'field' + (wide ? ' field-wide' : '')}>
    <div className="field-label"><label htmlFor={id}>{label}</label>{hint && <Help label={label} id={id + '-help'} text={hint}/>}</div>
    {options ? <select {...props}><option value="">{placeholder || 'Select an option'}</option>
      {options.map(option => typeof option === 'string' ? <option key={option}>{option}</option> :
        <option key={option.id} value={option.id} disabled={option.disabled}>{option.label}</option>)}</select>
      : <input {...props} type={type} step={step} min={type === 'number' ? 0 : undefined} max={max} maxLength={type === 'text' ? 100 : undefined} placeholder={placeholder}/>}
    {error && <span className="field-error" id={id + '-error'}>{error}</span>}
  </div>
}
