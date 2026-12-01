const QRCode = require('qrcode');
const pino = require('pino');
const db = require('../config/db');
const {
  default: makeWASocket,
  DisconnectReason,
  fetchLatestBaileysVersion,
  initAuthCreds,
  BufferJSON,
  Browsers,
  proto,
} = require('@whiskeysockets/baileys');

let sock = null;
let connectionState = 'disconnected'; // 'disconnected' | 'connecting' | 'qr' | 'open' | 'closed'
let latestQrDataUrl = null;
let latestPairingCode = null;
let connectedUser = null;
let lastError = null;
let startingPromise = null;

async function readDbValue(keyId) {
  const { rows } = await db.query(
    'SELECT value_json FROM whatsapp_auth_state WHERE key_id = $1',
    [keyId]
  );
  if (!rows.length) return null;
  return JSON.parse(rows[0].value_json, BufferJSON.reviver);
}

async function writeDbValue(keyId, value) {
  const json = JSON.stringify(value, BufferJSON.replacer);
  await db.query(
    `INSERT INTO whatsapp_auth_state (key_id, value_json, updated_at)
     VALUES ($1, $2, CURRENT_TIMESTAMP)
     ON CONFLICT (key_id) DO UPDATE SET
       value_json = EXCLUDED.value_json,
       updated_at = CURRENT_TIMESTAMP`,
    [keyId, json]
  );
}

async function removeDbValue(keyId) {
  await db.query('DELETE FROM whatsapp_auth_state WHERE key_id = $1', [keyId]);
}

async function useDbAuthState() {
  let creds = await readDbValue('creds');
  if (!creds || !creds.registered) {
    await clearDbAuthState().catch(() => {});
    creds = initAuthCreds();
  }

  return {
    state: {
      creds,
      keys: {
        get: async (type, ids) => {
          const data = {};
          await Promise.all(
            ids.map(async (id) => {
              let value = await readDbValue(`${type}-${id}`);
              if (type === 'app-state-sync-key' && value) {
                value = proto.Message.AppStateSyncKeyData.fromObject(value);
              }
              data[id] = value;
            })
          );
          return data;
        },
        set: async (data) => {
          const tasks = [];
          for (const category of Object.keys(data)) {
            for (const id of Object.keys(data[category])) {
              const value = data[category][id];
              const keyId = `${category}-${id}`;
              if (value) {
                tasks.push(writeDbValue(keyId, value));
              } else {
                tasks.push(removeDbValue(keyId));
              }
            }
          }
          await Promise.all(tasks);
        },
      },
    },
    saveCreds: async () => {
      await writeDbValue('creds', creds);
    },
  };
}

async function clearDbAuthState() {
  await db.query('DELETE FROM whatsapp_auth_state');
}

async function startWhatsAppBridge({ forceNew = false, phoneNumber = '' } = {}) {
  if (startingPromise && !forceNew && !phoneNumber) return startingPromise;

  startingPromise = (async () => {
    try {
      lastError = null;
      latestPairingCode = null;
      connectionState = 'connecting';
      if (forceNew || phoneNumber) {
        await clearDbAuthState();
      }
      if (sock) {
        try {
          sock.end();
        } catch {
          // ignore
        }
        sock = null;
      }

      const { state, saveCreds } = await useDbAuthState();
      const { version } = await fetchLatestBaileysVersion();

      sock = makeWASocket({
        version,
        auth: state,
        logger: pino({ level: 'silent' }),
        printQRInTerminal: false,
        browser: Browsers.ubuntu('Chrome'),
        syncFullHistory: false,
        markOnlineOnConnect: false,
      });

      sock.ev.on('creds.update', saveCreds);

      sock.ev.on('connection.update', async (update) => {
        const { connection, lastDisconnect, qr } = update;

        if (qr) {
          connectionState = 'qr';
          latestQrDataUrl = await QRCode.toDataURL(qr, { width: 280, margin: 2 });
        }

        if (connection === 'open') {
          connectionState = 'open';
          latestQrDataUrl = null;
          latestPairingCode = null;
          connectedUser = sock?.user?.id || 'connected';
          lastError = null;
          console.log('Embedded WhatsApp Web linked:', connectedUser);
        }

        if (connection === 'close') {
          const statusCode = lastDisconnect?.error?.output?.statusCode;
          const loggedOut = statusCode === DisconnectReason.loggedOut;
          connectionState = 'closed';
          connectedUser = null;
          if (loggedOut) {
            latestQrDataUrl = null;
            latestPairingCode = null;
            await clearDbAuthState().catch(() => {});
          } else {
            setTimeout(() => {
              startWhatsAppBridge().catch(() => {});
            }, 3000);
          }
        }
      });

      const digits = String(phoneNumber || '').replace(/\D/g, '');
      if (digits) {
        await new Promise((r) => setTimeout(r, 2000));
        if (sock && !sock.authState?.creds?.registered) {
          latestPairingCode = await sock.requestPairingCode(digits);
          connectionState = 'qr';
        }
      }
    } catch (err) {
      lastError = err.message;
      connectionState = 'closed';
      console.error('WhatsApp Web bridge start error:', err.message);
    } finally {
      startingPromise = null;
    }
  })();

  return startingPromise;
}

async function initBridgeOnStartup() {
  try {
    const existingCreds = await readDbValue('creds');
    if (existingCreds) {
      await startWhatsAppBridge();
    }
  } catch (err) {
    console.error('WhatsApp Web startup check skipped:', err.message);
  }
}

function getBridgeStatus() {
  return {
    state: connectionState,
    connected: connectionState === 'open',
    user: connectedUser,
    qrDataUrl: latestQrDataUrl,
    pairingCode: latestPairingCode,
    lastError,
  };
}

async function sendViaWebBridge({ toDigits, body }) {
  if (!sock || connectionState !== 'open') {
    throw new Error(`WhatsApp Web is not linked (state: ${connectionState}). Scan QR in Admin.`);
  }
  const jid = `${toDigits}@s.whatsapp.net`;
  const result = await sock.sendMessage(jid, { text: String(body) });
  return result?.key?.id || `wa_web_${Date.now()}`;
}

async function disconnectWhatsAppBridge() {
  try {
    if (sock) {
      await sock.logout().catch(() => {});
      sock.end();
      sock = null;
    }
  } finally {
    await clearDbAuthState().catch(() => {});
    connectionState = 'disconnected';
    connectedUser = null;
    latestQrDataUrl = null;
  }
}

module.exports = {
  initBridgeOnStartup,
  startWhatsAppBridge,
  getBridgeStatus,
  sendViaWebBridge,
  disconnectWhatsAppBridge,
};
