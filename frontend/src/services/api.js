import axios from 'axios';

export const API_ORIGIN = (import.meta.env.VITE_API_URL || '').replace(/\/$/, '');
export const SOCKET_ORIGIN = API_ORIGIN || '/';

const api = axios.create({
  baseURL: `${API_ORIGIN}/api`,
  timeout: 25000,
  headers: {
    'Content-Type': 'application/json',
  },
});

// Retry idempotent GET requests once on transient network / timeout drops
api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const config = error?.config;
    const isGet = config && String(config.method || 'get').toLowerCase() === 'get';
    const isTransient = !error?.response || error?.code === 'ECONNABORTED' || error?.response?.status >= 502;
    if (isGet && isTransient && !config._retried) {
      config._retried = true;
      await new Promise((r) => setTimeout(r, 450));
      return api(config);
    }
    return Promise.reject(error);
  }
);

export const getQrPngUrl = (targetUrl) =>
  `${API_ORIGIN}/api/settings/qr?format=png&url=${encodeURIComponent(targetUrl)}`;

// Customer Menu & ETA
export const getMenu = async () => (await api.get('/menu')).data;
export const getQueueEta = async () => (await api.get('/orders/eta')).data;
export const getCartUpsells = async (cartItemIds) =>
  (await api.post('/orders/upsells', { cartItemIds })).data;

// Checkout, Payment Verification & Tracking
export const createCheckout = async (payload) =>
  (await api.post('/orders/checkout', payload)).data;
export const verifyPayment = async (orderId, payload) =>
  (await api.post(`/orders/${orderId}/verify-payment`, payload)).data;
export const getOrderStatus = async (orderId) =>
  (await api.get(`/orders/${orderId}`)).data;

// Kitchen Display
export const getKitchenOrders = async () =>
  (await api.get('/orders/kitchen')).data;
export const updateOrderStatus = async (orderId, status) =>
  (await api.put(`/orders/${orderId}/status`, { status })).data;
export const updateOrderNotes = async (orderId, notes) =>
  (await api.put(`/orders/${orderId}/notes`, { notes })).data;
export const completeTableOrders = async (tableNo) =>
  (await api.put(`/orders/table/${tableNo}/complete`)).data;
export const collectCashPayment = async (orderId) =>
  (await api.post(`/orders/${orderId}/collect-cash`)).data;
export const getActivityLogs = async ({ screen = 'all', limit = 150 } = {}) =>
  (await api.get('/logs', { params: { screen, limit } })).data;
export const exportOrdersBilling = async ({ from, to, type = 'orders', format = 'json' } = {}) =>
  (await api.get('/orders/export', { params: { from, to, type, format } })).data;
export const getOrdersExportUrl = ({ from, to, type = 'orders', format = 'csv' } = {}) => {
  const params = new URLSearchParams();
  if (from) params.set('from', from);
  if (to) params.set('to', to);
  params.set('type', type);
  params.set('format', format);
  return `${API_ORIGIN}/api/orders/export?${params.toString()}`;
};
export const getWhatsAppLogs = async () =>
  (await api.get('/orders/whatsapp-logs')).data;

// Admin Menu Management
export const getAllMenu = async () => (await api.get('/menu/all')).data;
export const addMenuItem = async (payload) =>
  (await api.post('/menu', payload)).data;
export const bulkAddMenuItems = async (items) =>
  (await api.post('/menu/bulk', { items })).data;
export const updateMenuItem = async (id, payload) =>
  (await api.put(`/menu/${id}`, payload)).data;
export const deleteMenuItem = async (id) =>
  (await api.delete(`/menu/${id}`)).data;

// AI Endpoints
export const getAiStatus = async () => (await api.get('/ai/status')).data;
export const aiImportMenu = async (payload) =>
  (await api.post('/ai/menu-import', payload)).data;
export const aiGenerateUpsells = async () =>
  (await api.post('/ai/generate-upsells')).data;
export const getAiDailyDigest = async (date) =>
  (await api.get('/ai/daily-digest', { params: date ? { date } : {} })).data;
export const sendAiDigestWhatsApp = async (payload) =>
  (await api.post('/ai/daily-digest/send-whatsapp', payload)).data;
export const aiRecommendMenu = async (payload) =>
  (await api.post('/ai/recommend', payload)).data;
export const aiAutoWriteItem = async (payload) =>
  (await api.post('/ai/auto-write-item', payload)).data;
export const getAiComboSuggestions = async () =>
  (await api.get('/ai/combo-suggestions')).data;

// Cafe Settings & Master Counter QR
export const getSettings = async () => (await api.get('/settings')).data;
export const updateSettings = async (payload) =>
  (await api.put('/settings', payload)).data;
export const getCounterQr = async (url) =>
  (await api.get('/settings/qr', { params: { url } })).data;
export const getWhatsAppWebStatus = async () =>
  (await api.get('/settings/whatsapp-web')).data;
export const connectWhatsAppWeb = async (forceNew = false, phoneNumber = '') =>
  (await api.post('/settings/whatsapp-web/connect', { forceNew, phoneNumber })).data;
export const disconnectWhatsAppWeb = async () =>
  (await api.post('/settings/whatsapp-web/disconnect')).data;

// Stock & Profit Pulse
export const getInventorySummary = async ({ from, to } = {}) =>
  (await api.get('/inventory/summary', { params: { from, to } })).data;
export const addStockItem = async (payload) =>
  (await api.post('/inventory/items', payload)).data;
export const updateStockItem = async (id, payload) =>
  (await api.put(`/inventory/items/${id}`, payload)).data;
export const submitEodStockCheck = async (payload) =>
  (await api.post('/inventory/eod-check', payload)).data;
export const deleteStockItem = async (id) =>
  (await api.delete(`/inventory/items/${id}`)).data;
export const logStockRestock = async (payload) =>
  (await api.post('/inventory/restocks', payload)).data;
export const deleteStockRestock = async (id) =>
  (await api.delete(`/inventory/restocks/${id}`)).data;

export default api;
