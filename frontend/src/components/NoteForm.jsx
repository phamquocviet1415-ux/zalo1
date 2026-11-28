import { useState } from 'react';
import Sheet from './Sheet';

export default function NoteForm({ note, onSave, onDelete, onClose }) {
  const [title, setTitle] = useState(note?.title ?? '');
  const [content, setContent] = useState(note?.content ?? '');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    if (!title.trim()) { setError('Vui lòng nhập tiêu đề'); return; }
    setBusy(true);
    setError('');
    try {
      await onSave({ title: title.trim(), content: content.trim() || null });
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  }

  return (
    <Sheet title={note ? 'Sửa ghi chú' : 'Ghi chú mới'} onClose={onClose}>
      <form className="form" onSubmit={handleSubmit} noValidate>
        <label className="field">
          <span>Tiêu đề</span>
          <input id="note-title" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Ví dụ: Wifi nhà" maxLength={255} />
        </label>
        <label className="field">
          <span>Nội dung</span>
          <textarea id="note-content" rows={7} value={content} onChange={(e) => setContent(e.target.value)} maxLength={20000} />
        </label>
        {error && <p className="form-error" role="alert">{error}</p>}
        <div className="form-actions">
          {note && <button id="note-delete" type="button" className="button button-danger-ghost" onClick={onDelete} disabled={busy}>Xóa</button>}
          <button id="note-save" type="submit" className="button button-primary" disabled={busy}>{busy ? 'Đang lưu…' : 'Lưu'}</button>
        </div>
      </form>
    </Sheet>
  );
}
