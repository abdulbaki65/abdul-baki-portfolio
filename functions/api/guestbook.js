const MAX_NAME_LENGTH = 60;
const MAX_ROLE_LENGTH = 60;
const MAX_MESSAGE_LENGTH = 300;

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
 * Cloudflare Pages Function handler for GET /api/guestbook
 * Returns up to 30 approved guestbook reviews (newest first).
 * @param {{ request: Request, env: Record<string, any> }} context
 */
export async function onRequestGet(context) {
  try {
    const db = context?.env?.DB;
    if (!db || typeof db.prepare !== 'function') {
      return jsonResponse({ entries: [] }, 200);
    }

    const result = await db
      .prepare(
        'SELECT id, name, role, message, created_at FROM guestbook WHERE approved = 1 ORDER BY id DESC LIMIT 30'
      )
      .all();

    const entries = Array.isArray(result?.results)
      ? result.results.map((row) => ({
          id: Number(row.id ?? 0),
          name: String(row.name ?? ''),
          role: String(row.role ?? ''),
          message: String(row.message ?? ''),
          created_at: row.created_at ? String(row.created_at) : null,
        }))
      : [];

    return jsonResponse({ entries }, 200);
  } catch (err) {
    console.error(
      '[Portfolio /api/guestbook] GET failed:',
      err instanceof Error ? err.message : String(err)
    );
    return jsonResponse({ entries: [] }, 200);
  }
}

/**
 * Cloudflare Pages Function handler for POST /api/guestbook
 * Validates and saves a new pending guestbook entry (approved = 0).
 * @param {{ request: Request, env: Record<string, any> }} context
 */
export async function onRequestPost(context) {
  try {
    let body;
    try {
      body = await context.request.json();
    } catch {
      return jsonResponse({ error: 'Invalid JSON request body.' }, 400);
    }

    const name = typeof body?.name === 'string' ? body.name.trim() : '';
    const role = typeof body?.role === 'string' ? body.role.trim() : '';
    const message =
      typeof body?.message === 'string' ? body.message.trim() : '';

    if (!name) {
      return jsonResponse({ error: 'Please enter your name.' }, 400);
    }
    if (name.length > MAX_NAME_LENGTH) {
      return jsonResponse(
        { error: `Name must be ${MAX_NAME_LENGTH} characters or fewer.` },
        400
      );
    }
    if (role.length > MAX_ROLE_LENGTH) {
      return jsonResponse(
        { error: `Role must be ${MAX_ROLE_LENGTH} characters or fewer.` },
        400
      );
    }
    if (!message) {
      return jsonResponse({ error: 'Please write a short message.' }, 400);
    }
    if (message.length > MAX_MESSAGE_LENGTH) {
      return jsonResponse(
        { error: `Message must be ${MAX_MESSAGE_LENGTH} characters or fewer.` },
        400
      );
    }

    const db = context?.env?.DB;
    if (!db || typeof db.prepare !== 'function') {
      return jsonResponse(
        { error: 'Guestbook database is not configured in this environment.' },
        503
      );
    }

    await db
      .prepare(
        'INSERT INTO guestbook (name, role, message, approved) VALUES (?, ?, ?, 0)'
      )
      .bind(name, role, message)
      .run();

    return jsonResponse({ ok: true }, 200);
  } catch (err) {
    console.error(
      '[Portfolio /api/guestbook] POST failed:',
      err instanceof Error ? err.message : String(err)
    );
    return jsonResponse(
      { error: 'Unable to submit your review right now. Please try again.' },
      500
    );
  }
}
