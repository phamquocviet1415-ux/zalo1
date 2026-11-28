const { createZaloClient, ZALO_API_BASE } = require('../src/zaloClient');

describe('zaloClient.sendMessage', () => {
  test('posts chat_id and text to the bot-specific sendMessage endpoint', async () => {
    const calls = [];
    const post = async (url, body) => {
      calls.push({ url, body });
      return { ok: true, result: { message_id: 'm1' } };
    };
    const zalo = createZaloClient({ token: '123:abc', post });

    const result = await zalo.sendMessage('chat-1', 'Xin chào');

    expect(calls).toEqual([
      { url: `${ZALO_API_BASE}/bot123:abc/sendMessage`, body: { chat_id: 'chat-1', text: 'Xin chào' } },
    ]);
    expect(result).toEqual({ message_id: 'm1' });
  });

  test('truncates text to the 2000-character Zalo limit', async () => {
    let sent;
    const zalo = createZaloClient({ token: 't', post: async (_u, body) => { sent = body; return { ok: true, result: {} }; } });

    await zalo.sendMessage('c', 'a'.repeat(2500));

    expect(sent.text).toHaveLength(2000);
    expect(sent.text.endsWith('…')).toBe(true);
  });

  test('throws when Zalo answers ok:false, without leaking the token', async () => {
    const zalo = createZaloClient({ token: 'SECRET-TOKEN', post: async () => ({ ok: false, error_code: 401, description: 'Unauthorized' }) });

    await expect(zalo.sendMessage('c', 'hi')).rejects.toThrow(/401/);
    await expect(zalo.sendMessage('c', 'hi')).rejects.not.toThrow(/SECRET-TOKEN/);
  });

  test('refuses to send empty text', async () => {
    const zalo = createZaloClient({ token: 't', post: async () => ({ ok: true }) });
    await expect(zalo.sendMessage('c', '   ')).rejects.toThrow(/empty/i);
  });
});

describe('zaloClient.setWebhook', () => {
  test('posts url and secret_token', async () => {
    let call;
    const zalo = createZaloClient({ token: 't', post: async (url, body) => { call = { url, body }; return { ok: true, result: {} }; } });

    await zalo.setWebhook('https://x.up.railway.app/api/zalo/webhook', 'secret-123');

    expect(call).toEqual({
      url: `${ZALO_API_BASE}/bott/setWebhook`,
      body: { url: 'https://x.up.railway.app/api/zalo/webhook', secret_token: 'secret-123' },
    });
  });
});
