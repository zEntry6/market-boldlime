import express from "express";
import nodemailer from "nodemailer";
import { DatabaseSync } from "node:sqlite";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import crypto from "node:crypto";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(__dirname, "..");
const PORT = process.env.PORT || 8787;
const ADMIN_TOKEN = process.env.ADMIN_TOKEN || "";
const DISCORD_WEBHOOK = process.env.DISCORD_WEBHOOK_URL || "";

const db = new DatabaseSync(path.join(__dirname, "market.db"));
db.exec(`
CREATE TABLE IF NOT EXISTS products(
  id TEXT PRIMARY KEY, name TEXT, cat TEXT, icon TEXT, color TEXT,
  price INTEGER, term TEXT, badge TEXT, best INTEGER, desc TEXT,
  feat TEXT, image TEXT, name_en TEXT, desc_en TEXT, feat_en TEXT);
CREATE TABLE IF NOT EXISTS orders(
  id TEXT PRIMARY KEY, name TEXT, email TEXT, whatsapp TEXT, channel TEXT, game TEXT, note TEXT,
  items TEXT, total INTEGER, status TEXT DEFAULT 'menunggu_pembayaran',
  created_at TEXT DEFAULT (datetime('now','localtime')));
`);
const seed = JSON.parse(fs.readFileSync(path.join(__dirname, "seed.json"), "utf8"));
for (const col of ["name_en TEXT", "desc_en TEXT", "feat_en TEXT"]) {
  try { db.exec(`ALTER TABLE products ADD COLUMN ${col}`); } catch {}
}
const upsert = db.prepare(`INSERT INTO products VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
  ON CONFLICT(id) DO UPDATE SET name=excluded.name,cat=excluded.cat,
  term=excluded.term,badge=excluded.badge,best=excluded.best,desc=excluded.desc,
  feat=excluded.feat,image=excluded.image,color=excluded.color,icon=excluded.icon,
  name_en=excluded.name_en,desc_en=excluded.desc_en,feat_en=excluded.feat_en`);
for (const p of seed)
  upsert.run(p.id, p.name, p.cat, p.icon, p.color, p.price, p.term, p.badge || null,
    p.best || 0, p.desc, JSON.stringify(p.feat), p.image, p.name_en, p.desc_en, JSON.stringify(p.feat_en));

const PLANS = { standar: { name: "Standar", mult: 1 }, pro: { name: "Pro", mult: 1 } };
const planPrice = (price, plan) => Math.round((price * PLANS[plan].mult) / 5000) * 5000;
const rp = (n) => "Rp" + n.toLocaleString("id-ID");

const mailer = process.env.SMTP_HOST
  ? nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port: Number(process.env.SMTP_PORT || 587),
      secure: process.env.SMTP_SECURE === "true",
      auth: process.env.SMTP_USER
        ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS }
        : undefined,
    })
  : null;

async function notifyDiscord(order) {
  if (!DISCORD_WEBHOOK) return;
  const lines = order.items.map(
    (i, n) => `${n + 1}. **${i.name}** [${PLANS[i.plan].name}] — ${rp(i.price)}`
  );
  await fetch(DISCORD_WEBHOOK, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      embeds: [{
        title: `Order baru ${order.id}`,
        color: 0xb5f13d,
        description: lines.join("\n"),
        fields: [
          { name: "Total", value: rp(order.total), inline: true },
          { name: "Pembeli", value: order.name, inline: true },
          { name: "Game", value: order.game || "-", inline: true },
          { name: "Email", value: order.email || "-", inline: true },
          { name: "Catatan", value: order.note || "-" },
          { name: "Status", value: "menunggu_pembayaran (cek manual)" },
        ],
        timestamp: new Date().toISOString(),
      }],
    }),
  }).catch((e) => console.error("discord webhook:", e.message));
}

async function notifyEmail(order) {
  if (!mailer || !order.email) return;
  await mailer.sendMail({
    from: process.env.SMTP_FROM || "BoldLime Market <no-reply@boldlime.web.id>",
    to: order.email,
    subject: `Order ${order.id} diterima — BoldLime Market`,
    text: `Halo ${order.name},\n\nOrder kamu kami terima:\n${order.items
      .map((i) => `- ${i.name} [${PLANS[i.plan].name}] ${rp(i.price)}`)
      .join("\n")}\nTotal mulai dari: ${rp(order.total)}\n\nPembayaran dicek manual oleh admin. Detail pembayaran & konfirmasi final dikirim via WhatsApp/email ini.\n\n— BoldLime Market`,
  }).catch((e) => console.error("email:", e.message));
}

