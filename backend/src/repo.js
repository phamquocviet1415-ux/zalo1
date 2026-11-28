const iso = (d) => (d ? new Date(d).toISOString() : null);

function toAppointment(r) {
  return {
    id: r.id,
    title: r.title,
    startsAt: iso(r.starts_at),
    location: r.location,
    notes: r.notes,
    remindMinutes: r.remind_minutes,
    remindedAt: iso(r.reminded_at),
  };
}

function toNote(r) {
  return { id: r.id, title: r.title, content: r.content, createdAt: iso(r.created_at), updatedAt: iso(r.updated_at) };
}

// Escape LIKE wildcards so "50%" searches for a literal percent sign.
function likePattern(q) {
  return `%${q.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
}

function createRepo(pool) {
  const rows = async (sql, params = []) => (await pool.execute(sql, params))[0];

  async function getAppointment(id) {
    const [r] = await rows('SELECT * FROM appointments WHERE id = ?', [id]);
    return r ? toAppointment(r) : null;
  }

  async function getNote(id) {
    const [r] = await rows('SELECT * FROM notes WHERE id = ?', [id]);
    return r ? toNote(r) : null;
  }

  return {
    getAppointment,
    getNote,

    async listAppointments({ upcomingOnly = false } = {}) {
      const where = upcomingOnly ? 'WHERE starts_at >= UTC_TIMESTAMP() - INTERVAL 1 HOUR' : '';
      return (await rows(`SELECT * FROM appointments ${where} ORDER BY starts_at ASC LIMIT 500`)).map(toAppointment);
    },

    async appointmentsBetween(start, end) {
      return (await rows(
        'SELECT * FROM appointments WHERE starts_at >= ? AND starts_at < ? ORDER BY starts_at ASC, id ASC LIMIT 100',
        [start, end],
      )).map(toAppointment);
    },

    async createAppointment({ title, startsAt, location = null, notes = null, remindMinutes = 30 }) {
      const [res] = await pool.execute(
        'INSERT INTO appointments (title, starts_at, location, notes, remind_minutes) VALUES (?, ?, ?, ?, ?)',
        [title, startsAt, location, notes, remindMinutes],
      );
      return getAppointment(res.insertId);
    },

    async updateAppointment(id, fields) {
      const map = { title: 'title', startsAt: 'starts_at', location: 'location', notes: 'notes', remindMinutes: 'remind_minutes' };
      const sets = [];
      const values = [];
      for (const [key, col] of Object.entries(map)) {
        if (fields[key] !== undefined) { sets.push(`${col} = ?`); values.push(fields[key]); }
      }
      // A new time or lead time means the reminder must fire again.
      if (fields.startsAt !== undefined || fields.remindMinutes !== undefined) sets.push('reminded_at = NULL');
      if (sets.length) {
        const [res] = await pool.execute(`UPDATE appointments SET ${sets.join(', ')} WHERE id = ?`, [...values, id]);
        if (res.affectedRows === 0) return null;
      }
      return getAppointment(id);
    },

    async deleteAppointment(id) {
      const [res] = await pool.execute('DELETE FROM appointments WHERE id = ?', [id]);
      return res.affectedRows > 0;
    },

    // Not yet reminded, inside the reminder window, and not more than 5 minutes past start.
    async dueReminders() {
      return (await rows(
        `SELECT * FROM appointments
         WHERE reminded_at IS NULL
           AND starts_at > UTC_TIMESTAMP() - INTERVAL 5 MINUTE
           AND starts_at - INTERVAL remind_minutes MINUTE <= UTC_TIMESTAMP()
         ORDER BY starts_at ASC LIMIT 50`,
      )).map(toAppointment);
    },

    async markReminded(id) {
      await pool.execute('UPDATE appointments SET reminded_at = UTC_TIMESTAMP() WHERE id = ?', [id]);
    },

    async listNotes() {
      return (await rows('SELECT * FROM notes ORDER BY updated_at DESC, id DESC LIMIT 500')).map(toNote);
    },

    async createNote({ title, content = null }) {
      const [res] = await pool.execute('INSERT INTO notes (title, content) VALUES (?, ?)', [title, content]);
      return getNote(res.insertId);
    },

    async updateNote(id, fields) {
      const sets = [];
      const values = [];
      if (fields.title !== undefined) { sets.push('title = ?'); values.push(fields.title); }
      if (fields.content !== undefined) { sets.push('content = ?'); values.push(fields.content); }
      if (sets.length) {
        const [res] = await pool.execute(`UPDATE notes SET ${sets.join(', ')} WHERE id = ?`, [...values, id]);
        if (res.affectedRows === 0) return null;
      }
      return getNote(id);
    },

    async deleteNote(id) {
      const [res] = await pool.execute('DELETE FROM notes WHERE id = ?', [id]);
      return res.affectedRows > 0;
    },

    async search(q) {
      const p = likePattern(q);
      const notes = await rows(
        'SELECT * FROM notes WHERE title LIKE ? OR content LIKE ? ORDER BY updated_at DESC LIMIT 20',
        [p, p],
      );
      const appointments = await rows(
        'SELECT * FROM appointments WHERE title LIKE ? OR notes LIKE ? OR location LIKE ? ORDER BY starts_at DESC LIMIT 20',
        [p, p, p],
      );
      return { notes: notes.map(toNote), appointments: appointments.map(toAppointment) };
    },
  };
}

module.exports = { createRepo };
