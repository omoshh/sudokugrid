import { useEffect, useRef } from 'react'
import { X } from 'lucide-react'
import './Modal.css'

// Native <dialog>: focus trap, Esc and focus return come from the browser.
export default function Modal({ open, onClose, title, children }) {
  const ref = useRef(null)

  useEffect(() => {
    const d = ref.current
    if (open && !d.open) d.showModal()
    if (!open && d.open) d.close()
  }, [open])

  return (
    <dialog
      ref={ref}
      className="modal"
      aria-labelledby="modal-title"
      onClose={onClose}
      onClick={(e) => e.target === ref.current && onClose()} // click on the backdrop
    >
      <div className="modal-body">
        <div className="row spread modal-head">
          <h2 id="modal-title">{title}</h2>
          <button className="icon-btn" onClick={onClose} aria-label="Close"><X size={22} /></button>
        </div>
        {children}
      </div>
    </dialog>
  )
}
