# QR Counter System — Deployment & Subdomain Guide

Deploy **QR Counter System** under a `garix.in` subdomain (e.g., `counter.garix.in`) using **Vercel** (frontend) + **Cloudflare DNS** + a persistent Node host (**Render / Railway / VPS**) for the Express + Socket.IO backend.

> **Why split or persistent Node for the backend?**
> The Kitchen Display (`/kitchen`) and Live Token Tracker (`/track/:id`) use persistent Socket.IO WebSockets and PostgreSQL/SQLite. Vercel serves the React SPA (`frontend/`) globally at edge speed, while Render / Railway / VPS runs `backend/` continuously.

---

## 1. Deploy Backend (Render / Railway / Docker VPS)

### Option A: Render Blueprint (`render.yaml`)
1. On Render, select **New → Blueprint** and connect `OmkarGurav21/qr-counter-system`.
2. Render creates both `qr-counter-system` (Node web service) and `qr-counter-db` (managed PostgreSQL).
3. Add environment variables as needed:
   - `APP_PUBLIC_URL=https://counter.garix.in`
   - `GEMINI_API_KEY=...` (for Gemini 3.8 Flash Photo-to-Menu, Upsells & Digest)
   - `RAZORPAY_KEY_ID=...` / `RAZORPAY_KEY_SECRET=...` (optional; defaults to Interactive Sandbox Pay)
   - `WHATSAPP_PHONE_NUMBER_ID=...` / `WHATSAPP_ACCESS_TOKEN=...` / `OWNER_WHATSAPP_NUMBER=...` (optional; defaults to Sandbox preview logs)

### Option B: Docker / VPS
```bash
docker build -t qr-counter-system .
docker run -p 3000:3000 --env-file backend/.env qr-counter-system
```

---

## 2. Deploy Frontend on Vercel (`frontend/`)

1. In Vercel, import `OmkarGurav21/qr-counter-system`.
2. Set **Root Directory** to `frontend`.
3. Framework Preset: **Vite** (`npm run build`, output `dist`).
4. Add Environment Variable:
   - `VITE_API_URL=https://api-counter.garix.in` (your Render/Railway/VPS backend URL)
5. Add custom domain `counter.garix.in` in Vercel.

---

## 3. Cloudflare DNS (`garix.in`)

| Type | Name | Target | Proxy Status |
|------|------|--------|--------------|
| `CNAME` | `counter` | `cname.vercel-dns.com` | DNS Only (recommended for Vercel SSL) |
| `CNAME` | `api-counter` | `<your-render-or-railway-host>` | DNS Only / Proxied (WebSockets On) |

Once live:
- Print your single Counter QR from `https://counter.garix.in/admin` → **Single Counter QR** (it automatically encodes `https://counter.garix.in/menu`).
- Keep `https://counter.garix.in/kitchen` open on the kitchen tablet.
