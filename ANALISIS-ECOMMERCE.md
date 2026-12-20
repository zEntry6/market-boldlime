# Analisis E-commerce — BoldLime Market

## Aktor
- **Guest**: lihat katalog, cari, detail produk, isi keranjang.
- **Customer** (terdaftar): semua guest + checkout terikat akun, riwayat order, profil, status pengiriman.
- **Admin**: verifikasi pembayaran manual, ubah status, kirim produk, edit harga, lihat statistik.

## Use case utama
1. Guest menjelajah katalog → detail → keranjang.
2. Guest checkout (email/WA) ATAU daftar/login dulu (disarankan, tidak dipaksa — guest checkout tetap ada agar tidak kehilangan pembeli).
3. Customer login → profil (nama, email, WhatsApp) → riwayat order + status tiap order.
4. Admin menerima notifikasi Discord → cek mutasi → ubah status Dibayar → kirim produk via email/WA → Selesai.
5. Customer melihat status berubah di riwayatnya.

## Diagram alur order
```
Guest/Customer          Sistem                     Admin
     |  checkout           |                          |
     |-------------------->|  order: menunggu_bayar   |
     |                     |--- webhook Discord ----->|
     |                     |                          | cek mutasi manual
     |                     |<-- status: dibayar ------|
     |                     |                          | kirim file email/WA
     |<-- produk terkirim -|  status: selesai         |
     |  cek riwayat        |                          |
     |-------------------->|  tampilkan status        |
```

## Entitas
- `users(id, name, email unik, pass_hash scrypt, whatsapp, created_at)`
- `sessions(token, user_id, created_at)` — token acak 32 byte, disimpan di localStorage klien.
- `orders(..., user_id NULL bila guest, channel email|whatsapp, status)`
- `products(...)` harga final, dua bahasa.

## Halaman
- `/` katalog · `/admin` dashboard · modal Akun (login/daftar/profil/riwayat)
- `/privacy` Kebijakan Privasi · `/terms` Syarat & Ketentuan · `/refund` Kebijakan Refund
  (dirender dari SPA yang sama berdasarkan path, dua bahasa mengikuti toggle)

## Keputusan
- Password di-hash scrypt + salt per user, tidak pernah disimpan polos.
- Guest checkout dipertahankan; order guest dengan email yang sama otomatis tampil di riwayat setelah daftar dengan email itu.
- Pembayaran tetap manual (0 biaya gateway), status adalah sumber kebenaran.
