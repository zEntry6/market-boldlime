import { useEffect, useState } from "react";

const rp = (n) => "Rp" + Number(n).toLocaleString("id-ID");
const STATUSES = ["menunggu_pembayaran", "dibayar", "dikerjakan", "selesai", "batal"];
const LABEL = {
  menunggu_pembayaran: "Menunggu pembayaran", dibayar: "Dibayar",
  dikerjakan: "Dikerjakan", selesai: "Selesai", batal: "Batal",
};

export default function Admin() {
  const [token, setToken] = useState(sessionStorage.getItem("blm-admin") || "");
  const [input, setInput] = useState("");
  const [orders, setOrders] = useState(null);
  const [products, setProducts] = useState([]);
  const [filter, setFilter] = useState("all");
  const [err, setErr] = useState("");
  const [toast, setToast] = useState("");

  const showToast = (m) => { setToast(m); setTimeout(() => setToast(""), 2600); };
  const headers = { "Content-Type": "application/json", "x-admin-token": token };

  const load = async (tk = token) => {
    const r = await fetch("/api/admin/orders", { headers: { "x-admin-token": tk } });
    if (!r.ok) { setErr("Token salah."); setOrders(null); return false; }
    setOrders(await r.json()); setErr("");
    const p = await fetch("/api/products").then((x) => x.json()).catch(() => []);
    setProducts(p);
    return true;
  };
  useEffect(() => { if (token) load(); }, []);

  const login = async () => {
    if (await load(input.trim())) {
      sessionStorage.setItem("blm-admin", input.trim());
      setToken(input.trim());
    }
  };
  const logout = () => { sessionStorage.removeItem("blm-admin"); setToken(""); setOrders(null); };

  const setStatus = async (id, status) => {
    const r = await fetch(`/api/admin/orders/${id}`, {
      method: "PATCH", headers, body: JSON.stringify({ status }),
    });
    if (r.ok) {
      setOrders(orders.map((o) => (o.id === id ? { ...o, status } : o)));
      showToast(`${id} → ${LABEL[status]}`);
    } else showToast("Gagal update status");
  };

  const setPrice = async (id, price) => {
    const r = await fetch(`/api/admin/products/${id}`, {
      method: "PATCH", headers, body: JSON.stringify({ price: Number(price) }),
    });
    if (r.ok) { showToast("Harga diperbarui"); load(); }
    else showToast("Gagal update harga");
  };

  if (!orders) return (
    <div className="adminlogin">
      <div className="logincard">
        <img className="acclogo" src="/logo.png" alt="BoldLime" />
        <h1>Admin BoldLime Market</h1>
        <p>Masukkan token admin untuk masuk.</p>
        <input type="password" value={input} placeholder="Token admin"
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && login()} />
        {err && <div className="err">{err}</div>}
        <button className="buybtn big full" onClick={login}>Masuk</button>
        <a href="/">← Kembali ke market</a>
      </div>
    </div>
  );

  const shown = orders.filter((o) => filter === "all" || o.status === filter);
  const revenue = orders.filter((o) => ["dibayar", "dikerjakan", "selesai"].includes(o.status))
    .reduce((s, o) => s + o.total, 0);
  const pending = orders.filter((o) => o.status === "menunggu_pembayaran").length;

  return (
    <div className="admin">
      <header><div className="wrap hrow">
        <a className="brand" href="/"><img className="acclogo" src="/logo.png" alt="BoldLime" />BoldLime <em>Admin</em></a>
        <button className="cartbtn" onClick={() => load()}>Refresh</button>
        <button className="cartbtn" onClick={logout}>Keluar</button>
      </div></header>
      <main className="wrap adminmain">
        <div className="statgrid">
          <div className="stat"><span>Total order</span><b>{orders.length}</b></div>
          <div className="stat"><span>Menunggu pembayaran</span><b>{pending}</b></div>
          <div className="stat"><span>Pendapatan terkonfirmasi</span><b>{rp(revenue)}</b></div>
          <div className="stat"><span>Produk aktif</span><b>{products.length}</b></div>
        </div>

        <div className="gridhead">
          <h2>Order masuk</h2>
          <div className="sortwrap">
            {["all", ...STATUSES].map((s) => (
              <button key={s} className={filter === s ? "sort on" : "sort"} onClick={() => setFilter(s)}>
                {s === "all" ? "Semua" : LABEL[s]}
              </button>
            ))}
          </div>
        </div>

        {shown.length === 0
          ? <div className="empty">Belum ada order{filter !== "all" ? " dengan status ini" : ""}.</div>
          : <div className="orderlist">
              {shown.map((o) => {
                const items = JSON.parse(o.items);
                return (
                  <article className="ordercard" key={o.id}>
                    <div className="ohead">
                      <b>{o.id}</b>
                      <span className={`pill ${o.status}`}>{LABEL[o.status]}</span>
                      <span className="otime">{o.created_at}</span>
                      <b className="ototal">{rp(o.total)}</b>
                    </div>
                    <div className="ometa">
                      <span><small>Pembeli</small>{o.name}</span>
                      <span><small>Kirim via</small>{o.channel === "whatsapp" ? `WhatsApp ${o.whatsapp || ""}` : `Email ${o.email || ""}`}</span>
                      <span><small>Game</small>{o.game || "-"}</span>
                      <span><small>Catatan</small>{o.note || "-"}</span>
                    </div>
                    <ul className="oitems">
                      {items.map((i, n) => <li key={n}>{i.name} [{i.plan}] — {rp(i.price)}</li>)}
                    </ul>
                    <div className="oactions">
                      {STATUSES.filter((s) => s !== o.status).map((s) => (
                        <button key={s} className={s === "batal" ? "detailbtn danger" : "detailbtn"}
                          onClick={() => setStatus(o.id, s)}>{LABEL[s]}</button>
                      ))}
                      {o.channel === "whatsapp" && o.whatsapp
                        ? <a className="detailbtn" target="_blank" rel="noreferrer" href={`https://wa.me/${o.whatsapp.replace(/[^0-9]/g, "").replace(/^0/, "62")}?text=${encodeURIComponent("Halo, order " + o.id + " BoldLime Market")}`}>Chat WhatsApp</a>
                        : o.email && <a className="detailbtn" href={`mailto:${o.email}?subject=Order ${o.id} BoldLime Market`}>Email pembeli</a>}
                    </div>
                  </article>
                );
              })}
            </div>}

        <h2 className="prodhead">Harga produk</h2>
        <div className="prodlist">
          {products.map((p) => (
            <div className="prodrow" key={p.id}>
              <img src={p.image} alt="" />
              <span className="pname">{p.name}<small>{p.cat} · {p.term}</small></span>
              <input type="number" defaultValue={p.price} id={`price-${p.id}`} />
              <button className="detailbtn" onClick={() => setPrice(p.id, document.getElementById(`price-${p.id}`).value)}>Simpan</button>
            </div>
          ))}
        </div>
      </main>
      {toast && <div className="toast">{toast}</div>}
    </div>
  );
}
