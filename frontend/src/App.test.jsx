import { test, expect, vi, beforeEach } from 'vitest';
import { render, screen, within, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import App from './App';

// A tiny fake backend behind fetch.
function fakeServer({ password = 'pw' } = {}) {
  const state = { appointments: [], notes: [], seq: 1 };
  const json = (status, body) => ({ ok: status < 300, status, json: async () => body });
  const fetch = vi.fn(async (url, init = {}) => {
    const auth = init.headers?.Authorization;
    if (auth !== `Bearer ${password}`) return json(401, { error: 'Sai mật khẩu' });
    const { pathname, searchParams } = new URL(url, 'http://x');
    const method = init.method || 'GET';
    const body = init.body ? JSON.parse(init.body) : null;
    if (pathname === '/api/auth/check') return json(200, { ok: true });
    if (pathname === '/api/appointments' && method === 'GET') return json(200, state.appointments);
    if (pathname === '/api/appointments' && method === 'POST') {
      const row = { id: state.seq++, remindMinutes: 30, location: null, notes: null, remindedAt: null, ...body };
      state.appointments.push(row);
      return json(201, row);
    }
    if (pathname === '/api/notes' && method === 'GET') return json(200, state.notes);
    if (pathname === '/api/notes' && method === 'POST') {
      const row = { id: state.seq++, content: null, ...body };
      state.notes.unshift(row);
      return json(201, row);
    }
    const noteMatch = pathname.match(/^\/api\/notes\/(\d+)$/);
    if (noteMatch && method === 'DELETE') {
      state.notes = state.notes.filter((n) => n.id !== Number(noteMatch[1]));
      return { ok: true, status: 204, json: async () => null };
    }
    if (pathname === '/api/search') {
      const q = searchParams.get('q').toLowerCase();
      return json(200, { notes: state.notes.filter((n) => n.title.toLowerCase().includes(q)), appointments: [] });
    }
    return json(404, { error: 'not found' });
  });
  return { fetch, state };
}

beforeEach(() => {
  localStorage.clear();
  vi.useRealTimers();
});

async function login(user, password = 'pw') {
  await user.type(screen.getByLabelText('Mật khẩu'), password);
  await user.click(screen.getByRole('button', { name: 'Vào ứng dụng' }));
}

test('shows an error for a wrong password and stays on the login screen', async () => {
  const { fetch } = fakeServer();
  const user = userEvent.setup();
  render(<App fetchImpl={fetch} />);

  await login(user, 'sai');

  expect(await screen.findByRole('alert')).toHaveTextContent('Sai mật khẩu');
  expect(localStorage.getItem('za_password')).toBeNull();
});

test('logs in, remembers the password, and shows the empty appointments state', async () => {
  const { fetch } = fakeServer();
  const user = userEvent.setup();
  render(<App fetchImpl={fetch} />);

  await login(user);

  expect(await screen.findByText(/chưa có lịch hẹn/i)).toBeInTheDocument();
  expect(localStorage.getItem('za_password')).toBe('pw');
});

test('creates an appointment from the form and lists it', async () => {
  const { fetch, state } = fakeServer();
  localStorage.setItem('za_password', 'pw');
  const user = userEvent.setup();
  render(<App fetchImpl={fetch} />);

  await user.click(await screen.findByRole('button', { name: 'Thêm lịch hẹn' }));
  const dialog = screen.getByRole('dialog');
  await user.type(within(dialog).getByLabelText('Việc cần làm'), 'Khám răng');
  await user.clear(within(dialog).getByLabelText('Ngày'));
  await user.type(within(dialog).getByLabelText('Ngày'), '2099-12-01');
  await user.clear(within(dialog).getByLabelText('Giờ'));
  await user.type(within(dialog).getByLabelText('Giờ'), '09:30');
  await user.click(within(dialog).getByRole('button', { name: '1 giờ' }));
  await user.click(within(dialog).getByRole('button', { name: 'Lưu' }));

  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  expect(state.appointments[0]).toMatchObject({ title: 'Khám răng', startsAt: '2099-12-01T02:30:00.000Z', remindMinutes: 60 });
  expect(await screen.findByText('Khám răng')).toBeInTheDocument();
  expect(screen.getByText('09:30')).toBeInTheDocument();
  expect(screen.getByText('Nhắc trước 1 giờ')).toBeInTheDocument();
});

test('the appointment form requires a title', async () => {
  const { fetch, state } = fakeServer();
  localStorage.setItem('za_password', 'pw');
  const user = userEvent.setup();
  render(<App fetchImpl={fetch} />);

  await user.click(await screen.findByRole('button', { name: 'Thêm lịch hẹn' }));
  await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Lưu' }));

  expect(within(screen.getByRole('dialog')).getByRole('alert')).toHaveTextContent(/nhập việc cần làm/i);
  expect(state.appointments).toHaveLength(0);
});

test('adds a note, finds it in search, then deletes it', async () => {
  const { fetch, state } = fakeServer();
  localStorage.setItem('za_password', 'pw');
  const user = userEvent.setup();
  vi.spyOn(window, 'confirm').mockReturnValue(true);
  render(<App fetchImpl={fetch} />);

  await user.click(await screen.findByRole('tab', { name: /ghi chú/i }));
  await user.click(screen.getByRole('button', { name: 'Thêm ghi chú' }));
  let dialog = screen.getByRole('dialog');
  await user.type(within(dialog).getByLabelText('Tiêu đề'), 'Wifi nhà');
  await user.type(within(dialog).getByLabelText('Nội dung'), 'Mật khẩu 123');
  await user.click(within(dialog).getByRole('button', { name: 'Lưu' }));
  expect(await screen.findByText('Wifi nhà')).toBeInTheDocument();

  await user.click(screen.getByRole('tab', { name: /tra cứu/i }));
  await user.type(screen.getByRole('searchbox'), 'wifi');
  expect(await screen.findByText('Wifi nhà')).toBeInTheDocument();

  await user.click(screen.getByRole('tab', { name: /ghi chú/i }));
  await user.click(await screen.findByText('Wifi nhà'));
  dialog = screen.getByRole('dialog');
  await user.click(within(dialog).getByRole('button', { name: 'Xóa' }));
  await waitFor(() => expect(state.notes).toHaveLength(0));
  expect(await screen.findByText(/chưa có ghi chú/i)).toBeInTheDocument();
});

test('logs out when the server rejects the stored password', async () => {
  const { fetch } = fakeServer({ password: 'new' });
  localStorage.setItem('za_password', 'old');
  render(<App fetchImpl={fetch} />);
  expect(await screen.findByLabelText('Mật khẩu')).toBeInTheDocument();
  expect(localStorage.getItem('za_password')).toBeNull();
});
