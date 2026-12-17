import { useState, useEffect, useCallback } from 'react';
import {
  TrendingUp,
  IndianRupee,
  PackageCheck,
  AlertTriangle,
  Plus,
  Trash2,
  RefreshCw,
  ShoppingBag,
  Sparkles,
  CheckCircle2,
  XCircle,
} from 'lucide-react';
import {
  getInventorySummary,
  addStockItem,
  updateStockItem,
  deleteStockItem,
  logStockRestock,
  deleteStockRestock,
} from '../services/api';
import { subscribeRoom } from '../services/realtime';

function formatDateOffset(daysAgo = 0) {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  return d.toISOString().slice(0, 10);
}

const STATUS_META = {
  ok: {
    label: 'OK',
    pill: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    activeBtn: 'bg-emerald-600 text-white border-emerald-600',
  },
  low: {
    label: 'Low',
    pill: 'bg-amber-50 text-amber-800 border-amber-200',
    activeBtn: 'bg-amber-500 text-white border-amber-500',
  },
  out: {
    label: 'Out',
    pill: 'bg-rose-50 text-rose-700 border-rose-200',
    activeBtn: 'bg-rose-600 text-white border-rose-600',
  },
};

export default function StockProfitPanel({ onNotify }) {
  const today = formatDateOffset(0);
  const [preset, setPreset] = useState('7d');
  const [fromDate, setFromDate] = useState(formatDateOffset(6));
  const [toDate, setToDate] = useState(today);

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState('all');

  // Add Stock Item inline form
  const [showAddItem, setShowAddItem] = useState(false);
  const [newItem, setNewItem] = useState({
    name: '',
    category: 'Coffee & Dairy',
    unit: 'kg',
    par_level: '',
  });
  const [addingItem, setAddingItem] = useState(false);

  // Restock form
  const [restockForm, setRestockForm] = useState({
    stock_item_id: '',
    item_name: '',
    qty_label: '',
    total_cost: '',
    supplier: '',
  });
  const [savingRestock, setSavingRestock] = useState(false);

  const loadSummary = useCallback(async (from = fromDate, to = toDate) => {
    setLoading(true);
    try {
      const res = await getInventorySummary({ from, to });
      setData(res);
    } catch (err) {
      onNotify?.(err?.response?.data?.error || 'Could not load Stock & Profit summary');
    } finally {
      setLoading(false);
    }
  }, [fromDate, toDate, onNotify]);

  useEffect(() => {
    loadSummary(fromDate, toDate);
  }, [fromDate, toDate, loadSummary]);

  useEffect(() => {
    const unsubscribe = subscribeRoom('admin', {
      'inventory-updated': () => {
        loadSummary(fromDate, toDate);
      },
      'order-paid': () => {
        loadSummary(fromDate, toDate);
      },
    });
    return () => unsubscribe();
  }, [fromDate, toDate, loadSummary]);

  function applyPreset(key) {
    setPreset(key);
    const end = formatDateOffset(0);
    if (key === 'today') {
      setFromDate(end);
      setToDate(end);
    } else if (key === '7d') {
      setFromDate(formatDateOffset(6));
      setToDate(end);
    } else if (key === '30d') {
      setFromDate(formatDateOffset(29));
      setToDate(end);
    }
  }

  async function handleStatusTap(item, nextStatus) {
    if (item.status === nextStatus) return;
    // Optimistic update
    setData((prev) => {
      if (!prev) return prev;
      const updatedItems = prev.stockItems.map((s) =>
        s.id === item.id ? { ...s, status: nextStatus } : s
      );
      return {
        ...prev,
        stockItems: updatedItems,
        counts: {
          total: updatedItems.length,
          ok: updatedItems.filter((s) => s.status === 'ok').length,
          low: updatedItems.filter((s) => s.status === 'low').length,
          out: updatedItems.filter((s) => s.status === 'out').length,
        },
      };
    });
    try {
      await updateStockItem(item.id, { status: nextStatus, last_checked_by: 'Owner' });
    } catch {
      loadSummary(fromDate, toDate);
    }
  }

  async function handleAddStockItem(e) {
    e.preventDefault();
    if (!newItem.name.trim()) return;
    setAddingItem(true);
    try {
      await addStockItem(newItem);
      setNewItem({ name: '', category: 'Coffee & Dairy', unit: 'kg', par_level: '' });
      setShowAddItem(false);
      await loadSummary(fromDate, toDate);
    } catch (err) {
      onNotify?.(err?.response?.data?.error || 'Failed to add supply item');
    } finally {
      setAddingItem(false);
    }
  }

  async function handleDeleteStockItem(id) {
    try {
      await deleteStockItem(id);
      await loadSummary(fromDate, toDate);
    } catch {
      onNotify?.('Failed to remove supply item');
    }
  }

  function prefillRestock(item) {
    setRestockForm({
      stock_item_id: String(item.id),
      item_name: item.name,
      qty_label: item.par_level || `1 ${item.unit || 'batch'}`,
      total_cost: '',
      supplier: '',
    });
  }

  async function handleLogRestock(e) {
    e.preventDefault();
    const resolvedName = restockForm.item_name.trim();
    if (!resolvedName || restockForm.total_cost === '') return;
    setSavingRestock(true);
    try {
      await logStockRestock({
        stock_item_id: restockForm.stock_item_id ? Number(restockForm.stock_item_id) : null,
        item_name: resolvedName,
        qty_label: restockForm.qty_label.trim(),
        total_cost: Number(restockForm.total_cost),
        supplier: restockForm.supplier.trim(),
        restocked_at: toDate,
      });
      setRestockForm({
        stock_item_id: '',
        item_name: '',
        qty_label: '',
        total_cost: '',
        supplier: '',
      });
      await loadSummary(fromDate, toDate);
    } catch (err) {
      onNotify?.(err?.response?.data?.error || 'Failed to save restock bill');
    } finally {
      setSavingRestock(false);
    }
  }

  async function handleDeleteRestock(id) {
    try {
      await deleteStockRestock(id);
      await loadSummary(fromDate, toDate);
    } catch {
      onNotify?.('Failed to delete restock bill');
    }
  }

  const pulse = data?.profitPulse || {
    grossRevenue: 0,
    orderCount: 0,
    restockSpend: 0,
    cashProfit: 0,
    cashMarginPct: 0,
    estimatedCogs: 0,
    menuMarginProfit: 0,
    itemsWithCostCount: 0,
    totalMenuItems: 0,
    topItems: [],
  };
  const stockItems = data?.stockItems || [];
  const restocks = data?.restocks || [];
  const counts = data?.counts || { total: 0, ok: 0, low: 0, out: 0 };

  const visibleStock = stockItems.filter((item) => {
    if (statusFilter === 'attention') return item.status === 'low' || item.status === 'out';
    if (statusFilter === 'ok') return item.status === 'ok';
    return true;
  });

  const attentionCount = counts.low + counts.out;

  return (
    <div className="space-y-6">
      {/* Header + Date Range Switcher */}
      <div className="bg-white rounded-3xl p-5 border border-stone-200 shadow-sm flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-1.5 text-[11px] font-mono uppercase tracking-wider text-[#9E532E] font-bold">
            <Sparkles className="w-3.5 h-3.5" />
            Zero-Recipe Inventory &amp; Cash Profit
          </div>
          <h2 className="font-display font-bold text-xl text-[#2C1A11] mt-0.5">
            Stock &amp; Profit Pulse
          </h2>
          <p className="text-xs text-stone-500">
            Track real cash profit (Sales − Restock Bills) and morning shelf status without complex SOP recipes.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {[
            { id: 'today', label: 'Today' },
            { id: '7d', label: '7 Days' },
            { id: '30d', label: '30 Days' },
          ].map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => applyPreset(p.id)}
              className={`px-3.5 py-2 rounded-full text-xs font-semibold transition ${
                preset === p.id
                  ? 'bg-[#2C1A11] text-white'
                  : 'bg-[#FAF3EC] text-[#7D6657] hover:bg-[#EFE2D5]'
              }`}
            >
              {p.label}
            </button>
          ))}
          <input
            type="date"
            value={fromDate}
            onChange={(e) => {
              setPreset('custom');
              setFromDate(e.target.value);
            }}
            className="px-3 py-1.5 rounded-xl border border-stone-200 text-xs font-mono"
            aria-label="From date"
          />
          <span className="text-xs text-stone-400">to</span>
          <input
            type="date"
            value={toDate}
            onChange={(e) => {
              setPreset('custom');
              setToDate(e.target.value);
            }}
            className="px-3 py-1.5 rounded-xl border border-stone-200 text-xs font-mono"
            aria-label="To date"
          />
          <button
            type="button"
            onClick={() => loadSummary(fromDate, toDate)}
            className="p-2 rounded-xl border border-stone-200 hover:bg-stone-50 text-stone-600 transition"
            title="Refresh"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* 4-Card Profit & Shelf KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-3xl p-5 border border-stone-200 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-mono uppercase tracking-wider text-stone-500">
              Gross Sales
            </span>
            <div className="w-8 h-8 rounded-xl bg-[#FAF3EC] text-[#9E532E] flex items-center justify-center">
              <IndianRupee className="w-4 h-4" />
            </div>
          </div>
          <p className="font-display font-bold text-2xl text-[#2C1A11] mt-2 font-mono">
            ₹{Math.round(pulse.grossRevenue).toLocaleString('en-IN')}
          </p>
          <p className="text-xs text-stone-500 mt-1">
            From <strong className="text-stone-800">{pulse.orderCount}</strong> paid orders
          </p>
        </div>

        <div className="bg-white rounded-3xl p-5 border border-stone-200 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-mono uppercase tracking-wider text-stone-500">
              Stock Spend
            </span>
            <div className="w-8 h-8 rounded-xl bg-amber-50 text-amber-700 flex items-center justify-center">
              <ShoppingBag className="w-4 h-4" />
            </div>
          </div>
          <p className="font-display font-bold text-2xl text-[#2C1A11] mt-2 font-mono">
            ₹{Math.round(pulse.restockSpend).toLocaleString('en-IN')}
          </p>
          <p className="text-xs text-stone-500 mt-1">
            <strong className="text-stone-800">{restocks.length}</strong> restock bills logged
          </p>
        </div>

        <div className="bg-[#2C1A11] text-white rounded-3xl p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-mono uppercase tracking-wider text-[#EED7C5]">
              Net Cash Profit
            </span>
            <div className="w-8 h-8 rounded-xl bg-white/10 text-[#F7DEC4] flex items-center justify-center">
              <TrendingUp className="w-4 h-4" />
            </div>
          </div>
          <div className="flex items-baseline gap-2 mt-2">
            <p className="font-display font-bold text-2xl font-mono">
              ₹{Math.round(pulse.cashProfit).toLocaleString('en-IN')}
            </p>
            {pulse.grossRevenue > 0 && (
              <span
                className={`text-[11px] font-mono font-bold px-2 py-0.5 rounded-full ${
                  pulse.cashProfit >= 0
                    ? 'bg-emerald-500/20 text-emerald-300'
                    : 'bg-rose-500/20 text-rose-300'
                }`}
              >
                {pulse.cashMarginPct}% margin
              </span>
            )}
          </div>
          <p className="text-xs text-[#EED7C5]/80 mt-1">
            {pulse.itemsWithCostCount > 0
              ? `Item COGS est. profit: ₹${Math.round(pulse.menuMarginProfit).toLocaleString('en-IN')}`
              : 'Sales minus logged restock bills'}
          </p>
        </div>

        <div
          className={`rounded-3xl p-5 border shadow-sm ${
            attentionCount > 0
              ? 'bg-amber-50/70 border-amber-200'
              : 'bg-emerald-50/70 border-emerald-200'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-mono uppercase tracking-wider text-stone-600">
              Shelf Health
            </span>
            <div
              className={`w-8 h-8 rounded-xl flex items-center justify-center ${
                attentionCount > 0
                  ? 'bg-amber-100 text-amber-800'
                  : 'bg-emerald-100 text-emerald-700'
              }`}
            >
              {attentionCount > 0 ? (
                <AlertTriangle className="w-4 h-4" />
              ) : (
                <PackageCheck className="w-4 h-4" />
              )}
            </div>
          </div>
          <p className="font-display font-bold text-2xl text-[#2C1A11] mt-2">
            {attentionCount > 0 ? `${attentionCount} Need Restock` : 'All Stocked'}
          </p>
          <p className="text-xs text-stone-600 mt-1 font-mono">
            {counts.ok} OK · {counts.low} Low · {counts.out} Out
          </p>
        </div>
      </div>

      {/* Main 2-Column Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left 2 Columns: Shelf Status & Morning Restock List */}
        <div className="lg:col-span-2 bg-white rounded-3xl border border-stone-200 shadow-sm overflow-hidden flex flex-col">
          <div className="px-5 py-4 border-b border-stone-100 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="font-display font-bold text-base text-[#2C1A11]">
                Kitchen Shelf &amp; Morning Restock List
              </h3>
              <p className="text-xs text-stone-500">
                Staff updates this in 60s at closing. Tap <strong className="text-stone-700">+ Restock</strong> when supplies arrive.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {[
                { id: 'all', label: `All (${counts.total})` },
                { id: 'attention', label: `Needs Restock (${attentionCount})` },
                { id: 'ok', label: `OK (${counts.ok})` },
              ].map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setStatusFilter(f.id)}
                  className={`px-3 py-1.5 rounded-full text-xs font-semibold transition ${
                    statusFilter === f.id
                      ? 'bg-[#2C1A11] text-white'
                      : 'bg-stone-100 text-stone-600 hover:bg-stone-200'
                  }`}
                >
                  {f.label}
                </button>
              ))}
              <button
                type="button"
                onClick={() => setShowAddItem((v) => !v)}
                className="px-3 py-1.5 rounded-full bg-[#FAF3EC] hover:bg-[#EFE2D5] border border-[#E8D8C8] text-[#9E532E] text-xs font-bold flex items-center gap-1 transition"
              >
                <Plus className="w-3.5 h-3.5" />
                Add Supply
              </button>
            </div>
          </div>

          {showAddItem && (
            <form
              onSubmit={handleAddStockItem}
              className="px-5 py-3.5 bg-[#FAF3EC]/70 border-b border-[#E8D8C8] grid grid-cols-1 sm:grid-cols-5 gap-2.5 items-center"
            >
              <input
                type="text"
                placeholder="Supply name (e.g. Matcha Powder)"
                value={newItem.name}
                onChange={(e) => setNewItem({ ...newItem, name: e.target.value })}
                className="sm:col-span-2 px-3 py-2 rounded-xl border border-stone-200 bg-white text-xs"
                required
              />
              <select
                value={newItem.category}
                onChange={(e) => setNewItem({ ...newItem, category: e.target.value })}
                className="px-3 py-2 rounded-xl border border-stone-200 bg-white text-xs"
              >
                <option value="Coffee & Dairy">Coffee &amp; Dairy</option>
                <option value="Kitchen Prep">Kitchen Prep</option>
                <option value="Bakery">Bakery</option>
                <option value="Packaging">Packaging</option>
              </select>
              <input
                type="text"
                placeholder="Target (e.g. 2 kg)"
                value={newItem.par_level}
                onChange={(e) => setNewItem({ ...newItem, par_level: e.target.value })}
                className="px-3 py-2 rounded-xl border border-stone-200 bg-white text-xs"
              />
              <button
                type="submit"
                disabled={addingItem}
                className="px-3.5 py-2 rounded-xl bg-[#2C1A11] text-white text-xs font-bold hover:bg-[#3A2217] disabled:opacity-50"
              >
                {addingItem ? 'Saving…' : 'Save Supply'}
              </button>
            </form>
          )}

          <div className="divide-y divide-stone-100 max-h-[540px] overflow-y-auto">
            {visibleStock.length === 0 ? (
              <div className="p-10 text-center text-sm text-stone-400">
                {statusFilter === 'attention'
                  ? 'Nothing is Low or Out right now — kitchen is fully stocked!'
                  : 'No stock items yet. Click "Add Supply" to start tracking.'}
              </div>
            ) : (
              visibleStock.map((item) => {
                const meta = STATUS_META[item.status] || STATUS_META.ok;
                return (
                  <div
                    key={item.id}
                    className={`px-5 py-3.5 flex flex-wrap items-center justify-between gap-3 transition ${
                      item.status === 'out'
                        ? 'bg-rose-50/40'
                        : item.status === 'low'
                        ? 'bg-amber-50/35'
                        : 'hover:bg-stone-50/60'
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-semibold text-sm text-[#2C1A11]">
                          {item.name}
                        </span>
                        <span className="text-[10px] font-mono uppercase tracking-wider px-2 py-0.5 rounded-full bg-stone-100 text-stone-600">
                          {item.category}
                        </span>
                        <span
                          className={`text-[10px] font-mono font-bold uppercase px-2 py-0.5 rounded-full border ${meta.pill}`}
                        >
                          {meta.label}
                        </span>
                      </div>
                      <p className="text-[11px] text-stone-500 mt-0.5">
                        {item.par_level ? `Target: ${item.par_level}` : `Unit: ${item.unit}`}
                        {item.current_qty ? ` · On shelf: ${item.current_qty}` : ''}
                        {item.last_checked_by ? ` · Checked by ${item.last_checked_by}` : ''}
                      </p>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <div className="inline-flex rounded-xl border border-stone-200 bg-white p-0.5">
                        {['ok', 'low', 'out'].map((st) => (
                          <button
                            key={st}
                            type="button"
                            onClick={() => handleStatusTap(item, st)}
                            className={`px-2.5 py-1 rounded-lg text-[11px] font-bold uppercase transition ${
                              item.status === st
                                ? STATUS_META[st].activeBtn
                                : 'text-stone-500 hover:text-stone-800'
                            }`}
                          >
                            {st}
                          </button>
                        ))}
                      </div>

                      <button
                        type="button"
                        onClick={() => prefillRestock(item)}
                        className="px-2.5 py-1.5 rounded-xl bg-[#FAF3EC] hover:bg-[#EFE2D5] border border-[#E8D8C8] text-[#9E532E] text-[11px] font-bold transition"
                      >
                        + Restock
                      </button>

                      <button
                        type="button"
                        onClick={() => handleDeleteStockItem(item.id)}
                        className="p-1.5 rounded-lg text-stone-300 hover:text-rose-600 transition"
                        title="Remove supply"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Right Column: Log Restock Bill + Top Sellers & Recent Bills */}
        <div className="space-y-6">
          {/* Log Restock Bill */}
          <form
            onSubmit={handleLogRestock}
            className="bg-white rounded-3xl p-5 border border-stone-200 shadow-sm space-y-3"
          >
            <div>
              <h3 className="font-display font-bold text-base text-[#2C1A11]">
                Log Restock Bill
              </h3>
              <p className="text-[11px] text-stone-500">
                Record a supplier purchase. Linked items automatically flip to <strong>OK</strong>.
              </p>
            </div>

            <div className="space-y-2.5">
              <select
                value={restockForm.stock_item_id}
                onChange={(e) => {
                  const id = e.target.value;
                  const match = stockItems.find((s) => String(s.id) === id);
                  setRestockForm((prev) => ({
                    ...prev,
                    stock_item_id: id,
                    item_name: match ? match.name : prev.item_name,
                    qty_label: match && !prev.qty_label ? match.par_level || '' : prev.qty_label,
                  }));
                }}
                className="w-full px-3 py-2 rounded-xl border border-stone-200 text-xs bg-white"
              >
                <option value="">-- Pick shelf item (or type custom below) --</option>
                {stockItems.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} ({s.status.toUpperCase()})
                  </option>
                ))}
              </select>

              <input
                type="text"
                placeholder="Item name (e.g. Full-Cream Milk)"
                value={restockForm.item_name}
                onChange={(e) => setRestockForm({ ...restockForm, item_name: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-stone-200 text-xs"
                required
              />

              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  placeholder="Qty (e.g. 12 L)"
                  value={restockForm.qty_label}
                  onChange={(e) => setRestockForm({ ...restockForm, qty_label: e.target.value })}
                  className="px-3 py-2 rounded-xl border border-stone-200 text-xs"
                />
                <input
                  type="number"
                  min="0"
                  step="1"
                  placeholder="Total Cost (₹)"
                  value={restockForm.total_cost}
                  onChange={(e) => setRestockForm({ ...restockForm, total_cost: e.target.value })}
                  className="px-3 py-2 rounded-xl border border-stone-200 text-xs font-mono"
                  required
                />
              </div>

              <input
                type="text"
                placeholder="Supplier / Vendor (optional)"
                value={restockForm.supplier}
                onChange={(e) => setRestockForm({ ...restockForm, supplier: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-stone-200 text-xs"
              />
            </div>

            <button
              type="submit"
              disabled={savingRestock}
              className="w-full py-2.5 rounded-xl bg-[#9E532E] hover:bg-[#864423] text-white text-xs font-bold flex items-center justify-center gap-1.5 transition disabled:opacity-50"
            >
              <CheckCircle2 className="w-4 h-4" />
              {savingRestock ? 'Saving…' : 'Save Bill & Mark OK'}
            </button>
          </form>

          {/* Top Ordered Items & Margin */}
          <div className="bg-white rounded-3xl border border-stone-200 shadow-sm overflow-hidden">
            <div className="px-5 py-3.5 border-b border-stone-100">
              <h3 className="font-display font-bold text-sm text-[#2C1A11]">
                Top Ordered Items ({preset === 'today' ? 'Today' : `${fromDate} – ${toDate}`})
              </h3>
              <p className="text-[11px] text-stone-400">
                Best-selling dishes &amp; revenue contribution
              </p>
            </div>
            <div className="divide-y divide-stone-100">
              {pulse.topItems.length === 0 ? (
                <p className="p-5 text-xs text-stone-400 text-center">
                  No paid orders in this date range yet.
                </p>
              ) : (
                pulse.topItems.map((row, idx) => (
                  <div key={row.item_name} className="px-5 py-2.5 flex items-center justify-between gap-2 text-xs">
                    <div className="min-w-0 flex items-center gap-2">
                      <span className="font-mono text-[10px] font-bold w-5 h-5 rounded-full bg-[#FAF3EC] text-[#9E532E] flex items-center justify-center shrink-0">
                        {idx + 1}
                      </span>
                      <span className="font-semibold text-stone-900 truncate">{row.item_name}</span>
                    </div>
                    <div className="text-right shrink-0 font-mono">
                      <span className="font-bold text-[#2C1A11]">{row.units_sold}×</span>
                      <span className="text-stone-400 mx-1">·</span>
                      <span className="text-[#9E532E] font-semibold">
                        ₹{Math.round(row.revenue).toLocaleString('en-IN')}
                      </span>
                      {row.has_cost && (
                        <p className="text-[10px] text-emerald-700">
                          +₹{Math.round(row.profit)} margin
                        </p>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          {/* Recent Restock Bills */}
          <div className="bg-white rounded-3xl border border-stone-200 shadow-sm overflow-hidden">
            <div className="px-5 py-3.5 border-b border-stone-100">
              <h3 className="font-display font-bold text-sm text-[#2C1A11]">
                Recent Restock Bills ({restocks.length})
              </h3>
            </div>
            <div className="divide-y divide-stone-100 max-h-60 overflow-y-auto">
              {restocks.length === 0 ? (
                <p className="p-5 text-xs text-stone-400 text-center">
                  No restock bills logged for this range.
                </p>
              ) : (
                restocks.map((r) => (
                  <div key={r.id} className="px-5 py-2.5 flex items-center justify-between gap-2 text-xs">
                    <div className="min-w-0">
                      <p className="font-semibold text-stone-900 truncate">
                        {r.item_name}
                        {r.qty_label ? ` (${r.qty_label})` : ''}
                      </p>
                      <p className="text-[10px] text-stone-400 font-mono">
                        {r.restocked_at}
                        {r.supplier ? ` · ${r.supplier}` : ''}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="font-mono font-bold text-amber-800">
                        ₹{Math.round(r.total_cost).toLocaleString('en-IN')}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleDeleteRestock(r.id)}
                        className="text-stone-300 hover:text-rose-600 transition"
                        title="Delete bill"
                      >
                        <XCircle className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
