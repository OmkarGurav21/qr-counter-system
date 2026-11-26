# QR Counter System — Cloudflare Deployment Guide

**Live Domain:** `https://counter.garix.in`
**Cloudflare Worker:** `qr-counter-system` (Durable Object `RealtimeHub` + D1 `qr-counter-db` in `APAC`)

## Attach / Redeploy Static Frontend Assets + Worker

Because the React SPA (`frontend/dist`) is served through Cloudflare Workers Static Assets (`ASSETS` binding in [wrangler.jsonc](file:///d:/Garix%20Projects/QR%20Counter%20System/cloudflare/wrangler.jsonc)):

### Option A: One-Command CLI Deploy
```bash
npm run cf:deploy
```
*(Prompts for 1-click Wrangler browser auth on first run, builds `frontend/` in WebSocket mode, and deploys Worker + Static Assets + D1 + Durable Objects to `https://counter.garix.in`.)*

### Option B: Cloudflare Git Builds (Auto-Deploy on Push)
In **Cloudflare Dashboard → Workers & Pages → `qr-counter-system` → Settings → Build**:
1. Connect GitHub repository **`OmkarGurav21/qr-counter-system`** (branch `main`).
2. **Build command:** `npm run cf:build`
3. **Deploy command:** `npx --prefix cloudflare wrangler deploy`

## Optional Production Secrets (Worker Variables / Secrets)
Add any of these in Cloudflare Dashboard (**Settings → Variables and Secrets**) or `npx --prefix cloudflare wrangler secret put <KEY>`:
- `GEMINI_API_KEY` — Enables Gemini 3.8 Flash Photo-to-Menu scanning, AI upsell generation, and AI owner digest
- `RAZORPAY_KEY_ID` & `RAZORPAY_KEY_SECRET` — Switches checkout from Demo UPI Sandbox to live Razorpay
- `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_ACCESS_TOKEN`, `OWNER_WHATSAPP_NUMBER` — Switches WhatsApp from Sandbox Preview to Meta WhatsApp Cloud API
