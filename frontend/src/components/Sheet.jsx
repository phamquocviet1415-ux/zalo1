import { useEffect, useId, useRef } from 'react';
import { CloseIcon } from './Icons';

// Bottom sheet on phones, centered dialog on wider screens.
export default function Sheet({ title, onClose, children }) {
  const titleId = useId();
  const panelRef = useRef(null);

  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', onKey);
    document.body.classList.add('no-scroll');
    const first = panelRef.current?.querySelector('input, textarea');
    first?.focus();
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.classList.remove('no-scroll');
    };
  }, [onClose]);

  return (
    <div className="sheet-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <section className="sheet" role="dialog" aria-modal="true" aria-labelledby={titleId} ref={panelRef}>
        <div className="sheet-handle" aria-hidden="true" />
        <header className="sheet-header">
          <h2 id={titleId}>{title}</h2>
          <button type="button" id="sheet-close" className="icon-button" onClick={onClose} aria-label="Đóng">
            <CloseIcon />
          </button>
        </header>
        {children}
      </section>
    </div>
  );
}
