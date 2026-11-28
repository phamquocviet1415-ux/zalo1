import { useCallback, useEffect, useMemo, useState } from 'react';
import { createApi } from './lib/api';
import { longDateLabel } from './lib/datetime';
import LoginScreen from './components/LoginScreen';
import AppointmentForm from './components/AppointmentForm';
import NoteForm from './components/NoteForm';
import SearchView from './components/SearchView';
import { AppointmentsView, NotesView } from './components/Lists';
import { CalendarIcon, LogoutIcon, NoteIcon, PlusIcon, SearchIcon } from './components/Icons';

const STORAGE_KEY = 'za_password';
const API_URL_STORAGE_KEY = 'za_api_url';

function presetApiUrl() {
  const fromWindow = typeof window !== 'undefined' && window.ZALO_APP_CONFIG && window.ZALO_APP_CONFIG.API_URL;
  return String(fromWindow || import.meta.env.VITE_API_URL || '').trim();
}

function isPhpApiEnabled() {
  return Boolean(typeof window !== 'undefined' && window.ZALO_APP_CONFIG && window.ZALO_APP_CONFIG.USE_PHP_API);
}

function currentApiUrl() {
  return presetApiUrl() || localStorage.getItem(API_URL_STORAGE_KEY) || '';
}

const TABS = [
  { id: 'appointments', label: 'Lịch hẹn', Icon: CalendarIcon },
  { id: 'notes', label: 'Ghi chú', Icon: NoteIcon },
  { id: 'search', label: 'Tra cứu', Icon: SearchIcon },
];

