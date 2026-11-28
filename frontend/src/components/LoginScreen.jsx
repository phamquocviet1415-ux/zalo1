import { useState } from 'react';

export default function LoginScreen({ initialApiUrl = '', hasPresetApiUrl = false, isPhpMode = false, onSubmit }) {
  const [password, setPassword] = useState('');
  const [apiUrl, setApiUrl] = useState(initialApiUrl);
  const [showServer, setShowServer] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    if (!password) { setError('Vui lòng nhập mật khẩu'); return; }
    setBusy(true);
    setError('');
    try {
      await onSubmit(password, apiUrl.trim());
    } catch (err) {
      setError(err.message);
      if (!isPhpMode && (err.status === 0 || err.status === 404 || err.status === 502)) setShowServer(true);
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

          {showServer ? (
            <label className="field" style={{ marginTop: 12 }}>
              <span>Máy chủ API ngoài <em>(tùy chọn – để trống nếu chạy trên InfinityFree)</em></span>
              <input
                id="login-api-url"
                type="url"
                placeholder="https://ten-app.up.railway.app"
                value={apiUrl}
                onChange={(e) => setApiUrl(e.target.value)}
              />
            </label>
          ) : (
            !hasPresetApiUrl && !isPhpMode && (
              <p className="hint" style={{ marginTop: 10 }}>
                <button type="button" id="toggle-server" className="link-button" onClick={() => setShowServer(true)}>
                  Cấu hình máy chủ API ngoài
                </button>
              </p>
            )
          )}

          {error && <p className="form-error" style={{ marginTop: 12 }} role="alert">{error}</p>}
          <button id="login-submit" className="button button-primary button-block" type="submit" disabled={busy}>
            {busy ? 'Đang kiểm tra…' : 'Vào ứng dụng'}
          </button>
        </form>
      </div>
    </main>
  );
}
