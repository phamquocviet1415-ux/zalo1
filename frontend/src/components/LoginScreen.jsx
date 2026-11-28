import { useState } from 'react';

export default function LoginScreen({ onSubmit }) {
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    if (!password) { setError('Vui lòng nhập mật khẩu'); return; }
    setBusy(true);
    setError('');
    try {
      await onSubmit(password);
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  }

  return (
    <main className="login">
      <div className="login-card">
        <div className="brand-mark" aria-hidden="true">Z</div>
        <h1>Trợ lý Zalo</h1>
        <p className="login-sub">Lịch hẹn, ghi chú và tra cứu – nhắc việc ngay trên Zalo.</p>
        <form onSubmit={handleSubmit} noValidate>
          <label className="field">
            <span>Mật khẩu</span>
            <input
              id="login-password"
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              aria-invalid={Boolean(error)}
            />
          </label>
          {error && <p className="form-error" role="alert">{error}</p>}
          <button id="login-submit" className="button button-primary button-block" type="submit" disabled={busy}>
            {busy ? 'Đang kiểm tra…' : 'Vào ứng dụng'}
          </button>
        </form>
      </div>
    </main>
  );
}
