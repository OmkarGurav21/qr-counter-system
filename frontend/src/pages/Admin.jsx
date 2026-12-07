import { useState, useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import { QRCodeCanvas } from 'qrcode.react';
import {
  Sparkles,
  Upload,
  QrCode,
  BarChart3,
  UtensilsCrossed,
  Plus,
  Trash2,
  Edit3,
  Check,
  X,
  MessageCircle,
  Download,
  Printer,
  Send,
  Loader2,
  ExternalLink,
  RefreshCw,
  FileSpreadsheet,
  Copy,
  Wand2,
  PackageCheck,
} from 'lucide-react';
import {
  getAllMenu,
  addMenuItem,
  bulkAddMenuItems,
  updateMenuItem,
  deleteMenuItem,
  getAiStatus,
  aiImportMenu,
  aiGenerateUpsells,
  aiAutoWriteItem,
  getAiComboSuggestions,
  getAiDailyDigest,
  sendAiDigestWhatsApp,
  exportOrdersBilling,
  getOrdersExportUrl,
  updateOrderNotes,
  getSettings,
  updateSettings,
  getWhatsAppLogs,
  getWhatsAppWebStatus,
  connectWhatsAppWeb,
  disconnectWhatsAppWeb,
} from '../services/api';
import { subscribeRoom } from '../services/realtime';

const SAMPLE_MENU_TEXT = `HOT COFFEE & CHAI
Filter Coffee - 40
Ginger Masala Chai - 30
Double Espresso - 75

COUNTER BITES
Cheese Chilli Toast - 90
Ghee Podi Idli - 65
Bun Maska - 45`;

function Admin() {
  const [activeTab, setActiveTab] = useState('menu');
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [aiStatus, setAiStatus] = useState(null);
  const [settings, setSettings] = useState({
    cafe_name: 'Garix Brew & Bite',
    tagline: 'Scan · Pay · Pick Up at Counter',
    upi_id: 'garixcafe@upi',
    ai_upsells_enabled: true,
    service_mode: 'hybrid',
    table_count: 8,
    orderUrl: `${window.location.origin}/menu`,
  });

  // Menu form & edit state
  const [newItem, setNewItem] = useState({
    name: '',
    category: 'Coffee & Chai',
    price: '',
    prep_minutes: '4',
    description: '',
    is_veg: true,
  });
  const [editId, setEditId] = useState(null);
  const [editData, setEditData] = useState({});
  const [saving, setSaving] = useState(false);
  const [adminError, setAdminError] = useState(null);
  const [upsellBanner, setUpsellBanner] = useState(null);
  const [generatingUpsells, setGeneratingUpsells] = useState(false);
  const [autoWriting, setAutoWriting] = useState(false);
  const [comboData, setComboData] = useState(null);
  const [loadingCombos, setLoadingCombos] = useState(false);

  // Billing & Inventory Export state
  const todayStr = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
  const [exportFrom, setExportFrom] = useState(todayStr);
  const [exportTo, setExportTo] = useState(todayStr);
  const [ledgerOrders, setLedgerOrders] = useState([]);
  const [inventorySummary, setInventorySummary] = useState([]);
  const [loadingLedger, setLoadingLedger] = useState(false);
  const [editingOrderNoteId, setEditingOrderNoteId] = useState(null);
  const [orderNoteDraft, setOrderNoteDraft] = useState('');
  const [copiedFeedUrl, setCopiedFeedUrl] = useState(false);

  // AI Photo-to-Menu Importer state
  const [importImagePreview, setImportImagePreview] = useState(null);
  const [importMimeType, setImportMimeType] = useState('image/jpeg');
  const [importRawText, setImportRawText] = useState('');
  const [scanningMenu, setScanningMenu] = useState(false);
  const [importNote, setImportNote] = useState('');
  const [extractedItems, setExtractedItems] = useState([]);
  const [importingBulk, setImportingBulk] = useState(false);

  // Settings & QR state
  const [savingSettings, setSavingSettings] = useState(false);
  const [settingsSaved, setSettingsSaved] = useState(false);
  const [qrTargetUrl, setQrTargetUrl] = useState(`${window.location.origin}/menu`);
  const qrWrapRef = useRef(null);
  const tableQrRefs = useRef({});

  // AI Digest & WhatsApp Outbox state
  const [digestData, setDigestData] = useState(null);
  const [loadingDigest, setLoadingDigest] = useState(false);
  const [ownerPhone, setOwnerPhone] = useState('');
  const [sendingDigest, setSendingDigest] = useState(false);
  const [digestSentMsg, setDigestSentMsg] = useState('');
  const [whatsappLogs, setWhatsappLogs] = useState([]);
  const [waWebStatus, setWaWebStatus] = useState({
    state: 'disconnected',
    connected: false,
    user: null,
    qrDataUrl: null,
    pairingCode: null,
    lastError: null,
  });
  const [waConnecting, setWaConnecting] = useState(false);
  const [waPairPhone, setWaPairPhone] = useState('918329650472');

  useEffect(() => {
    loadInitialData();

    return subscribeRoom('admin', {
      events: {
        'whatsapp-dispatched': (log) => {
          setWhatsappLogs((prev) => [log, ...prev].slice(0, 50));
        },
      },
    });
  }, []);

  useEffect(() => {
    if (waWebStatus.state !== 'connecting' && waWebStatus.state !== 'qr') return undefined;
    const timer = setInterval(async () => {
      try {
        const status = await getWhatsAppWebStatus();
        setWaWebStatus(status);
      } catch {
        // ignore transient poll errors
      }
    }, 3000);
    return () => clearInterval(timer);
  }, [waWebStatus.state]);

  const loadInitialData = async () => {
    try {
      setLoading(true);
      const [menuRes, aiRes, settingsRes, logsRes, waRes] = await Promise.all([
        getAllMenu(),
        getAiStatus(),
        getSettings(),
        getWhatsAppLogs(),
        getWhatsAppWebStatus().catch(() => null),
      ]);
      setItems(menuRes);
      setAiStatus(aiRes);
      setSettings(settingsRes);
      setQrTargetUrl(`${window.location.origin}/menu`);
      setWhatsappLogs(logsRes);
      if (waRes) setWaWebStatus(waRes);
    } catch (err) {
      console.error('Admin load error:', err);
    } finally {
      setLoading(false);
    }
  };

  const itemNameById = new Map(items.map((i) => [i.id, i.name]));

  // Menu CRUD handlers
  const handleAdd = async (e) => {
    e.preventDefault();
    if (!newItem.name.trim() || !newItem.price) return;
    try {
      setSaving(true);
      setAdminError(null);
      const added = await addMenuItem({
        ...newItem,
        price: parseFloat(newItem.price),
        prep_minutes: parseInt(newItem.prep_minutes, 10) || 4,
      });
      setItems((prev) => [...prev, added]);
      setNewItem({
        name: '',
        category: newItem.category,
        price: '',
        prep_minutes: '4',
        description: '',
        is_veg: true,
      });
    } catch (err) {
      setAdminError(err.response?.data?.error || 'Could not add menu item.');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveEdit = async (id) => {
    try {
      setSaving(true);
      setAdminError(null);
      const updated = await updateMenuItem(id, {
        ...editData,
        price: parseFloat(editData.price),
        prep_minutes: parseInt(editData.prep_minutes, 10) || 4,
      });
      setItems((prev) => prev.map((i) => (i.id === id ? updated : i)));
      setEditId(null);
    } catch (err) {
      setAdminError(err.response?.data?.error || 'Could not update menu item.');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = async (item) => {
    try {
      setAdminError(null);
      const updated = await updateMenuItem(item.id, { active: !item.active });
      setItems((prev) => prev.map((i) => (i.id === item.id ? updated : i)));
    } catch (err) {
      setAdminError(err.response?.data?.error || 'Failed to update item availability.');
    }
  };

  const handleDelete = async (id) => {
    try {
      setAdminError(null);
      await deleteMenuItem(id);
      setItems((prev) => prev.filter((i) => i.id !== id));
    } catch (err) {
      setAdminError(err.response?.data?.error || 'Could not delete menu item.');
    }
  };

  const handleGenerateUpsells = async () => {
    try {
      setGeneratingUpsells(true);
      setUpsellBanner(null);
      const res = await aiGenerateUpsells();
      const refreshed = await getAllMenu();
      setItems(refreshed);
      setUpsellBanner(
        `Updated smart pairings across ${res.updatedCount} items using ${res.engine}.`
      );
    } catch (err) {
      setUpsellBanner(err.response?.data?.error || 'Failed to generate pairings.');
    } finally {
      setGeneratingUpsells(false);
    }
  };

  const handleAutoWriteNewItem = async () => {
    if (!newItem.name.trim()) return;
    try {
      setAutoWriting(true);
      const res = await aiAutoWriteItem({
        name: newItem.name,
        category: newItem.category,
        price: newItem.price,
      });
      setNewItem((prev) => ({
        ...prev,
        description: res.description || prev.description,
        prep_minutes: String(res.prep_minutes || prev.prep_minutes || '4'),
        is_veg: typeof res.is_veg === 'boolean' ? res.is_veg : prev.is_veg,
      }));
    } catch (err) {
      console.error('Auto-write failed:', err);
    } finally {
      setAutoWriting(false);
    }
  };

  const loadComboSuggestions = async () => {
    try {
      setLoadingCombos(true);
      const res = await getAiComboSuggestions();
      setComboData(res);
    } catch (err) {
      console.error('Combo load error:', err);
    } finally {
      setLoadingCombos(false);
    }
  };

  const loadBillingLedger = async (fromDate = exportFrom, toDate = exportTo) => {
    try {
      setLoadingLedger(true);
      const [ordRes, invRes] = await Promise.all([
        exportOrdersBilling({ from: fromDate, to: toDate, type: 'orders', format: 'json' }),
        exportOrdersBilling({ from: fromDate, to: toDate, type: 'inventory', format: 'json' }),
      ]);
      setLedgerOrders(ordRes.orders || []);
      setInventorySummary(invRes.inventory || []);
    } catch (err) {
      console.error('Billing ledger load error:', err);
    } finally {
      setLoadingLedger(false);
    }
  };

  const handleSaveAdminOrderNote = async (orderId) => {
    try {
      const updated = await updateOrderNotes(orderId, orderNoteDraft);
      setLedgerOrders((prev) => prev.map((o) => (o.id === updated.id ? { ...o, notes: updated.notes } : o)));
      setEditingOrderNoteId(null);
      setOrderNoteDraft('');
    } catch (err) {
      console.error('Note update failed:', err);
    }
  };

  const handleDownloadCatalogCsv = () => {
    const esc = (v) => {
      const s = String(v ?? '');
      return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    const header = 'sku_code,menu_item_id,name,category,price,prep_minutes,is_veg,active,description';
    const rows = items.map((m) =>
      [
        `GRX-${String(m.id).padStart(3, '0')}`,
        m.id,
        m.name,
        m.category,
        Number(m.price),
        m.prep_minutes,
        Boolean(m.is_veg),
        Boolean(m.active),
        m.description || '',
      ]
        .map(esc)
        .join(',')
    );
    const blob = new Blob([[header, ...rows].join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `garix-menu-catalog-${todayStr}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  // AI Photo-to-Menu Importer handlers
  const handleImageUpload = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImportMimeType(file.type || 'image/jpeg');
    const reader = new FileReader();
    reader.onload = () => setImportImagePreview(reader.result);
    reader.readAsDataURL(file);
  };

  const handleScanMenu = async () => {
    try {
      setScanningMenu(true);
      setImportNote('');
      const res = await aiImportMenu({
        imageBase64: importImagePreview,
        mimeType: importMimeType,
        rawText: importRawText,
      });
      if (res.requiresApiKey) {
        setImportNote(res.message);
        setExtractedItems([]);
      } else {
        setExtractedItems(res.items || []);
        setImportNote(
          `Extracted ${res.items?.length || 0} items via ${res.engine}${
            res.cafe_style_note ? ` — ${res.cafe_style_note}` : ''
          }`
        );
      }
    } catch (err) {
      setImportNote(err.response?.data?.error || 'Scan failed. Please check image/text.');
    } finally {
      setScanningMenu(false);
    }
  };

  const handleBulkImport = async () => {
    if (extractedItems.length === 0) return;
    try {
      setImportingBulk(true);
      setAdminError(null);
      const res = await bulkAddMenuItems(extractedItems);
      setItems((prev) => [...prev, ...(res.items || [])]);
      setExtractedItems([]);
      setImportImagePreview(null);
      setImportRawText('');
      setImportNote(`Imported ${res.importedCount} items into live menu!`);
      setActiveTab('menu');
    } catch (err) {
      setAdminError(err.response?.data?.error || 'Bulk menu import failed.');
    } finally {
      setImportingBulk(false);
    }
  };

  // Settings & Digest handlers
  const handleSaveSettings = async (e) => {
    e.preventDefault();
    try {
      setSavingSettings(true);
      setAdminError(null);
      const updated = await updateSettings({
        cafe_name: settings.cafe_name,
        tagline: settings.tagline,
        upi_id: settings.upi_id,
        ai_upsells_enabled: settings.ai_upsells_enabled,
        service_mode: settings.service_mode || 'hybrid',
        table_count: Math.min(Math.max(Number(settings.table_count) || 8, 1), 100),
      });
      setSettings((prev) => ({ ...prev, ...updated }));
      setSettingsSaved(true);
      setTimeout(() => setSettingsSaved(false), 2000);
    } catch (err) {
      setAdminError(err.response?.data?.error || 'Failed to save settings.');
    } finally {
      setSavingSettings(false);
    }
  };

  const loadDigest = async () => {
    try {
      setLoadingDigest(true);
      setAdminError(null);
      const data = await getAiDailyDigest();
      setDigestData(data);
    } catch (err) {
      setAdminError(err.response?.data?.error || 'Could not load AI daily digest.');
    } finally {
      setLoadingDigest(false);
    }
  };

  useEffect(() => {
    if (activeTab === 'digest' && !digestData) {
      loadDigest();
    }
    if (activeTab === 'menu' && !comboData && !loadingCombos && items.length > 1) {
      loadComboSuggestions();
    }
    if (activeTab === 'billing') {
      loadBillingLedger();
    }
  }, [activeTab, items.length]);

  const handleSendDigest = async () => {
    try {
      setSendingDigest(true);
      setDigestSentMsg('');
      const res = await sendAiDigestWhatsApp({ recipient: ownerPhone || undefined });
      setWhatsappLogs((prev) => [res.log, ...prev]);
      setDigestSentMsg(`Digest dispatched (${res.log.delivery_status}) to +${res.log.recipient}`);
    } finally {
      setSendingDigest(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#FAF7F2] flex items-center justify-center">
        <Loader2 className="w-8 h-8 text-orange-500 animate-spin" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#FAF3EC] text-[#2C1A11]">
      {/* Executive Studio Header */}
      <header className="bg-[#2C1A11] text-white no-print">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-5 flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-[10px] font-mono uppercase tracking-[0.2em] text-[#EED7C5]">
              <span>{settings.cafe_name}</span>
              <span>·</span>
              <span>Counter OS</span>
            </div>
            <h1 className="font-display font-bold text-2xl tracking-[-0.02em] mt-0.5">
              Owner &amp;{' '}
              <span className="italic font-semibold text-[#EED7C5]">
                Studio Console
              </span>
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {aiStatus && (
              <div className="hidden md:flex items-center gap-2 text-[11px] font-mono text-[#EED7C5] bg-white/10 border border-white/15 rounded-full px-3.5 py-1.5">
                <span className={aiStatus.geminiConfigured ? 'text-emerald-300' : 'text-[#EED7C5]'}>
                  AI: {aiStatus.geminiConfigured ? `${aiStatus.provider || 'live'} (${aiStatus.model})` : 'Smart Heuristic (Set API Key)'}
                </span>
                <span>·</span>
                <span>Pay: {aiStatus.paymentMode}</span>
                <span>·</span>
                <span>WA: {aiStatus.whatsappMode}</span>
              </div>
            )}
            <Link
              to="/menu"
              target="_blank"
              className="px-4 py-2 rounded-full bg-white/10 hover:bg-white/15 text-xs font-semibold flex items-center gap-1.5 transition"
            >
              Customer Menu
              <ExternalLink className="w-3.5 h-3.5" />
            </Link>
            <Link
              to="/kitchen"
              target="_blank"
              className="px-4 py-2 rounded-full bg-[#9E532E] hover:bg-[#864423] text-white text-xs font-bold flex items-center gap-1.5 transition"
            >
              Kitchen Screen
              <ExternalLink className="w-3.5 h-3.5" />
            </Link>
          </div>
        </div>

        {/* Nav Tabs */}
        <div className="max-w-6xl mx-auto px-4 sm:px-6 flex gap-2 overflow-x-auto hide-scrollbar pb-3.5">
          {[
            { id: 'menu', label: 'Menu & AI Upsells', icon: UtensilsCrossed },
            { id: 'billing', label: 'Billing & Inventory', icon: FileSpreadsheet },
            { id: 'importer', label: 'AI Photo-to-Menu', icon: Upload },
            { id: 'qr', label: 'Single Counter QR', icon: QrCode },
            { id: 'digest', label: 'AI Digest & WhatsApp', icon: BarChart3 },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`px-4 py-2 rounded-full text-xs font-semibold flex items-center gap-2 whitespace-nowrap transition ${
                  active
                    ? 'bg-[#FAF3EC] text-[#2C1A11]'
                    : 'text-[#EED7C5] hover:bg-white/10'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {tab.label}
              </button>
            );
          })}
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 sm:px-6 py-6">
        {adminError && (
          <div className="mb-4 rounded-2xl bg-rose-50 border border-rose-200 px-4 py-3 text-xs font-medium text-rose-700 flex items-center justify-between gap-3">
            <span>{adminError}</span>
            <button
              type="button"
              onClick={() => setAdminError(null)}
              className="text-rose-500 hover:text-rose-700 font-bold"
              aria-label="Dismiss error"
            >
              ×
            </button>
          </div>
        )}
        {/* TAB 1: MENU & AI UPSELLS */}
        {activeTab === 'menu' && (
          <div className="space-y-6">
            {/* AI Upsells Action Card */}
            <div className="bg-gradient-to-r from-[#141519] to-[#23252E] text-white rounded-3xl p-5 flex flex-wrap items-center justify-between gap-4 shadow-lg">
              <div>
                <div className="inline-flex items-center gap-1.5 text-xs font-mono text-orange-400">
                  <Sparkles className="w-4 h-4" />
                  SMART CART UPSELL ENGINE
                </div>
                <p className="text-sm text-stone-300 mt-1">
                  Pre-compute complementary drink + snack pairings from your menu &amp; order history so checkout stays instant (&lt;5ms).
                </p>
                {upsellBanner && (
                  <p className="text-xs text-emerald-400 mt-2 font-medium">{upsellBanner}</p>
                )}
              </div>
              <button
                onClick={handleGenerateUpsells}
                disabled={generatingUpsells}
                className="px-5 py-3 rounded-2xl bg-orange-500 hover:bg-orange-600 text-white font-display font-bold text-sm flex items-center gap-2 shrink-0 disabled:opacity-50"
              >
                {generatingUpsells ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Sparkles className="w-4 h-4" />
                )}
                {generatingUpsells ? 'Generating Pairings…' : 'Generate AI Pairings'}
              </button>
            </div>

            {/* Slow-Mover Combo Suggester */}
            <div className="bg-white rounded-3xl p-5 border border-stone-200 shadow-sm space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="inline-flex items-center gap-1.5 text-[11px] font-mono uppercase tracking-wider text-orange-600 font-bold">
                    <Sparkles className="w-3.5 h-3.5" />
                    Slow-Mover Combo Suggester
                  </div>
                  <p className="text-xs text-stone-500 mt-0.5">
                    Pairs high-volume bestsellers with slower-moving items to boost margin &amp; stock turnover.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={loadComboSuggestions}
                  disabled={loadingCombos}
                  className="px-4 py-2 rounded-xl bg-stone-100 hover:bg-stone-200 text-xs font-semibold flex items-center gap-1.5"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${loadingCombos ? 'animate-spin' : ''}`} />
                  {loadingCombos ? 'Analyzing…' : 'Refresh Combos'}
                </button>
              </div>
              {comboData?.combos?.length > 0 && (
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-1">
                  {comboData.combos.map((c, idx) => (
                    <div
                      key={idx}
                      className="rounded-2xl bg-[#FAF3EC] border border-[#E8D8C8] p-3.5 space-y-1.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-display font-bold text-sm text-[#2C1A11]">
                          {c.combo_name}
                        </span>
                        <span className="font-mono font-bold text-xs px-2 py-0.5 rounded-full bg-[#9E532E] text-white">
                          ₹{Number(c.suggested_price).toFixed(0)}
                        </span>
                      </div>
                      <p className="text-[11px] text-[#56321F]">
                        {itemNameById.get(c.anchor_item_id) || `#${c.anchor_item_id}`} +{' '}
                        {itemNameById.get(c.slow_item_id) || `#${c.slow_item_id}`}
                      </p>
                      <p className="text-[11px] text-[#7D6657] leading-snug">{c.pitch}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Add New Item Form */}
            <form
              onSubmit={handleAdd}
              className="bg-white rounded-3xl p-5 border border-stone-200 shadow-sm space-y-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-display font-bold text-base">Add Menu Item</h2>
                <button
                  type="button"
                  onClick={handleAutoWriteNewItem}
                  disabled={autoWriting || !newItem.name.trim()}
                  className="px-3.5 py-1.5 rounded-full bg-[#FAF3EC] hover:bg-[#EFE2D5] border border-[#E8D8C8] text-[#9E532E] text-xs font-semibold flex items-center gap-1.5 disabled:opacity-50 transition"
                >
                  {autoWriting ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Wand2 className="w-3.5 h-3.5" />
                  )}
                  {autoWriting ? 'Writing…' : '1-Click AI Auto-Write'}
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-6 gap-3">
                <input
                  type="text"
                  placeholder="Item name (e.g. Cold Coffee)"
                  value={newItem.name}
                  onChange={(e) => setNewItem({ ...newItem, name: e.target.value })}
                  className="sm:col-span-2 px-3.5 py-2.5 rounded-xl border border-stone-200 text-sm"
                  required
                />
                <input
                  type="text"
                  placeholder="Category"
                  value={newItem.category}
                  onChange={(e) => setNewItem({ ...newItem, category: e.target.value })}
                  className="px-3.5 py-2.5 rounded-xl border border-stone-200 text-sm"
                />
                <input
                  type="number"
                  placeholder="Price (₹)"
                  value={newItem.price}
                  onChange={(e) => setNewItem({ ...newItem, price: e.target.value })}
                  className="px-3.5 py-2.5 rounded-xl border border-stone-200 text-sm font-mono"
                  required
                />
                <input
                  type="number"
                  placeholder="Prep mins"
                  value={newItem.prep_minutes}
                  onChange={(e) => setNewItem({ ...newItem, prep_minutes: e.target.value })}
                  className="px-3.5 py-2.5 rounded-xl border border-stone-200 text-sm font-mono"
                />
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2.5 rounded-xl bg-[#141519] hover:bg-stone-800 text-white font-semibold text-sm flex items-center justify-center gap-1.5"
                >
                  <Plus className="w-4 h-4" />
                  Add Item
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-6 gap-3 items-center">
                <input
                  type="text"
                  placeholder="Short appetizing description (optional)"
                  value={newItem.description}
                  onChange={(e) => setNewItem({ ...newItem, description: e.target.value })}
                  className="sm:col-span-5 px-3.5 py-2 rounded-xl border border-stone-200 text-sm"
                />
                <label className="flex items-center gap-2 text-xs font-medium text-stone-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={newItem.is_veg}
                    onChange={(e) => setNewItem({ ...newItem, is_veg: e.target.checked })}
                    className="rounded text-emerald-600"
                  />
                  Vegetarian
                </label>
              </div>
            </form>

            {/* Menu Table */}
            <div className="bg-white rounded-3xl border border-stone-200 shadow-sm overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead className="bg-stone-50 border-b border-stone-200 text-[11px] font-mono uppercase tracking-wider text-stone-500">
                  <tr>
                    <th className="px-4 py-3">SKU</th>
                    <th className="px-4 py-3">Item</th>
                    <th className="px-4 py-3">Category</th>
                    <th className="px-4 py-3">Price</th>
                    <th className="px-4 py-3">Prep</th>
                    <th className="px-4 py-3">AI Upsells</th>
                    <th className="px-4 py-3 text-center">Active</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100 text-sm">
                  {items.map((item) => (
                    <tr key={item.id} className={!item.active ? 'opacity-55' : ''}>
                      {editId === item.id ? (
                        <>
                          <td className="px-4 py-3 font-mono text-xs text-stone-400">
                            GRX-{String(item.id).padStart(3, '0')}
                          </td>
                          <td className="px-4 py-3">
                            <input
                              type="text"
                              value={editData.name}
                              onChange={(e) => setEditData({ ...editData, name: e.target.value })}
                              className="w-full px-2.5 py-1.5 border rounded-lg text-sm"
                            />
                          </td>
                          <td className="px-4 py-3">
                            <input
                              type="text"
                              value={editData.category}
                              onChange={(e) =>
                                setEditData({ ...editData, category: e.target.value })
                              }
                              className="w-28 px-2.5 py-1.5 border rounded-lg text-xs"
                            />
                          </td>
                          <td className="px-4 py-3">
                            <input
                              type="number"
                              value={editData.price}
                              onChange={(e) => setEditData({ ...editData, price: e.target.value })}
                              className="w-20 px-2.5 py-1.5 border rounded-lg text-sm font-mono"
                            />
                          </td>
                          <td className="px-4 py-3">
                            <input
                              type="number"
                              value={editData.prep_minutes}
                              onChange={(e) =>
                                setEditData({ ...editData, prep_minutes: e.target.value })
                              }
                              className="w-16 px-2.5 py-1.5 border rounded-lg text-xs font-mono"
                            />
                          </td>
                          <td className="px-4 py-3 text-xs text-stone-400">Editing…</td>
                          <td className="px-4 py-3 text-center">{item.active ? 'Yes' : 'No'}</td>
                          <td className="px-4 py-3 text-right space-x-1.5">
                            <button
                              onClick={() => handleSaveEdit(item.id)}
                              className="p-1.5 rounded-lg bg-emerald-500 text-white"
                            >
                              <Check className="w-4 h-4" />
                            </button>
                            <button
                              onClick={() => setEditId(null)}
                              className="p-1.5 rounded-lg bg-stone-200 text-stone-700"
                            >
                              <X className="w-4 h-4" />
                            </button>
                          </td>
                        </>
                      ) : (
                        <>
                          <td className="px-4 py-3 font-mono text-xs text-stone-500 whitespace-nowrap">
                            GRX-{String(item.id).padStart(3, '0')}
                          </td>
                          <td className="px-4 py-3">
                            <p className="font-semibold text-stone-900">{item.name}</p>
                            {item.description && (
                              <p className="text-xs text-stone-400 truncate max-w-xs">
                                {item.description}
                              </p>
                            )}
                          </td>
                          <td className="px-4 py-3 text-xs text-stone-600">{item.category}</td>
                          <td className="px-4 py-3 font-mono font-bold">
                            ₹{Number(item.price).toFixed(0)}
                          </td>
                          <td className="px-4 py-3 font-mono text-xs text-stone-500">
                            {item.prep_minutes}m
                          </td>
                          <td className="px-4 py-3">
                            <div className="flex flex-wrap gap-1">
                              {(item.upsell_targets || []).map((t, idx) => (
                                <span
                                  key={idx}
                                  className="text-[11px] bg-orange-50 text-orange-700 border border-orange-200/70 px-2 py-0.5 rounded-full"
                                >
                                  + {itemNameById.get(t.item_id) || `#${t.item_id}`}
                                </span>
                              ))}
                            </div>
                          </td>
                          <td className="px-4 py-3 text-center">
                            <button
                              onClick={() => handleToggleActive(item)}
                              className={`w-11 h-6 rounded-full relative transition-colors ${
                                item.active ? 'bg-emerald-500' : 'bg-stone-300'
                              }`}
                            >
                              <span
                                className={`absolute top-1 w-4 h-4 bg-white rounded-full transition-all ${
                                  item.active ? 'left-6' : 'left-1'
                                }`}
                              />
                            </button>
                          </td>
                          <td className="px-4 py-3 text-right space-x-1">
                            <button
                              onClick={() => {
                                setEditId(item.id);
                                setEditData(item);
                              }}
                              className="p-1.5 rounded-lg hover:bg-stone-100 text-stone-600"
                              title="Edit"
                            >
                              <Edit3 className="w-4 h-4" />
                            </button>
                            <button
                              onClick={() => handleDelete(item.id)}
                              className="p-1.5 rounded-lg hover:bg-red-50 text-red-500"
                              title="Delete"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </td>
                        </>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {settings.service_mode !== 'counter' && (
              <div className="lg:col-span-2 bg-white rounded-3xl p-6 border border-stone-200 shadow-sm space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <span className="font-mono text-[10px] uppercase tracking-[0.18em] text-[#9E532E] font-bold">
                      Table-Wise QR Standees
                    </span>
                    <h3 className="font-display font-bold text-xl text-[#2C1A11]">
                      Generate &amp; Download Table QR Codes (1 –{' '}
                      {Math.min(Math.max(Number(settings.table_count) || 8, 1), 50)})
                    </h3>
                    <p className="text-xs text-stone-500 mt-0.5">
                      Each QR pre-binds the customer session to that table number (e.g.{' '}
                      <code>?table=4</code>) and routes orders to Kitchen Table Bills.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="no-print inline-flex items-center gap-2 px-4 py-2.5 rounded-full bg-[#9E532E] hover:bg-[#864423] text-white text-xs font-semibold transition"
                  >
                    <Printer className="w-4 h-4" />
                    Print All Standees
                  </button>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4">
                  {Array.from(
                    { length: Math.min(Math.max(Number(settings.table_count) || 8, 1), 50) },
                    (_, i) => i + 1
                  ).map((tableNo) => {
                    const baseMenuUrl = String(qrTargetUrl || `${window.location.origin}/menu`).split('?')[0];
                    const tableUrl = `${baseMenuUrl}?table=${tableNo}`;
                    return (
                      <div
                        key={tableNo}
                        className="rounded-2xl border border-[#E8D8C8] bg-[#FAF3EC]/50 p-4 flex flex-col items-center text-center"
                      >
                        <span className="font-mono text-[11px] font-bold uppercase tracking-[0.14em] px-2.5 py-0.5 rounded-full bg-[#56321F] text-[#FAF3EC] mb-3">
                          Table #{tableNo}
                        </span>
                        <div
                          ref={(el) => {
                            if (el) tableQrRefs.current[tableNo] = el;
                          }}
                          className="p-2.5 bg-white rounded-2xl border border-[#E8D8C8] shadow-sm mb-3"
                        >
                          <QRCodeCanvas value={tableUrl} size={132} level="M" />
                        </div>
                        <p className="font-mono text-[10px] text-stone-500 truncate max-w-full mb-3">
                          ?table={tableNo}
                        </p>
                        <div className="flex items-center gap-2 w-full no-print">
                          <button
                            type="button"
                            onClick={() => {
                              const canvas = tableQrRefs.current[tableNo]?.querySelector('canvas');
                              if (!canvas) return;
                              const link = document.createElement('a');
                              link.download = `table-${tableNo}-qr.png`;
                              link.href = canvas.toDataURL('image/png');
                              link.click();
                            }}
                            className="flex-1 py-1.5 rounded-full bg-white hover:bg-stone-100 border border-stone-200 text-[11px] font-semibold text-stone-800 flex items-center justify-center gap-1 transition"
                          >
                            <Download className="w-3 h-3" />
                            PNG
                          </button>
                          <a
                            href={tableUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="px-2.5 py-1.5 rounded-full bg-white hover:bg-stone-100 border border-stone-200 text-[11px] font-semibold text-stone-700 flex items-center justify-center transition"
                            title={`Open Table #${tableNo} menu`}
                          >
                            <ExternalLink className="w-3 h-3" />
                          </a>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}

        {/* TAB 2: BILLING & INVENTORY SOFTWARE INTEROP */}
        {activeTab === 'billing' && (
          <div className="space-y-6">
            <div className="bg-white rounded-3xl p-5 border border-stone-200 shadow-sm space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="inline-flex items-center gap-1.5 text-[11px] font-mono uppercase tracking-wider text-[#9E532E] font-bold">
                    <FileSpreadsheet className="w-3.5 h-3.5" />
                    Billing, Tally, Vyapar &amp; Inventory Export
                  </div>
                  <h2 className="font-display font-bold text-xl mt-0.5">
                    POS &amp; Stock Sync Center
                  </h2>
                  <p className="text-xs text-stone-500">
                    Export standardized line-item sales CSVs, SKU inventory deductions, or connect external billing tools via JSON feed.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="date"
                    value={exportFrom}
                    onChange={(e) => setExportFrom(e.target.value)}
                    className="px-3 py-2 rounded-xl border border-stone-200 text-xs font-mono"
                    aria-label="Export from date"
                  />
                  <span className="text-xs text-stone-400">to</span>
                  <input
                    type="date"
                    value={exportTo}
                    onChange={(e) => setExportTo(e.target.value)}
                    className="px-3 py-2 rounded-xl border border-stone-200 text-xs font-mono"
                    aria-label="Export to date"
                  />
                  <button
                    type="button"
                    onClick={() => loadBillingLedger(exportFrom, exportTo)}
                    disabled={loadingLedger}
                    className="px-4 py-2 rounded-xl bg-[#2C1A11] text-white text-xs font-semibold flex items-center gap-1.5"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${loadingLedger ? 'animate-spin' : ''}`} />
                    Load Range
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-1">
                <a
                  href={getOrdersExportUrl({ from: exportFrom, to: exportTo, type: 'orders', format: 'csv' })}
                  className="rounded-2xl bg-[#FAF3EC] hover:bg-[#EFE2D5] border border-[#E8D8C8] p-3.5 flex items-center justify-between gap-2 transition"
                >
                  <div>
                    <p className="font-display font-bold text-sm text-[#2C1A11]">Orders &amp; Bills CSV</p>
                    <p className="text-[11px] text-[#7D6657]">Tally / Zoho / Vyapar ready</p>
                  </div>
                  <Download className="w-4 h-4 text-[#9E532E] shrink-0" />
                </a>

                <a
                  href={getOrdersExportUrl({ from: exportFrom, to: exportTo, type: 'inventory', format: 'csv' })}
                  className="rounded-2xl bg-[#FAF3EC] hover:bg-[#EFE2D5] border border-[#E8D8C8] p-3.5 flex items-center justify-between gap-2 transition"
                >
                  <div>
                    <p className="font-display font-bold text-sm text-[#2C1A11]">Inventory / SKU CSV</p>
                    <p className="text-[11px] text-[#7D6657]">Units sold per GRX SKU</p>
                  </div>
                  <PackageCheck className="w-4 h-4 text-[#9E532E] shrink-0" />
                </a>

                <button
                  type="button"
                  onClick={handleDownloadCatalogCsv}
                  className="rounded-2xl bg-[#FAF3EC] hover:bg-[#EFE2D5] border border-[#E8D8C8] p-3.5 flex items-center justify-between gap-2 text-left transition"
                >
                  <div>
                    <p className="font-display font-bold text-sm text-[#2C1A11]">Menu Catalog CSV</p>
                    <p className="text-[11px] text-[#7D6657]">Sync SKUs &amp; prices to POS</p>
                  </div>
                  <Download className="w-4 h-4 text-[#9E532E] shrink-0" />
                </button>

                <button
                  type="button"
                  onClick={async () => {
                    const url = `${window.location.origin}${getOrdersExportUrl({ from: exportFrom, to: exportTo, type: 'orders', format: 'json' }).replace(/^https?:\/\/[^/]+/, '')}`;
                    await navigator.clipboard.writeText(url).catch(() => {});
                    setCopiedFeedUrl(true);
                    setTimeout(() => setCopiedFeedUrl(false), 1800);
                  }}
                  className="rounded-2xl bg-[#2C1A11] hover:bg-[#3A2217] text-white p-3.5 flex items-center justify-between gap-2 text-left transition"
                >
                  <div>
                    <p className="font-display font-bold text-sm">
                      {copiedFeedUrl ? '✓ JSON URL Copied' : 'Copy POS JSON API'}
                    </p>
                    <p className="text-[11px] text-[#EED7C5]">Live ERP / n8n / webhook pull</p>
                  </div>
                  <Copy className="w-4 h-4 text-[#EED7C5] shrink-0" />
                </button>
              </div>
            </div>

            {/* SKU Stock Consumption Summary + Order Ledger */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              <div className="bg-white rounded-3xl border border-stone-200 overflow-hidden">
                <div className="px-5 py-3.5 border-b border-stone-100">
                  <h3 className="font-display font-bold text-base">SKU Sales / Stock Out</h3>
                  <p className="text-[11px] text-stone-400">Deduct directly in your inventory software</p>
                </div>
                <div className="max-h-96 overflow-y-auto divide-y divide-stone-100">
                  {inventorySummary.map((row) => (
                    <div key={row.sku_code} className="px-5 py-2.5 flex items-center justify-between gap-2 text-xs">
                      <div className="min-w-0">
                        <p className="font-semibold text-stone-900 truncate">{row.item_name}</p>
                        <p className="font-mono text-[10px] text-stone-400">
                          {row.sku_code} · ₹{row.unit_price}
                        </p>
                      </div>
                      <div className="text-right shrink-0">
                        <span className="font-mono font-bold text-sm text-[#9E532E]">
                          {row.units_sold} sold
                        </span>
                        <p className="font-mono text-[10px] text-stone-500">
                          ₹{Number(row.gross_sales).toFixed(0)}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="lg:col-span-2 bg-white rounded-3xl border border-stone-200 overflow-hidden">
                <div className="px-5 py-3.5 border-b border-stone-100 flex items-center justify-between">
                  <div>
                    <h3 className="font-display font-bold text-base">
                      Paid Order &amp; Staff Notes Ledger ({ledgerOrders.length})
                    </h3>
                    <p className="text-[11px] text-stone-400">
                      Edit billing or prep remarks per bill before exporting
                    </p>
                  </div>
                </div>
                <div className="max-h-96 overflow-y-auto divide-y divide-stone-100">
                  {ledgerOrders.length === 0 ? (
                    <p className="text-center text-sm text-stone-400 py-10">
                      No paid orders in this date range yet.
                    </p>
                  ) : (
                    ledgerOrders.map((ord) => (
                      <div key={ord.id} className="p-4 space-y-2">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2 text-xs">
                            <span className="font-mono font-bold text-sm text-[#2C1A11]">
                              #{ord.token_no || ord.id}
                            </span>
                            <span
                              className={`font-mono text-[10px] px-2 py-0.5 rounded-full uppercase font-semibold ${
                                ord.table_no
                                  ? 'bg-amber-50 text-[#9E532E] border border-amber-200'
                                  : 'bg-stone-100 text-stone-600'
                              }`}
                            >
                              {ord.table_no ? `Table #${ord.table_no}` : 'Counter'}
                            </span>
                            <span className="font-semibold text-stone-800">{ord.customer_name}</span>
                            <span className="font-mono text-[10px] px-2 py-0.5 rounded-full bg-stone-100 text-stone-600 uppercase">
                              {ord.status}
                            </span>
                          </div>
                          <span className="font-mono font-bold text-sm text-[#9E532E]">
                            ₹{Number(ord.total_amount).toFixed(0)}
                          </span>
                        </div>

                        <p className="text-xs text-stone-600">
                          {(ord.items || []).map((i) => `${i.qty}× ${i.item_name}`).join(', ')}
                        </p>

                        {editingOrderNoteId === ord.id ? (
                          <div className="flex gap-2">
                            <input
                              type="text"
                              value={orderNoteDraft}
                              onChange={(e) => setOrderNoteDraft(e.target.value)}
                              placeholder="Add billing / GST / kitchen remark…"
                              className="flex-1 px-3 py-1.5 rounded-xl border border-stone-200 text-xs"
                            />
                            <button
                              type="button"
                              onClick={() => handleSaveAdminOrderNote(ord.id)}
                              className="px-3 py-1.5 rounded-xl bg-[#2C1A11] text-white text-xs font-semibold"
                            >
                              Save
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingOrderNoteId(null)}
                              className="px-2.5 py-1.5 rounded-xl bg-stone-100 text-xs"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <div className="flex items-center justify-between gap-2 text-[11px] text-stone-500">
                            <span className="truncate">
                              <strong>Note:</strong> {ord.notes || '—'}
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                setEditingOrderNoteId(ord.id);
                                setOrderNoteDraft(ord.notes || '');
                              }}
                              className="text-[#9E532E] hover:underline font-medium shrink-0"
                            >
                              Edit Note
                            </button>
                          </div>
                        )}
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>

            {settings.service_mode !== 'counter' && (
              <div className="lg:col-span-2 bg-white rounded-3xl p-6 border border-stone-200 shadow-sm space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <span className="font-mono text-[10px] uppercase tracking-[0.18em] text-[#9E532E] font-bold">
                      Table-Wise QR Standees
                    </span>
                    <h3 className="font-display font-bold text-xl text-[#2C1A11]">
                      Generate &amp; Download Table QR Codes (1 –{' '}
                      {Math.min(Math.max(Number(settings.table_count) || 8, 1), 50)})
                    </h3>
                    <p className="text-xs text-stone-500 mt-0.5">
                      Each QR pre-binds the customer session to that table number (e.g.{' '}
                      <code>?table=4</code>) and routes orders to Kitchen Table Bills.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="no-print inline-flex items-center gap-2 px-4 py-2.5 rounded-full bg-[#9E532E] hover:bg-[#864423] text-white text-xs font-semibold transition"
                  >
                    <Printer className="w-4 h-4" />
                    Print All Standees
                  </button>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4">
                  {Array.from(
                    { length: Math.min(Math.max(Number(settings.table_count) || 8, 1), 50) },
                    (_, i) => i + 1
                  ).map((tableNo) => {
                    const baseMenuUrl = String(qrTargetUrl || `${window.location.origin}/menu`).split('?')[0];
                    const tableUrl = `${baseMenuUrl}?table=${tableNo}`;
                    return (
                      <div
                        key={tableNo}
                        className="rounded-2xl border border-[#E8D8C8] bg-[#FAF3EC]/50 p-4 flex flex-col items-center text-center"
                      >
                        <span className="font-mono text-[11px] font-bold uppercase tracking-[0.14em] px-2.5 py-0.5 rounded-full bg-[#56321F] text-[#FAF3EC] mb-3">
                          Table #{tableNo}
                        </span>
                        <div
                          ref={(el) => {
                            if (el) tableQrRefs.current[tableNo] = el;
                          }}
                          className="p-2.5 bg-white rounded-2xl border border-[#E8D8C8] shadow-sm mb-3"
                        >
                          <QRCodeCanvas value={tableUrl} size={132} level="M" />
                        </div>
                        <p className="font-mono text-[10px] text-stone-500 truncate max-w-full mb-3">
                          ?table={tableNo}
                        </p>
                        <div className="flex items-center gap-2 w-full no-print">
                          <button
                            type="button"
                            onClick={() => {
                              const canvas = tableQrRefs.current[tableNo]?.querySelector('canvas');
                              if (!canvas) return;
                              const link = document.createElement('a');
                              link.download = `table-${tableNo}-qr.png`;
                              link.href = canvas.toDataURL('image/png');
                              link.click();
                            }}
                            className="flex-1 py-1.5 rounded-full bg-white hover:bg-stone-100 border border-stone-200 text-[11px] font-semibold text-stone-800 flex items-center justify-center gap-1 transition"
                          >
                            <Download className="w-3 h-3" />
                            PNG
                          </button>
                          <a
                            href={tableUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="px-2.5 py-1.5 rounded-full bg-white hover:bg-stone-100 border border-stone-200 text-[11px] font-semibold text-stone-700 flex items-center justify-center transition"
                            title={`Open Table #${tableNo} menu`}
                          >
                            <ExternalLink className="w-3 h-3" />
                          </a>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}

        {/* TAB 3: AI PHOTO-TO-MENU IMPORTER */}
        {activeTab === 'importer' && (
          <div className="space-y-6">
            <div className="bg-white rounded-3xl p-6 border border-stone-200 shadow-sm space-y-5">
              <div>
                <h2 className="font-display font-bold text-xl">
                  AI Photo-to-Menu Importer
                </h2>
                <p className="text-sm text-stone-500 mt-1">
                  Snap or upload a photo of a printed café menu card (or paste raw text) — Gemini AI extracts dishes, categories, prices, and prep estimates in seconds.
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                {/* Image Upload */}
                <label className="border-2 border-dashed border-stone-300 hover:border-orange-400 rounded-2xl p-6 flex flex-col items-center justify-center text-center cursor-pointer bg-stone-50/70 transition min-h-[210px]">
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleImageUpload}
                    className="hidden"
                  />
                  {importImagePreview ? (
                    <img
                      src={importImagePreview}
                      alt="Uploaded menu preview"
                      className="max-h-48 rounded-xl object-contain"
                    />
                  ) : (
                    <>
                      <Upload className="w-8 h-8 text-orange-500 mb-2" />
                      <p className="font-semibold text-sm text-stone-800">
                        Upload Menu Board / Card Photo
                      </p>
                      <p className="text-xs text-stone-400 mt-1">JPG, PNG, or WebP</p>
                    </>
                  )}
                </label>

                {/* Or Paste Text */}
                <div className="flex flex-col">
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="text-xs font-semibold text-stone-600">
                      Or Paste Raw Menu Text
                    </label>
                    <button
                      type="button"
                      onClick={() => setImportRawText(SAMPLE_MENU_TEXT)}
                      className="text-xs font-semibold text-orange-600 hover:underline"
                    >
                      Load Sample Text
                    </button>
                  </div>
                  <textarea
                    value={importRawText}
                    onChange={(e) => setImportRawText(e.target.value)}
                    placeholder="Filter Coffee - 40&#10;Crispy Masala Dosa - 85&#10;Bun Maska - 45"
                    className="flex-1 min-h-[180px] rounded-2xl border border-stone-200 p-3.5 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-orange-500"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3">
                {importNote && (
                  <p className="text-xs font-medium text-orange-700 bg-orange-50 border border-orange-200 px-3.5 py-2 rounded-xl">
                    {importNote}
                  </p>
                )}
                <button
                  onClick={handleScanMenu}
                  disabled={scanningMenu}
                  className="ml-auto px-6 py-3 rounded-2xl bg-orange-500 hover:bg-orange-600 text-white font-display font-bold text-sm flex items-center gap-2 disabled:opacity-50"
                >
                  {scanningMenu ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Sparkles className="w-4 h-4" />
                  )}
                  {scanningMenu ? 'Scanning Menu…' : 'Extract Menu Items'}
                </button>
              </div>
            </div>

            {extractedItems.length > 0 && (
              <div className="bg-white rounded-3xl p-6 border border-stone-200 shadow-sm space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="font-display font-bold text-lg">
                    Review Extracted Items ({extractedItems.length})
                  </h3>
                  <button
                    onClick={handleBulkImport}
                    disabled={importingBulk}
                    className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-sm flex items-center gap-2"
                  >
                    <Check className="w-4 h-4" />
                    {importingBulk ? 'Importing…' : `Import All ${extractedItems.length} Items`}
                  </button>
                </div>

                <div className="space-y-2.5">
                  {extractedItems.map((item, idx) => (
                    <div
                      key={idx}
                      className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-center bg-stone-50 p-3 rounded-2xl border border-stone-200/70"
                    >
                      <input
                        value={item.name}
                        onChange={(e) =>
                          setExtractedItems((prev) =>
                            prev.map((x, i) => (i === idx ? { ...x, name: e.target.value } : x))
                          )
                        }
                        className="sm:col-span-3 px-3 py-1.5 rounded-lg border bg-white text-sm font-medium"
                      />
                      <input
                        value={item.category}
                        onChange={(e) =>
                          setExtractedItems((prev) =>
                            prev.map((x, i) =>
                              i === idx ? { ...x, category: e.target.value } : x
                            )
                          )
                        }
                        className="sm:col-span-2 px-3 py-1.5 rounded-lg border bg-white text-xs"
                      />
                      <input
                        value={item.description || ''}
                        placeholder="Description"
                        onChange={(e) =>
                          setExtractedItems((prev) =>
                            prev.map((x, i) =>
                              i === idx ? { ...x, description: e.target.value } : x
                            )
                          )
                        }
                        className="sm:col-span-4 px-3 py-1.5 rounded-lg border bg-white text-xs"
                      />
                      <input
                        type="number"
                        value={item.price}
                        onChange={(e) =>
                          setExtractedItems((prev) =>
                            prev.map((x, i) =>
                              i === idx ? { ...x, price: Number(e.target.value) } : x
                            )
                          )
                        }
                        className="sm:col-span-2 px-3 py-1.5 rounded-lg border bg-white text-sm font-mono"
                      />
                      <button
                        onClick={() =>
                          setExtractedItems((prev) => prev.filter((_, i) => i !== idx))
                        }
                        className="sm:col-span-1 p-2 text-red-500 hover:bg-red-50 rounded-lg justify-self-end"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* TAB 3: SINGLE COUNTER QR STANDEE & SETTINGS */}
        {activeTab === 'qr' && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
            <form
              onSubmit={handleSaveSettings}
              className="bg-white rounded-3xl p-6 border border-stone-200 shadow-sm space-y-4 no-print"
            >
              <h2 className="font-display font-bold text-xl">Counter Brand &amp; QR Settings</h2>
              <div>
                <label className="block text-xs font-semibold text-stone-600 mb-1">
                  Café Name
                </label>
                <input
                  value={settings.cafe_name}
                  onChange={(e) => setSettings({ ...settings, cafe_name: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-stone-200 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-stone-600 mb-1">
                  Tagline
                </label>
                <input
                  value={settings.tagline}
                  onChange={(e) => setSettings({ ...settings, tagline: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-stone-200 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-stone-600 mb-1">
                  Counter UPI ID (shown in UPI sandbox / receipt)
                </label>
                <input
                  value={settings.upi_id}
                  onChange={(e) => setSettings({ ...settings, upi_id: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-stone-200 text-sm font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-stone-600 mb-1">
                  Master QR Target URL (live public URL for your café)
                </label>
                <input
                  value={qrTargetUrl}
                  onChange={(e) => setQrTargetUrl(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-stone-200 text-xs font-mono"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-stone-600 mb-1">
                    QR Service Mode
                  </label>
                  <select
                    value={settings.service_mode || 'hybrid'}
                    onChange={(e) => setSettings({ ...settings, service_mode: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-stone-200 text-sm bg-white"
                  >
                    <option value="hybrid">Hybrid (Counter + Table QR)</option>
                    <option value="counter">Counter Pickup Only</option>
                    <option value="table">Table Dine-In Only</option>
                  </select>
                </div>
                {settings.service_mode !== 'counter' && (
                  <div>
                    <label className="block text-xs font-semibold text-stone-600 mb-1">
                      Number of Tables
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={100}
                      value={settings.table_count ?? 8}
                      onChange={(e) =>
                        setSettings({ ...settings, table_count: Number(e.target.value) || 1 })
                      }
                      className="w-full px-3.5 py-2.5 rounded-xl border border-stone-200 text-sm font-mono"
                    />
                  </div>
                )}
              </div>
              <label className="flex items-center gap-2.5 text-sm font-medium pt-1">
                <input
                  type="checkbox"
                  checked={Boolean(settings.ai_upsells_enabled)}
                  onChange={(e) =>
                    setSettings({ ...settings, ai_upsells_enabled: e.target.checked })
                  }
                />
                Enable AI Smart Cart Upsells at Checkout
              </label>

              <button
                type="submit"
                disabled={savingSettings}
                className="w-full py-3 rounded-2xl bg-[#141519] hover:bg-stone-800 text-white font-semibold text-sm"
              >
                {settingsSaved
                  ? '✓ Settings Saved'
                  : savingSettings
                  ? 'Saving…'
                  : 'Save Branding Settings'}
              </button>
            </form>

            {/* Printable Warm Espresso & Cream Single Counter QR Standee */}
            <div className="bg-white rounded-[32px] overflow-hidden border border-[#E8D8C8] shadow-crevio text-center print-only-standee">
              <div className="bg-gradient-to-b from-[#FAF3EC] via-[#F2DFCE] to-[#EED7C5] px-6 pt-7 pb-10">
                <span className="inline-flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.2em] text-[#56321F] bg-white px-3 py-1 rounded-full font-bold shadow-sm">
                  <QrCode className="w-3 h-3 text-[#9E532E]" />
                  No Tables Needed · Single Counter QR
                </span>
                <h3 className="font-display font-bold text-3xl text-[#2C1A11] mt-3 tracking-tight">
                  {settings.cafe_name}
                </h3>
                <p className="text-xs font-medium text-[#7D6657] mt-1">{settings.tagline}</p>
              </div>

              <div className="-mt-6 rounded-t-[28px] bg-white px-8 pt-6 pb-8">
                <div
                  ref={qrWrapRef}
                  className="mb-6 inline-block p-5 bg-white rounded-3xl border-2 border-[#56321F] shadow-sm"
                >
                  <QRCodeCanvas value={qrTargetUrl} size={220} level="H" />
                </div>

                <div className="bg-[#56321F] text-white rounded-2xl p-4 text-xs space-y-1.5 max-w-xs mx-auto text-left">
                  <p className="font-mono font-bold text-[#EED7C5] uppercase tracking-wider text-center pb-1">
                    Order in 20 Seconds
                  </p>
                  <p>1. Scan QR and tap your favorites</p>
                  <p>2. Enter Name &amp; WhatsApp to pay online</p>
                  <p>3. Collect at counter on Token &amp; WhatsApp alert</p>
                </div>

                <div className="flex gap-3 mt-6 no-print">
                  <button
                    type="button"
                    onClick={() => {
                      const canvas = qrWrapRef.current?.querySelector('canvas');
                      if (!canvas) return;
                      const link = document.createElement('a');
                      link.download = 'counter-qr.png';
                      link.href = canvas.toDataURL('image/png');
                      link.click();
                    }}
                    className="flex-1 py-3 rounded-full bg-[#FAF3EC] hover:bg-[#EFE2D5] border border-[#E8D8C8] text-[#2C1A11] font-semibold text-xs flex items-center justify-center gap-2 transition"
                  >
                    <Download className="w-4 h-4" />
                    Download PNG
                  </button>
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="flex-1 py-3 rounded-full bg-[#9E532E] hover:bg-[#864423] text-white font-semibold text-xs flex items-center justify-center gap-2 transition"
                  >
                    <Printer className="w-4 h-4 text-[#EED7C5]" />
                    Print Standee
                  </button>
                </div>
              </div>
            </div>

            {settings.service_mode !== 'counter' && (
              <div className="lg:col-span-2 bg-white rounded-3xl p-6 border border-stone-200 shadow-sm space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <span className="font-mono text-[10px] uppercase tracking-[0.18em] text-[#9E532E] font-bold">
                      Table-Wise QR Standees
                    </span>
                    <h3 className="font-display font-bold text-xl text-[#2C1A11]">
                      Generate &amp; Download Table QR Codes (1 –{' '}
                      {Math.min(Math.max(Number(settings.table_count) || 8, 1), 50)})
                    </h3>
                    <p className="text-xs text-stone-500 mt-0.5">
                      Each QR pre-binds the customer session to that table number (e.g.{' '}
                      <code>?table=4</code>) and routes orders to Kitchen Table Bills.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="no-print inline-flex items-center gap-2 px-4 py-2.5 rounded-full bg-[#9E532E] hover:bg-[#864423] text-white text-xs font-semibold transition"
                  >
                    <Printer className="w-4 h-4" />
                    Print All Standees
                  </button>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4">
                  {Array.from(
                    { length: Math.min(Math.max(Number(settings.table_count) || 8, 1), 50) },
                    (_, i) => i + 1
                  ).map((tableNo) => {
                    const baseMenuUrl = String(qrTargetUrl || `${window.location.origin}/menu`).split('?')[0];
                    const tableUrl = `${baseMenuUrl}?table=${tableNo}`;
                    return (
                      <div
                        key={tableNo}
                        className="rounded-2xl border border-[#E8D8C8] bg-[#FAF3EC]/50 p-4 flex flex-col items-center text-center"
                      >
                        <span className="font-mono text-[11px] font-bold uppercase tracking-[0.14em] px-2.5 py-0.5 rounded-full bg-[#56321F] text-[#FAF3EC] mb-3">
                          Table #{tableNo}
                        </span>
                        <div
                          ref={(el) => {
                            if (el) tableQrRefs.current[tableNo] = el;
                          }}
                          className="p-2.5 bg-white rounded-2xl border border-[#E8D8C8] shadow-sm mb-3"
                        >
                          <QRCodeCanvas value={tableUrl} size={132} level="M" />
                        </div>
                        <p className="font-mono text-[10px] text-stone-500 truncate max-w-full mb-3">
                          ?table={tableNo}
                        </p>
                        <div className="flex items-center gap-2 w-full no-print">
                          <button
                            type="button"
                            onClick={() => {
                              const canvas = tableQrRefs.current[tableNo]?.querySelector('canvas');
                              if (!canvas) return;
                              const link = document.createElement('a');
                              link.download = `table-${tableNo}-qr.png`;
                              link.href = canvas.toDataURL('image/png');
                              link.click();
                            }}
                            className="flex-1 py-1.5 rounded-full bg-white hover:bg-stone-100 border border-stone-200 text-[11px] font-semibold text-stone-800 flex items-center justify-center gap-1 transition"
                          >
                            <Download className="w-3 h-3" />
                            PNG
                          </button>
                          <a
                            href={tableUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="px-2.5 py-1.5 rounded-full bg-white hover:bg-stone-100 border border-stone-200 text-[11px] font-semibold text-stone-700 flex items-center justify-center transition"
                            title={`Open Table #${tableNo} menu`}
                          >
                            <ExternalLink className="w-3 h-3" />
                          </a>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}

        {/* TAB 4: AI DAILY DIGEST & WHATSAPP OUTBOX */}
        {activeTab === 'digest' && (
          <div className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-display font-bold text-xl">
                  AI Daily Owner Digest &amp; WhatsApp Outbox
                </h2>
                <p className="text-xs text-stone-500">
                  Real paid-order metrics + Gemini commercial recommendations
                </p>
              </div>
              <button
                onClick={loadDigest}
                disabled={loadingDigest}
                className="px-4 py-2 rounded-xl bg-white border border-stone-200 hover:bg-stone-50 text-xs font-semibold flex items-center gap-1.5"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loadingDigest ? 'animate-spin' : ''}`} />
                Refresh Digest
              </button>
            </div>

            {digestData && (
              <>
                {/* Metrics Grid */}
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                  <div className="bg-white rounded-2xl p-4 border border-stone-200">
                    <p className="text-[11px] font-mono uppercase text-stone-400">Paid Revenue</p>
                    <p className="font-display font-bold text-2xl text-stone-900 mt-1">
                      ₹{Number(digestData.metrics.grossRevenue).toFixed(0)}
                    </p>
                    <p className="text-xs text-stone-500 mt-0.5">
                      {digestData.metrics.paidOrders} counter orders
                    </p>
                  </div>
                  <div className="bg-white rounded-2xl p-4 border border-stone-200">
                    <p className="text-[11px] font-mono uppercase text-stone-400">Avg Ticket</p>
                    <p className="font-display font-bold text-2xl text-orange-600 mt-1">
                      ₹{Number(digestData.metrics.avgOrderValue).toFixed(0)}
                    </p>
                    <p className="text-xs text-stone-500 mt-0.5">
                      Peak: {digestData.metrics.peakHourLabel}
                    </p>
                  </div>
                  <div className="bg-white rounded-2xl p-4 border border-stone-200">
                    <p className="text-[11px] font-mono uppercase text-stone-400">
                      Repeat Customers
                    </p>
                    <p className="font-display font-bold text-2xl text-emerald-600 mt-1">
                      {digestData.metrics.repeatRatePct}%
                    </p>
                    <p className="text-xs text-stone-500 mt-0.5">
                      {digestData.metrics.repeatCustomers} of {digestData.metrics.uniqueCustomers}{' '}
                      WhatsApp regulars
                    </p>
                  </div>
                  <div className="bg-white rounded-2xl p-4 border border-stone-200">
                    <p className="text-[11px] font-mono uppercase text-stone-400">Avg Prep Time</p>
                    <p className="font-display font-bold text-2xl text-stone-900 mt-1">
                      {digestData.metrics.avgActualPrepMinutes !== null
                        ? `${digestData.metrics.avgActualPrepMinutes}m`
                        : '—'}
                    </p>
                    <p className="text-xs text-stone-500 mt-0.5">Paid → Ready on screen</p>
                  </div>
                </div>

                {/* AI Narrative + Send to Owner WhatsApp */}
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                  <div className="bg-white rounded-3xl p-6 border border-stone-200 space-y-4">
                    <div className="flex items-center justify-between">
                      <span className="inline-flex items-center gap-1.5 text-xs font-mono uppercase text-orange-600 font-bold">
                        <Sparkles className="w-4 h-4" />
                        AI Action Plan ({digestData.narrative.engine})
                      </span>
                    </div>
                    <h3 className="font-display font-bold text-lg text-stone-900">
                      {digestData.narrative.headline}
                    </h3>
                    <ul className="space-y-2 text-sm text-stone-700 list-disc pl-5">
                      {digestData.narrative.insights.map((ins, i) => (
                        <li key={i}>{ins}</li>
                      ))}
                    </ul>
                    <div className="bg-orange-50 border border-orange-200 rounded-2xl p-3.5 text-xs text-orange-950">
                      <strong>Tomorrow’s Combo / Pricing Move:</strong>{' '}
                      {digestData.narrative.promo_idea}
                    </div>
                  </div>

                  <div className="bg-white rounded-3xl p-6 border border-stone-200 space-y-4">
                    <div className="flex items-center gap-2">
                      <MessageCircle className="w-5 h-5 text-emerald-600" />
                      <h3 className="font-display font-bold text-lg">
                        Owner WhatsApp Digest Preview
                      </h3>
                    </div>
                    <div className="bg-[#EFEAE2] rounded-2xl p-4">
                      <div className="bg-[#D9FDD3] rounded-2xl p-3.5 text-xs whitespace-pre-line leading-relaxed text-stone-900">
                        {digestData.narrative.whatsapp_summary}
                      </div>
                    </div>
                    <div className="flex gap-2">
                      <input
                        type="tel"
                        value={ownerPhone}
                        onChange={(e) => setOwnerPhone(e.target.value)}
                        placeholder="Owner WhatsApp (defaults to .env)"
                        className="flex-1 px-3.5 py-2.5 rounded-xl border border-stone-200 text-sm font-mono"
                      />
                      <button
                        onClick={handleSendDigest}
                        disabled={sendingDigest}
                        className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-xs flex items-center gap-1.5"
                      >
                        <Send className="w-3.5 h-3.5" />
                        {sendingDigest ? 'Sending…' : 'Send Digest'}
                      </button>
                    </div>
                    {digestSentMsg && (
                      <p className="text-xs text-emerald-700 font-medium">{digestSentMsg}</p>
                    )}
                  </div>
                </div>
              </>
            )}

            {/* Embedded WhatsApp Web QR Link */}
            <div className="bg-white rounded-3xl border border-stone-200 p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <MessageCircle className="w-5 h-5 text-emerald-600" />
                  <h3 className="font-display font-bold text-base">
                    WhatsApp Web Sender
                  </h3>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[11px] font-mono font-bold ${
                      waWebStatus.connected
                        ? 'bg-emerald-100 text-emerald-700'
                        : waWebStatus.state === 'qr' || waWebStatus.state === 'connecting'
                        ? 'bg-amber-100 text-amber-700'
                        : 'bg-stone-100 text-stone-600'
                    }`}
                  >
                    {waWebStatus.connected
                      ? 'LINKED'
                      : waWebStatus.state === 'qr'
                      ? 'SCAN QR'
                      : waWebStatus.state === 'connecting'
                      ? 'CONNECTING'
                      : 'NOT LINKED'}
                  </span>
                </div>
                <p className="text-xs text-stone-500">
                  {waWebStatus.connected
                    ? `Connected as ${waWebStatus.user}. Customer receipts & ready alerts are sent live.`
                    : 'Link your WhatsApp number by scanning a QR code (persisted in database).'}
                </p>
                {waWebStatus.lastError && (
                  <p className="text-xs text-rose-600">{waWebStatus.lastError}</p>
                )}
              </div>

              <div className="flex flex-col items-start sm:items-end gap-3">
                {waWebStatus.pairingCode && !waWebStatus.connected && (
                  <div className="px-4 py-3 rounded-2xl bg-emerald-50 border border-emerald-200 text-center">
                    <p className="text-[11px] text-emerald-700 font-medium mb-1">
                      Enter in WhatsApp → Linked Devices → Link with phone number
                    </p>
                    <p className="font-mono text-2xl font-bold tracking-widest text-emerald-900">
                      {waWebStatus.pairingCode}
                    </p>
                  </div>
                )}
                {waWebStatus.qrDataUrl && !waWebStatus.connected && (
                  <img
                    src={waWebStatus.qrDataUrl}
                    alt="WhatsApp Link QR"
                    className="w-44 h-44 rounded-2xl border border-stone-200 bg-white p-2"
                  />
                )}
                <div className="flex flex-wrap items-center gap-2">
                  {waWebStatus.connected ? (
                    <button
                      type="button"
                      onClick={async () => {
                        setWaConnecting(true);
                        try {
                          const s = await disconnectWhatsAppWeb();
                          setWaWebStatus(s);
                        } finally {
                          setWaConnecting(false);
                        }
                      }}
                      disabled={waConnecting}
                      className="px-4 py-2 rounded-xl text-xs font-semibold border border-rose-200 text-rose-600 hover:bg-rose-50 disabled:opacity-50"
                    >
                      Disconnect WhatsApp
                    </button>
                  ) : (
                    <>
                      <input
                        type="tel"
                        value={waPairPhone}
                        onChange={(e) => setWaPairPhone(e.target.value)}
                        placeholder="91XXXXXXXXXX"
                        className="w-36 px-3 py-2 rounded-xl border border-stone-200 text-xs font-mono"
                      />
                      <button
                        type="button"
                        onClick={async () => {
                          setWaConnecting(true);
                          try {
                            const s = await connectWhatsAppWeb(true, waPairPhone);
                            setWaWebStatus(s);
                          } finally {
                            setWaConnecting(false);
                          }
                        }}
                        disabled={waConnecting || !waPairPhone.trim()}
                        className="px-3.5 py-2 rounded-xl text-xs font-semibold bg-stone-900 text-white hover:bg-stone-800 disabled:opacity-50 flex items-center gap-1.5"
                      >
                        {waConnecting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                        Get Pairing Code
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          setWaConnecting(true);
                          try {
                            const s = await connectWhatsAppWeb(true);
                            setWaWebStatus(s);
                          } finally {
                            setWaConnecting(false);
                          }
                        }}
                        disabled={waConnecting}
                        className="px-4 py-2 rounded-xl text-xs font-semibold bg-emerald-600 text-white hover:bg-emerald-700 disabled:opacity-50 flex items-center gap-1.5"
                      >
                        {waConnecting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                        {waWebStatus.qrDataUrl ? 'Refresh QR' : 'Show QR'}
                      </button>
                    </>
                  )}
                </div>
              </div>
            </div>

            {/* Live WhatsApp Outbox Log */}
            <div className="bg-white rounded-3xl border border-stone-200 overflow-hidden">
              <div className="px-6 py-4 border-b border-stone-100 flex items-center justify-between">
                <h3 className="font-display font-bold text-base">
                  WhatsApp Dispatch Log ({whatsappLogs.length})
                </h3>
                <span className="text-xs text-stone-400">Live receipts, ready alerts &amp; digests</span>
              </div>
              <div className="divide-y divide-stone-100 max-h-96 overflow-y-auto">
                {whatsappLogs.length === 0 ? (
                  <p className="text-center text-sm text-stone-400 py-8">
                    No WhatsApp messages dispatched yet. Complete a test payment on /menu to see live receipts.
                  </p>
                ) : (
                  whatsappLogs.map((log) => (
                    <div key={log.id} className="p-4 flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          <span className="font-mono font-bold text-stone-900">
                            +{log.recipient}
                          </span>
                          <span className="px-2 py-0.5 rounded-full bg-stone-100 text-stone-600 font-mono text-[10px] uppercase">
                            {log.message_type}
                          </span>
                          {log.token_no && (
                            <span className="font-mono text-orange-600 font-bold">
                              Token #{log.token_no}
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-stone-600 whitespace-pre-line bg-stone-50 rounded-xl p-2.5 border border-stone-100">
                          {log.body}
                        </p>
                      </div>
                      <span className="text-[11px] font-mono uppercase px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 self-start shrink-0">
                        {log.provider} · {log.delivery_status}
                      </span>
                    </div>
                  ))
                )}
              </div>
            </div>

            {settings.service_mode !== 'counter' && (
              <div className="lg:col-span-2 bg-white rounded-3xl p-6 border border-stone-200 shadow-sm space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <span className="font-mono text-[10px] uppercase tracking-[0.18em] text-[#9E532E] font-bold">
                      Table-Wise QR Standees
                    </span>
                    <h3 className="font-display font-bold text-xl text-[#2C1A11]">
                      Generate &amp; Download Table QR Codes (1 –{' '}
                      {Math.min(Math.max(Number(settings.table_count) || 8, 1), 50)})
                    </h3>
                    <p className="text-xs text-stone-500 mt-0.5">
                      Each QR pre-binds the customer session to that table number (e.g.{' '}
                      <code>?table=4</code>) and routes orders to Kitchen Table Bills.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="no-print inline-flex items-center gap-2 px-4 py-2.5 rounded-full bg-[#9E532E] hover:bg-[#864423] text-white text-xs font-semibold transition"
                  >
                    <Printer className="w-4 h-4" />
                    Print All Standees
                  </button>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4">
                  {Array.from(
                    { length: Math.min(Math.max(Number(settings.table_count) || 8, 1), 50) },
                    (_, i) => i + 1
                  ).map((tableNo) => {
                    const baseMenuUrl = String(qrTargetUrl || `${window.location.origin}/menu`).split('?')[0];
                    const tableUrl = `${baseMenuUrl}?table=${tableNo}`;
                    return (
                      <div
                        key={tableNo}
                        className="rounded-2xl border border-[#E8D8C8] bg-[#FAF3EC]/50 p-4 flex flex-col items-center text-center"
                      >
                        <span className="font-mono text-[11px] font-bold uppercase tracking-[0.14em] px-2.5 py-0.5 rounded-full bg-[#56321F] text-[#FAF3EC] mb-3">
                          Table #{tableNo}
                        </span>
                        <div
                          ref={(el) => {
                            if (el) tableQrRefs.current[tableNo] = el;
                          }}
                          className="p-2.5 bg-white rounded-2xl border border-[#E8D8C8] shadow-sm mb-3"
                        >
                          <QRCodeCanvas value={tableUrl} size={132} level="M" />
                        </div>
                        <p className="font-mono text-[10px] text-stone-500 truncate max-w-full mb-3">
                          ?table={tableNo}
                        </p>
                        <div className="flex items-center gap-2 w-full no-print">
                          <button
                            type="button"
                            onClick={() => {
                              const canvas = tableQrRefs.current[tableNo]?.querySelector('canvas');
                              if (!canvas) return;
                              const link = document.createElement('a');
                              link.download = `table-${tableNo}-qr.png`;
                              link.href = canvas.toDataURL('image/png');
                              link.click();
                            }}
                            className="flex-1 py-1.5 rounded-full bg-white hover:bg-stone-100 border border-stone-200 text-[11px] font-semibold text-stone-800 flex items-center justify-center gap-1 transition"
                          >
                            <Download className="w-3 h-3" />
                            PNG
                          </button>
                          <a
                            href={tableUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="px-2.5 py-1.5 rounded-full bg-white hover:bg-stone-100 border border-stone-200 text-[11px] font-semibold text-stone-700 flex items-center justify-center transition"
                            title={`Open Table #${tableNo} menu`}
                          >
                            <ExternalLink className="w-3 h-3" />
                          </a>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}
      </main>
    </div>
  );
}

export default Admin;
