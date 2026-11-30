/**
 * Helper to create a JSON Response with safe no-store headers.
 * @param {Record<string, unknown>} payload
 * @param {number} status
 */
function jsonResponse(payload, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
    },
  });
}

/**
 * Constant-time string comparison using SHA-256 digests via Web Crypto API.
 * Prevents timing side-channel leaks regardless of password length.
 * @param {string} a
 * @param {string} b
 * @returns {Promise<boolean>}
 */
async function timingSafeStringEqual(a, b) {
  const encoder = new TextEncoder();
  const [hashA, hashB] = await Promise.all([
    crypto.subtle.digest('SHA-256', encoder.encode(a)),
    crypto.subtle.digest('SHA-256', encoder.encode(b)),
  ]);

  const bytesA = new Uint8Array(hashA);
  const bytesB = new Uint8Array(hashB);
  if (bytesA.length !== bytesB.length) return false;

  let diff = 0;
  for (let i = 0; i < bytesA.length; i++) {
    diff |= bytesA[i] ^ bytesB[i];
  }
  return diff === 0;
}

/**
 * Returns today's date in Bangladesh Standard Time (Asia/Dhaka) as YYYY-MM-DD.
 * @returns {string}
 */
function getDhakaDateString() {
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Dhaka',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(new Date());

    const year = parts.find((p) => p.type === 'year')?.value;
    const month = parts.find((p) => p.type === 'month')?.value;
    const day = parts.find((p) => p.type === 'day')?.value;

    if (year && month && day) {
      return `${year}-${month}-${day}`;
    }
  } catch {
    // Fallback to fixed UTC+6 offset (Bangladesh does not observe DST)
  }

  const dhakaNow = new Date(Date.now() + 6 * 60 * 60 * 1000);
  const y = dhakaNow.getUTCFullYear();
  const m = String(dhakaNow.getUTCMonth() + 1).padStart(2, '0');
  const d = String(dhakaNow.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Cloudflare Pages Function handler for POST /api/admin
 * Verifies ADMIN_PASSWORD and returns D1 analytics from daily_visits & chat_logs.
 * @param {{ request: Request, env: Record<string, any> }} context
 */
export async function onRequestPost(context) {
  try {
    const expectedPassword =
      typeof context?.env?.ADMIN_PASSWORD === 'string'
        ? context.env.ADMIN_PASSWORD
        : '';

    let body;
    try {
      body = await context.request.json();
    } catch {
      return jsonResponse({ error: 'Invalid password' }, 401);
    }

    const submittedPassword =
      typeof body?.password === 'string' ? body.password : '';

    if (
      !expectedPassword ||
      submittedPassword.length === 0 ||
      submittedPassword.length > 256
    ) {
      return jsonResponse({ error: 'Invalid password' }, 401);
    }

    const isMatch = await timingSafeStringEqual(
      submittedPassword,
      expectedPassword
    );
    if (!isMatch) {
      return jsonResponse({ error: 'Invalid password' }, 401);
    }

    const db = context?.env?.DB;
    if (!db || typeof db.prepare !== 'function') {
      return jsonResponse(
        { error: 'Database (DB) is not configured in Cloudflare Pages.' },
        503
      );
    }

    const todayDate = getDhakaDateString();

    // Handle optional authenticated guestbook moderation actions
    const action = typeof body?.action === 'string' ? body.action.trim() : '';
    if (action === 'approve_guestbook' || action === 'delete_guestbook') {
      const entryId = Number(body?.id);
      if (!Number.isInteger(entryId) || entryId <= 0) {
        return jsonResponse({ error: 'Invalid guestbook entry ID.' }, 400);
      }

      if (action === 'approve_guestbook') {
        await db
          .prepare('UPDATE guestbook SET approved = 1 WHERE id = ?')
          .bind(entryId)
          .run();
      } else {
        await db
          .prepare('DELETE FROM guestbook WHERE id = ?')
          .bind(entryId)
          .run();
      }
    }

    try {
      await db
        .prepare(
          "DELETE FROM chat_logs WHERE created_at < datetime('now', '-15 days')"
        )
        .run();
    } catch (cleanupErr) {
      console.error(
        '[Portfolio /api/admin] D1 chat_logs 15-day cleanup failed:',
        cleanupErr instanceof Error ? cleanupErr.message : String(cleanupErr)
      );
    }

    const [
      totalVisitsRow,
      dailyVisitsResult,
      chatLogsResult,
      totalQuestionsRow,
      guestbookResult,
    ] = await Promise.all([
      db
        .prepare(
          'SELECT COALESCE(SUM(count), 0) AS total_visits FROM daily_visits'
        )
        .first(),
      db
        .prepare(
          'SELECT visit_date, count FROM daily_visits ORDER BY visit_date DESC LIMIT 14'
        )
        .all(),
      db
        .prepare(
          'SELECT id, question, reply, created_at FROM chat_logs ORDER BY id DESC LIMIT 50'
        )
        .all(),
      db
        .prepare('SELECT COUNT(*) AS total_questions FROM chat_logs')
        .first(),
      db
        .prepare(
          'SELECT id, name, role, message, approved, created_at FROM guestbook ORDER BY approved ASC, id DESC LIMIT 50'
        )
        .all()
        .catch((gbErr) => {
          console.error(
            '[Portfolio /api/admin] D1 guestbook query failed:',
            gbErr instanceof Error ? gbErr.message : String(gbErr)
          );
          return { results: [] };
        }),
    ]);

    const dailyVisits = Array.isArray(dailyVisitsResult?.results)
      ? dailyVisitsResult.results.map((row) => ({
          visit_date: String(row.visit_date ?? ''),
          count: Number(row.count ?? 0),
        }))
      : [];

    const chatLogs = Array.isArray(chatLogsResult?.results)
      ? chatLogsResult.results.map((row) => ({
          id: Number(row.id ?? 0),
          question: String(row.question ?? ''),
          reply: String(row.reply ?? ''),
          created_at: row.created_at ? String(row.created_at) : null,
        }))
      : [];

    const guestbookEntries = Array.isArray(guestbookResult?.results)
      ? guestbookResult.results.map((row) => ({
          id: Number(row.id ?? 0),
          name: String(row.name ?? ''),
          role: String(row.role ?? ''),
          message: String(row.message ?? ''),
          approved: Number(row.approved ?? 0) === 1 ? 1 : 0,
          created_at: row.created_at ? String(row.created_at) : null,
        }))
      : [];

    const todayRow = dailyVisits.find((row) => row.visit_date === todayDate);
    const todayVisits = todayRow ? todayRow.count : 0;
    const totalVisits = Number(totalVisitsRow?.total_visits ?? 0);
    const totalQuestions = Number(
      totalQuestionsRow?.total_questions ?? chatLogs.length
    );

    return jsonResponse(
      {
        today_date: todayDate,
        today_visits: todayVisits,
        total_visits: totalVisits,
        total_questions: totalQuestions,
        daily_visits: dailyVisits,
        chat_logs: chatLogs,
        guestbook_entries: guestbookEntries,
      },
      200
    );
  } catch (err) {
    console.error(
      '[Portfolio /api/admin] Failed to load D1 analytics:',
      err instanceof Error ? err.message : String(err)
    );
    return jsonResponse(
      { error: 'Unable to load analytics right now. Please try again.' },
      500
    );
  }
}
