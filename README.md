# BoldLime Market (React + Vite + Express + SQLite)

Frontend React+Vite, backend Express, database SQLite (node:sqlite, tanpa biaya),
email via Nodemailer, notifikasi order ke Discord webhook, pembayaran dicek manual.

## Jalan lokal
npm install
npm run build
ADMIN_TOKEN=rahasia DISCORD_WEBHOOK_URL=... SMTP_HOST=... node server/index.js
# buka http://localhost:8787

Dev terpisah: `node server/index.js` + `npm run dev` (proxy /api ke :8787).

## Alur transaksi (manual checking)
1. Pembeli checkout -> order tersimpan di SQLite status `menunggu_pembayaran`.
2. Webhook Discord terkirim ke channel admin; email konfirmasi ke pembeli (jika SMTP diisi).
3. Admin kirim detail pembayaran, cek mutasi manual, lalu update status:
   PATCH /api/admin/orders/:id  header x-admin-token, body {"status":"dibayar"}
   status: menunggu_pembayaran | dibayar | dikerjakan | selesai | batal
4. Pembeli bisa cek status: GET /api/orders/:id

## Biaya 0
SQLite file lokal, Nodemailer pakai SMTP yang sudah ada, Discord webhook gratis.
Tinggal butuh 1 server/VPS untuk Express (frontend build dilayani Express yang sama).