for (const col of ["whatsapp TEXT", "channel TEXT"]) {
  try { db.exec(`ALTER TABLE orders ADD COLUMN ${col}`); } catch {}
}
db.exec(`
CREATE TABLE IF NOT EXISTS users(
  id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT, email TEXT UNIQUE,
  pass_hash TEXT, whatsapp TEXT DEFAULT '', created_at TEXT DEFAULT (datetime('now','localtime')));
CREATE TABLE IF NOT EXISTS sessions(
  token TEXT PRIMARY KEY, user_id INTEGER, created_at TEXT DEFAULT (datetime('now','localtime')));`);
try { db.exec("ALTER TABLE orders ADD COLUMN user_id INTEGER"); } catch {}

const hashPass = (pw, salt = crypto.randomBytes(16).toString("hex")) =>
  salt + ":" + crypto.scryptSync(pw, salt, 64).toString("hex");
const checkPass = (pw, stored) => {
  const [salt, hash] = String(stored || "").split(":");
  return !!hash && crypto.timingSafeEqual(Buffer.from(hash, "hex"), crypto.scryptSync(pw, salt, 64));
};
const authUser = (req) => {
  const token = (req.headers.authorization || "").replace("Bearer ", "");
  if (!token) return null;
  return db.prepare(`SELECT u.id,u.name,u.email,u.whatsapp,u.created_at FROM sessions s
    JOIN users u ON u.id=s.user_id WHERE s.token=?`).get(token) || null;
};
const newSession = (uid) => {
  const token = crypto.randomBytes(32).toString("hex");
  db.prepare("INSERT INTO sessions(token,user_id) VALUES (?,?)").run(token, uid);
  return token;
};

const app = express();
app.use(express.json({ limit: "64kb" }));

app.get("/api/products", (req, res) => {
  const rows = db.prepare("SELECT * FROM products").all();
  res.json(rows.map((r) => ({ ...r, feat: JSON.parse(r.feat), feat_en: JSON.parse(r.feat_en || "[]") })));
});

app.post("/api/auth/register", (req, res) => {
  const { name, email, password, whatsapp } = req.body || {};
  if (!name?.trim() || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email || "") || String(password || "").length < 6)
    return res.status(400).json({ error: "Nama, email valid, dan password min. 6 karakter wajib." });
  try {
    const r = db.prepare("INSERT INTO users(name,email,pass_hash,whatsapp) VALUES (?,?,?,?)")
      .run(name.trim(), email.trim().toLowerCase(), hashPass(password), (whatsapp || "").trim());
    const user = db.prepare("SELECT id,name,email,whatsapp,created_at FROM users WHERE id=?").get(r.lastInsertRowid);
    res.json({ token: newSession(user.id), user });
  } catch { res.status(409).json({ error: "Email sudah terdaftar. Silakan login." }); }
});

app.post("/api/auth/login", (req, res) => {
  const { email, password } = req.body || {};
  const u = db.prepare("SELECT * FROM users WHERE email=?").get(String(email || "").trim().toLowerCase());
  if (!u || !checkPass(String(password || ""), u.pass_hash))
    return res.status(401).json({ error: "Email atau password salah." });
  res.json({ token: newSession(u.id), user: { id: u.id, name: u.name, email: u.email, whatsapp: u.whatsapp, created_at: u.created_at } });
});

app.get("/api/auth/me", (req, res) => {
  const u = authUser(req);
  if (!u) return res.status(401).json({ error: "Belum login." });
  res.json(u);
});

app.patch("/api/auth/me", (req, res) => {
  const u = authUser(req);
  if (!u) return res.status(401).json({ error: "Belum login." });
  const { name, whatsapp } = req.body || {};
  db.prepare("UPDATE users SET name=?, whatsapp=? WHERE id=?")
    .run((name || u.name).trim(), (whatsapp ?? u.whatsapp).trim(), u.id);
  res.json(db.prepare("SELECT id,name,email,whatsapp,created_at FROM users WHERE id=?").get(u.id));
});

