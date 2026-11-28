import { dayLabel, groupByDay, reminderLabel, timeLabel } from '../lib/datetime';
import { BellIcon, CalendarIcon, CheckIcon, NoteIcon, PinIcon } from './Icons';

export function AppointmentCard({ appointment: a, nowMs = 0, onOpen }) {
  const past = nowMs > 0 && Date.parse(a.startsAt) < nowMs;
  return (
    <button type="button" id={`appt-${a.id}`} className={`card appt-card ${past ? 'is-past' : ''}`} onClick={() => onOpen(a)}>
      <span className="appt-time">{timeLabel(a.startsAt)}</span>
      <span className="appt-body">
        <span className="card-title">{a.title}</span>
        <span className="meta-row">
          {a.location && <span className="meta"><PinIcon />{a.location}</span>}
          {a.remindedAt
            ? <span className="pill pill-done"><CheckIcon />Đã nhắc</span>
            : <span className="pill"><BellIcon />{reminderLabel(a.remindMinutes)}</span>}
        </span>
      </span>
    </button>
  );
}

export function AppointmentsView({ appointments, loading, showPast, nowMs, onTogglePast, onOpen }) {
  const groups = groupByDay(appointments);
  return (
    <section aria-label="Lịch hẹn">
      <div className="section-head">
        <h2>{showPast ? 'Tất cả lịch hẹn' : 'Sắp tới'}</h2>
        <button type="button" id="toggle-past" className="link-button" onClick={onTogglePast}>
          {showPast ? 'Chỉ xem sắp tới' : 'Xem cả lịch đã qua'}
        </button>
      </div>
      {loading && !appointments.length && <SkeletonList />}
      {!loading && !appointments.length && (
        <EmptyState icon={<CalendarIcon width={36} height={36} />} title="Chưa có lịch hẹn nào" text="Bấm nút + để tạo lịch. Bot Zalo sẽ nhắc bạn trước giờ hẹn." />
      )}
      {groups.map((g) => (
        <div key={g.key} className="day-group">
          <h3 className="day-label">{dayLabel(g.items[0].startsAt)}</h3>
          <div className="stack">
            {g.items.map((a) => <AppointmentCard key={a.id} appointment={a} nowMs={nowMs} onOpen={onOpen} />)}
          </div>
        </div>
      ))}
    </section>
  );
}

export function NoteCard({ note, onOpen }) {
  return (
    <button type="button" id={`note-${note.id}`} className="card note-card" onClick={() => onOpen(note)}>
      <span className="card-title">{note.title}</span>
      {note.content && <span className="note-content">{note.content}</span>}
    </button>
  );
}

export function NotesView({ notes, loading, onOpen }) {
  return (
    <section aria-label="Ghi chú">
      <div className="section-head"><h2>Ghi chú</h2><span className="count">{notes.length || ''}</span></div>
      {loading && !notes.length && <SkeletonList />}
      {!loading && !notes.length && (
        <EmptyState icon={<NoteIcon width={36} height={36} />} title="Chưa có ghi chú nào" text="Lưu mật khẩu wifi, biển số xe, số tài khoản… rồi hỏi bot Zalo bất cứ lúc nào." />
      )}
      <div className="note-grid">
        {notes.map((n) => <NoteCard key={n.id} note={n} onOpen={onOpen} />)}
      </div>
    </section>
  );
}

export function EmptyState({ icon, title, text }) {
  return (
    <div className="empty">
      <div className="empty-icon">{icon}</div>
      <p className="empty-title">{title}</p>
      <p className="empty-text">{text}</p>
    </div>
  );
}

function SkeletonList() {
  return (
    <div className="stack" aria-hidden="true">
      {[0, 1, 2].map((i) => <div key={i} className="card skeleton" />)}
    </div>
  );
}
