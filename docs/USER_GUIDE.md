# QR Counter System — User Guide

Single-QR ordering & pickup system for cafés without tables.

## End-to-End Flow

```
Single Counter QR (/menu)
   ↓ Customer browses, adds items, sees AI upsells & live queue ETA
   ↓ Enters Name + WhatsApp Number & Pays (Razorpay / Sandbox UPI)
   ↓ Payment verified → Daily Token #101 assigned
   ├──▶ Kitchen Display (/kitchen) chimes & shows Token #101
   └──▶ Customer WhatsApp receives Token # + itemized receipt
          ↓
Kitchen taps "Mark Ready" → Customer WhatsApp receives Counter Pickup Alert
```

## Screens

- **`/menu`** — Single-QR Customer Menu, Cart Upsells, Name/WhatsApp Checkout, Payment Modal, and Live Token Tracker.
- **`/track/:orderId`** — Shareable / reload-safe live order tracker + WhatsApp receipt view.
- **`/kitchen`** — Real-time dark Kitchen Display (`Start Prep` → `Ready` → `Collected`) with Web Audio chime.
- **`/admin`** — Menu Manager + AI Upsells generator, AI Photo-to-Menu Importer, Printable Single Counter QR Standee, and AI Daily Digest + WhatsApp Outbox.
