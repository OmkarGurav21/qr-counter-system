# Counter Pickup QR Order System — Backend

Single-QR counter café ordering backend with payment-gated kitchen dispatch, WhatsApp receipts & ready alerts, Razorpay/Demo checkout, and Google Gemini AI workflows.

## Quick Start

```bash
cp .env.example .env
npm install
npm run db:init
npm run dev
```

- **Database**: `DB_CLIENT=auto` connects to PostgreSQL when available and automatically falls back to local SQLite (`./data/cafe_counter.db`) for zero-config demos.
- **Payment**: `PAYMENT_MODE=auto` uses Razorpay when `RAZORPAY_KEY_ID` & `RAZORPAY_KEY_SECRET` are set, otherwise runs interactive Sandbox UPI/Card verification.
- **WhatsApp**: `WHATSAPP_MODE=auto` dispatches via Meta WhatsApp Cloud API when credentials are set, otherwise logs live message previews to `whatsapp_logs`.
- **AI**: Add `GEMINI_API_KEY` to enable Gemini 3.8 Flash (`@google/genai`) for Photo-to-Menu scanning, smart cart pairings, and daily owner digests.

## Core Endpoints

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/health` | Service & active DB dialect status |
| GET | `/api/menu` | Active menu items, cafe branding & live queue ETA |
| POST | `/api/orders/upsells` | Instant smart cart upsell suggestions |
| POST | `/api/orders/checkout` | Create unpaid order & payment session |
| POST | `/api/orders/:id/verify-payment` | Verify payment, assign daily Token #, emit to Kitchen, send WhatsApp receipt |
| GET | `/api/orders/kitchen` | Active paid tickets (`queued`, `preparing`, `ready`) |
| PUT | `/api/orders/:id/status` | Update status (`ready` triggers WhatsApp pickup alert) |
| POST | `/api/ai/menu-import` | Photo-to-Menu / text menu extraction |
| POST | `/api/ai/generate-upsells` | Pre-compute menu upsell pairings |
| GET | `/api/ai/daily-digest` | Grounded sales + repeat customer digest |
| POST | `/api/ai/daily-digest/send-whatsapp` | Send owner summary to WhatsApp |
| GET | `/api/settings/qr` | Single Counter QR code (`svg` data URL or `png`) |
