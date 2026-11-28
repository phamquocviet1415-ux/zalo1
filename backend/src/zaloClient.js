// Client for the Zalo Bot Platform HTTP API.
// Docs: https://docs.zaloplatforms.com/docs/BOT/apis/sendMessage
const ZALO_API_BASE = 'https://bot-api.zaloplatforms.com';
const MAX_TEXT = 2000;

async function defaultPost(url, body) {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(10000),
  });
  return res.json();
}

function truncate(text) {
  return text.length > MAX_TEXT ? `${text.slice(0, MAX_TEXT - 1)}…` : text;
}

function createZaloClient({ token, post = defaultPost }) {
  const base = `${ZALO_API_BASE}/bot${token}`;

  // Never include the URL (it contains the token) in error messages.
  async function call(method, body) {
    let data;
    try {
      data = await post(`${base}/${method}`, body);
    } catch (err) {
      throw new Error(`Zalo ${method} request failed: ${err.name}`);
    }
    if (!data || data.ok !== true) {
      const code = data && data.error_code;
      const desc = data && data.description;
      throw new Error(`Zalo ${method} failed: ${code ?? 'unknown'} ${desc ?? ''}`.trim());
    }
    return data.result;
  }

  return {
    async sendMessage(chatId, text) {
      const clean = String(text ?? '').trim();
      if (!clean) throw new Error('Refusing to send empty message');
      return call('sendMessage', { chat_id: String(chatId), text: truncate(clean) });
    },
    async setWebhook(url, secretToken) {
      return call('setWebhook', { url, secret_token: secretToken });
    },
  };
}

module.exports = { createZaloClient, ZALO_API_BASE };