app.get("/api/my/orders", (req, res) => {
  const u = authUser(req);
  if (!u) return res.status(401).json({ error: "Belum login." });
  const rows = db.prepare(`SELECT id,items,total,status,channel,created_at FROM orders
    WHERE user_id=? OR lower(email)=? ORDER BY created_at DESC`).all(u.id, u.email);
  res.json(rows.map((r) => ({ ...r, items: JSON.parse(r.items) })));
});

app.post("/api/orders", async (req, res) => {
  const { name, email, whatsapp, channel, game, note, items } = req.body || {};
  if (!name?.trim() || !Array.isArray(items) || !items.length)
    return res.status(400).json({ error: "Nama dan item wajib diisi." });
  const resolved = [];
  for (const it of items) {
    const p = db.prepare("SELECT * FROM products WHERE id=?").get(it.id);
    it.plan = PLANS[it.plan] ? it.plan : "standar";
    if (!p) return res.status(400).json({ error: "Item tidak valid." });
    resolved.push({ id: p.id, name: p.name, plan: it.plan, price: planPrice(p.price, it.plan), term: p.term });
  }
  const total = resolved.reduce((s, i) => s + i.price, 0);
  const id = "BLM-" + Date.now().toString(36).toUpperCase();
  db.prepare("INSERT INTO orders(id,name,email,whatsapp,channel,game,note,items,total,user_id) VALUES (?,?,?,?,?,?,?,?,?,?)")
    .run(id, name.trim(), (email || "").trim(), (whatsapp || "").trim(), channel === "whatsapp" ? "whatsapp" : "email", (game || "").trim(), (note || "").trim(),
      JSON.stringify(resolved), total, authUser(req)?.id || null);
  const order = { id, name: name.trim(), email, game, note, items: resolved, total };
  notifyDiscord(order);
  notifyEmail(order);
  res.status(201).json({ id, total, status: "menunggu_pembayaran" });
});

app.get("/api/orders/:id", (req, res) => {
  const o = db.prepare("SELECT id,total,status,created_at FROM orders WHERE id=?").get(req.params.id);
  if (!o) return res.status(404).json({ error: "Order tidak ditemukan." });
  res.json(o);
});

// Manual checking: admin updates status after verifying payment by hand.
app.patch("/api/admin/orders/:id", (req, res) => {
  if (!ADMIN_TOKEN || req.headers["x-admin-token"] !== ADMIN_TOKEN)
    return res.status(401).json({ error: "Token admin salah." });
  const allowed = ["menunggu_pembayaran", "dibayar", "dikerjakan", "selesai", "batal"];
  if (!allowed.includes(req.body?.status))
    return res.status(400).json({ error: "Status tidak valid." });
  const r = db.prepare("UPDATE orders SET status=? WHERE id=?").run(req.body.status, req.params.id);
  if (!r.changes) return res.status(404).json({ error: "Order tidak ditemukan." });
  res.json({ ok: true, status: req.body.status });
});
app.get("/api/admin/orders", (req, res) => {
  if (!ADMIN_TOKEN || req.headers["x-admin-token"] !== ADMIN_TOKEN)
    return res.status(401).json({ error: "Token admin salah." });
  res.json(db.prepare("SELECT * FROM orders ORDER BY created_at DESC LIMIT 100").all());
});

app.patch("/api/admin/products/:id", (req, res) => {
  if (!ADMIN_TOKEN || req.headers["x-admin-token"] !== ADMIN_TOKEN)
    return res.status(401).json({ error: "Token admin salah." });
  const price = Number(req.body?.price);
  if (!Number.isFinite(price) || price < 0) return res.status(400).json({ error: "Harga tidak valid." });
  const r = db.prepare("UPDATE products SET price=? WHERE id=?").run(Math.round(price), req.params.id);
  if (!r.changes) return res.status(404).json({ error: "Produk tidak ditemukan." });
  res.json({ ok: true, price: Math.round(price) });
});

const dist = path.join(root, "dist");
if (fs.existsSync(dist)) {
  app.use(express.static(dist));
  app.get("*", (req, res) => res.sendFile(path.join(dist, "index.html")));
}
app.listen(PORT, () => console.log(`BoldLime Market API :${PORT}`));
