import { useEffect, useState } from 'react';
import { AppointmentCard, EmptyState, NoteCard } from './Lists';
import { SearchIcon } from './Icons';
import { dayLabel } from '../lib/datetime';

export default function SearchView({ api, onOpenNote, onOpenAppointment, onError }) {
  const [query, setQuery] = useState('');
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);

  const trimmed = query.trim();

  useEffect(() => {
    if (!trimmed) return undefined;
    let cancelled = false;
    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        const data = await api.search(trimmed);
        if (!cancelled) setResult(data);
      } catch (err) {
        if (!cancelled) onError(err);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }, 300);
    return () => { cancelled = true; clearTimeout(timer); };
  }, [trimmed, api, onError]);

  const active = trimmed ? result : null;
  const empty = active && !active.notes.length && !active.appointments.length;

  return (
    <section aria-label="Tra cứu">
      <div className="search-box">
        <SearchIcon />
        <input
          id="search-input"
          type="search"
          placeholder="Tìm ghi chú, lịch hẹn…"
          value={query}
          onChange={(e) => { setQuery(e.target.value); if (!e.target.value.trim()) setResult(null); }}
          aria-label="Từ khóa tra cứu"
          autoFocus
        />
      </div>
      {loading && <p className="hint">Đang tìm…</p>}
      {!trimmed && (
        <EmptyState icon={<SearchIcon width={36} height={36} />} title="Tra cứu nhanh" text="Gõ từ khóa, có dấu hay không dấu đều được. Trên Zalo, nhắn bot: “tìm wifi”." />
      )}
      {empty && !loading && <EmptyState icon={<SearchIcon width={36} height={36} />} title="Không tìm thấy" text={`Không có kết quả cho “${trimmed}”.`} />}
      {active && active.notes.length > 0 && (
        <>
          <h3 className="day-label">Ghi chú</h3>
          <div className="stack">{active.notes.map((n) => <NoteCard key={n.id} note={n} onOpen={onOpenNote} />)}</div>
        </>
      )}
      {active && active.appointments.length > 0 && (
        <>
          <h3 className="day-label">Lịch hẹn</h3>
          <div className="stack">
            {active.appointments.map((a) => (
              <div key={a.id}>
                <p className="hint">{dayLabel(a.startsAt)}</p>
                <AppointmentCard appointment={a} onOpen={onOpenAppointment} />
              </div>
            ))}
          </div>
        </>
      )}
    </section>
  );
}
