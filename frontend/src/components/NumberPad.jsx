import { Eraser } from 'lucide-react'
import './NumberPad.css'

export default function NumberPad({ onInput, disabled }) {
  return (
    <div className="pad" role="group" aria-label="Number pad">
      {'123456789'.split('').map((d) => (
        <button key={d} type="button" disabled={disabled} onClick={() => onInput(d)}>{d}</button>
      ))}
      <button type="button" disabled={disabled} onClick={() => onInput('0')} aria-label="Erase cell"><Eraser size={28} /></button>
    </div>
  )
}
