const express = require('express');
const router = express.Router();
const db = require('../config/db');

// GET /api/logs - Timewise operational activity log across all screens
router.get('/', async (req, res) => {
  try {
    const screen = String(req.query.screen || '').trim();
    const limit = Math.min(Math.max(Number(req.query.limit) || 150, 10), 500);

    const params = [];
    let whereClause = '';
    if (screen && screen !== 'all') {
      params.push(screen);
      whereClause = `WHERE screen = $${params.length}`;
    }

    params.push(limit);
    const { rows } = await db.query(
      `SELECT id, screen, action, actor, order_id, token_no, table_no, summary, metadata, created_at
       FROM activity_logs
       ${whereClause}
       ORDER BY id DESC
       LIMIT $${params.length}`,
      params
    );

    res.json({ logs: rows });
  } catch (err) {
    console.error('Error fetching activity logs:', err);
    res.status(500).json({ error: 'Failed to load activity logs' });
  }
});

module.exports = router;
