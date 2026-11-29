/**
 * Helper to create a JSON Response with safe headers.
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
    // Fallback to fixed UTC+6 offset (Bangladesh has no daylight saving time)
  }

  const dhakaNow = new Date(Date.now() + 6 * 60 * 60 * 1000);
  const y = dhakaNow.getUTCFullYear();
  const m = String(dhakaNow.getUTCMonth() + 1).padStart(2, '0');
  const d = String(dhakaNow.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Cloudflare Pages Function handler for POST /api/visit
 * Increments today's visitor counter in Cloudflare D1 (`daily_visits`).
 * @param {{ request: Request, env: Record<string, any> }} context
 */
export async function onRequestPost(context) {
  try {
    const db = context?.env?.DB;
    if (db && typeof db.prepare === 'function') {
      const visitDate = getDhakaDateString();
      await db
        .prepare(
          'INSERT INTO daily_visits (visit_date, count) VALUES (?, 1) ON CONFLICT(visit_date) DO UPDATE SET count = count + 1'
        )
        .bind(visitDate)
        .run();
    }
  } catch (err) {
    console.error(
      '[Portfolio /api/visit] D1 daily_visits update failed:',
      err instanceof Error ? err.message : String(err)
    );
  }

  return jsonResponse({ ok: true }, 200);
}
