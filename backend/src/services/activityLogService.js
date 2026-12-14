const db = require('../config/db');

/**
 * Record a timewise operational event across Menu/Checkout, Kitchen, Admin, or WhatsApp.
 * Never throws so primary order/menu actions remain resilient.
 */
async function recordActivity(
  {
    screen = 'System',
    action,
    actor = 'System',
    orderId = null,
    tokenNo = null,
    tableNo = null,
    summary,
    metadata = {},
  },
  io = null
) {
  try {
    const cleanScreen = String(screen || 'System').slice(0, 40);
    const cleanAction = String(action || 'event').slice(0, 60);
    const cleanActor = String(actor || 'System').slice(0, 60);
    const cleanSummary = String(summary || cleanAction);
    const metaJson = typeof metadata === 'string' ? metadata : JSON.stringify(metadata || {});

    const { rows } = await db.query(
      `INSERT INTO activity_logs
         (screen, action, actor, order_id, token_no, table_no, summary, metadata)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
       RETURNING id, screen, action, actor, order_id, token_no, table_no, summary, metadata, created_at`,
      [
        cleanScreen,
        cleanAction,
        cleanActor,
        orderId ? Number(orderId) : null,
        tokenNo != null ? Number(tokenNo) : null,
        tableNo != null ? Number(tableNo) : null,
        cleanSummary,
        metaJson,
      ]
    );

    const entry = rows[0];
    if (io && entry) {
      io.to('admin').emit('activity-log', entry);
    }
    return entry;
  } catch (err) {
    console.error('Activity log write skipped:', err.message);
    return null;
  }
}

module.exports = {
  recordActivity,
};