export default function App({ fetchImpl }) {
  const [password, setPassword] = useState(() => localStorage.getItem(STORAGE_KEY) || '');
  const [tab, setTab] = useState('appointments');
  const [appointments, setAppointments] = useState([]);
  const [notes, setNotes] = useState([]);
  const [loading, setLoading] = useState(() => Boolean(localStorage.getItem(STORAGE_KEY)));
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [showPast, setShowPast] = useState(false);
  const [editing, setEditing] = useState(null); // { kind: 'appointment'|'note', item: object|null }
  const [toast, setToast] = useState('');

  const api = useMemo(
    () => createApi({
      getBaseUrl: currentApiUrl,
      getPhpMode: isPhpApiEnabled,
      getPassword: () => localStorage.getItem(STORAGE_KEY),
      ...(fetchImpl ? { fetch: fetchImpl } : {}),
    }),
    [fetchImpl],
  );

  const logout = useCallback(() => {
    localStorage.removeItem(STORAGE_KEY);
    setPassword('');
    setAppointments([]);
    setNotes([]);
    setEditing(null);
  }, []);

  const showError = useCallback((err) => {
    if (err.status === 401) { logout(); return; }
    setToast(err.message);
  }, [logout]);

  const reload = useCallback(async () => {
    try {
      const [a, n] = await Promise.all([api.listAppointments({ upcomingOnly: !showPast }), api.listNotes()]);
      setAppointments(a);
      setNotes(n);
      setNowMs(Date.now());
    } catch (err) {
      showError(err);
    } finally {
      setLoading(false);
    }
  }, [api, showPast, showError]);

  useEffect(() => {
    if (!password) return;
    void reload();
  }, [password, reload]);

  useEffect(() => {
    if (!password || fetchImpl || presetApiUrl()) return undefined;
    void api.zaloTick().catch(() => {});
    const timer = setInterval(() => { void api.zaloTick().catch(() => {}); }, 25000);
    return () => clearInterval(timer);
  }, [password, fetchImpl, api]);

  useEffect(() => {
    if (!toast) return undefined;
    const t = setTimeout(() => setToast(''), 3500);
    return () => clearTimeout(t);
  }, [toast]);

  async function handleLogin(candidate, customApiUrl = '') {
    localStorage.setItem(STORAGE_KEY, candidate);
    if (customApiUrl) localStorage.setItem(API_URL_STORAGE_KEY, customApiUrl);
    else if (isPhpApiEnabled()) localStorage.removeItem(API_URL_STORAGE_KEY);
    try {
      await api.checkAuth();
      setLoading(true);
      setPassword(candidate);
    } catch (err) {
      localStorage.removeItem(STORAGE_KEY);
      throw err;
    }
  }

  async function saveItem(data) {
    const { kind, item } = editing;
    try {
      if (kind === 'appointment') {
        if (item) await api.updateAppointment(item.id, data); else await api.createAppointment(data);
      } else if (item) await api.updateNote(item.id, data); else await api.createNote(data);
    } catch (err) {
      if (err.status === 401) { logout(); return; }
      throw err;
    }
    setEditing(null);
    setToast(item ? 'Đã cập nhật' : 'Đã lưu');
    await reload();
  }

  async function deleteItem() {
    const { kind, item } = editing;
    if (!window.confirm(kind === 'appointment' ? 'Xóa lịch hẹn này?' : 'Xóa ghi chú này?')) return;
    try {
      if (kind === 'appointment') await api.deleteAppointment(item.id); else await api.deleteNote(item.id);
      setEditing(null);
      setToast('Đã xóa');
      await reload();
    } catch (err) {
      showError(err);
    }
  }

  if (!password) {
    return (
      <LoginScreen
        initialApiUrl={localStorage.getItem(API_URL_STORAGE_KEY) || ''}
        hasPresetApiUrl={Boolean(presetApiUrl())}
        isPhpMode={isPhpApiEnabled()}
        onSubmit={handleLogin}
      />
    );
  }

  const openAppointment = (item) => setEditing({ kind: 'appointment', item });
  const openNote = (item) => setEditing({ kind: 'note', item });

  return (
    <div className="app">
      <header className="topbar">
        <div>
          <p className="topbar-date">{longDateLabel()}</p>
          <h1>Trợ lý Zalo</h1>
        </div>
        <button type="button" id="logout" className="icon-button" onClick={logout} aria-label="Đăng xuất" title="Đăng xuất">
          <LogoutIcon />
        </button>
      </header>

      <main className="content" role="tabpanel" aria-label={TABS.find((t) => t.id === tab).label}>
        {tab === 'appointments' && (
          <AppointmentsView appointments={appointments} loading={loading} showPast={showPast} nowMs={nowMs} onTogglePast={() => setShowPast((v) => !v)} onOpen={openAppointment} />
        )}
        {tab === 'notes' && <NotesView notes={notes} loading={loading} onOpen={openNote} />}
        {tab === 'search' && <SearchView api={api} onOpenNote={openNote} onOpenAppointment={openAppointment} onError={showError} />}
      </main>

      {tab !== 'search' && (
        <button
          type="button"
          id="fab-add"
          className="fab"
          aria-label={tab === 'appointments' ? 'Thêm lịch hẹn' : 'Thêm ghi chú'}
          onClick={() => setEditing({ kind: tab === 'appointments' ? 'appointment' : 'note', item: null })}
        >
          <PlusIcon />
        </button>
      )}

      <nav className="tabbar" role="tablist" aria-label="Điều hướng">
        {TABS.map(({ id, label, Icon }) => (
          <button key={id} id={`tab-${id}`} type="button" role="tab" aria-selected={tab === id} className="tab" onClick={() => setTab(id)}>
            <Icon />
            <span>{label}</span>
          </button>
        ))}
      </nav>

      {editing?.kind === 'appointment' && (
        <AppointmentForm appointment={editing.item} onSave={saveItem} onDelete={deleteItem} onClose={() => setEditing(null)} />
      )}
      {editing?.kind === 'note' && (
        <NoteForm note={editing.item} onSave={saveItem} onDelete={deleteItem} onClose={() => setEditing(null)} />
      )}

      <div className={`toast ${toast ? 'is-visible' : ''}`} role="status" aria-live="polite">{toast}</div>
    </div>
  );
}
