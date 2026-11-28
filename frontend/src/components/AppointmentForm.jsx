import { useState } from 'react';
import Sheet from './Sheet';
import { fromLocalParts, toLocalParts, REMINDER_OPTIONS } from '../lib/datetime';

function defaults() {
  const d = new Date();
  d.setMinutes(0, 0, 0);
  d.setHours(d.getHours() + 1);
  return toLocalParts(d.toISOString());
}

function shiftDays(days) {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return toLocalParts(d.toISOString()).date;
}

export default function AppointmentForm({ appointment, onSave, onDelete, onClose }) {
  const initial = appointment ? toLocalParts(appointment.startsAt) : defaults();
  const [title, setTitle] = useState(appointment?.title ?? '');
  const [date, setDate] = useState(initial.date);
  const [time, setTime] = useState(initial.time);
  const [remindMinutes, setRemindMinutes] = useState(appointment?.remindMinutes ?? 30);
  const [location, setLocation] = useState(appointment?.location ?? '');
  const [notes, setNotes] = useState(appointment?.notes ?? '');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    if (!title.trim()) { setError('Vui lòng nhập việc cần làm'); return; }
    const startsAt = fromLocalParts(date, time);
    if (!startsAt) { setError('Ngày hoặc giờ chưa hợp lệ'); return; }
    setBusy(true);
    setError('');
    try {
      await onSave({ title: title.trim(), startsAt, remindMinutes, location: location.trim() || null, notes: notes.trim() || null });
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  }

  const today = shiftDays(0);
  const tomorrow = shiftDays(1);

  return (
    <Sheet title={appointment ? 'Sửa lịch hẹn' : 'Lịch hẹn mới'} onClose={onClose}>
      <form className="form" onSubmit={handleSubmit} noValidate>
        <label className="field">
          <span>Việc cần làm</span>
          <input id="appt-title" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Ví dụ: Khám răng" maxLength={255} />
        </label>

        <div className="chip-row" role="group" aria-label="Chọn nhanh ngày">
          <button type="button" className={`chip ${date === today ? 'chip-active' : ''}`} onClick={() => setDate(today)}>Hôm nay</button>
          <button type="button" className={`chip ${date === tomorrow ? 'chip-active' : ''}`} onClick={() => setDate(tomorrow)}>Ngày mai</button>
        </div>

        <div className="field-row">
          <label className="field">
            <span>Ngày</span>
            <input id="appt-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          </label>
          <label className="field">
            <span>Giờ</span>
            <input id="appt-time" type="time" value={time} onChange={(e) => setTime(e.target.value)} />
          </label>
        </div>

        <fieldset className="field">
          <legend>Nhắc qua Zalo trước</legend>
          <div className="chip-row">
            {REMINDER_OPTIONS.map((o) => (
              <button
                key={o.value}
                id={`appt-remind-${o.value}`}
                type="button"
                className={`chip ${remindMinutes === o.value ? 'chip-active' : ''}`}
                aria-pressed={remindMinutes === o.value}
                onClick={() => setRemindMinutes(o.value)}
              >
                {o.label}
              </button>
            ))}
          </div>
        </fieldset>

        <label className="field">
          <span>Địa điểm <em>(không bắt buộc)</em></span>
          <input id="appt-location" value={location} onChange={(e) => setLocation(e.target.value)} maxLength={255} />
        </label>
        <label className="field">
          <span>Ghi chú thêm <em>(không bắt buộc)</em></span>
          <textarea id="appt-notes" rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={5000} />
        </label>

        {error && <p className="form-error" role="alert">{error}</p>}

        <div className="form-actions">
          {appointment && (
            <button id="appt-delete" type="button" className="button button-danger-ghost" onClick={onDelete} disabled={busy}>Xóa</button>
          )}
          <button id="appt-save" type="submit" className="button button-primary" disabled={busy}>{busy ? 'Đang lưu…' : 'Lưu'}</button>
        </div>
      </form>
    </Sheet>
  );
}
