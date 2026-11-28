const ORDER_HISTORY_KEY = 'garix_counter_orders_v1';
const MAX_HISTORY_ITEMS = 12;

export function getOrderHistory() {
  try {
    const raw = JSON.parse(localStorage.getItem(ORDER_HISTORY_KEY) || '[]');
    if (!Array.isArray(raw)) return [];
    return raw.filter((o) => o && o.id);
  } catch {
    return [];
  }
}

export function saveOrderToHistory(order) {
  if (!order || !order.id) return getOrderHistory();
  try {
    const existing = getOrderHistory();
    const compact = {
      id: order.id,
      token_no: order.token_no || order.id,
      customer_name: order.customer_name || '',
      whatsapp_number: order.whatsapp_number || '',
      total_amount: Number(order.total_amount || 0),
      status: order.status || 'queued',
      estimated_minutes: order.estimated_minutes || 4,
      notes: order.notes || '',
      items: Array.isArray(order.items) ? order.items : [],
      whatsappLogs: Array.isArray(order.whatsappLogs) ? order.whatsappLogs : [],
      paid_at: order.paid_at || null,
      created_at: order.created_at || new Date().toISOString(),
    };

    const merged = [compact, ...existing.filter((o) => String(o.id) !== String(order.id))].slice(
      0,
      MAX_HISTORY_ITEMS
    );
    localStorage.setItem(ORDER_HISTORY_KEY, JSON.stringify(merged));
    return merged;
  } catch {
    return getOrderHistory();
  }
}
