import { useEffect, useState } from "react";

const rp = (n) => "Rp" + Number(n).toLocaleString("id-ID");
const STATUS = {
  en: { menunggu_pembayaran: "Awaiting payment", dibayar: "Paid", dikerjakan: "In progress", selesai: "Delivered", batal: "Cancelled" },
  id: { menunggu_pembayaran: "Menunggu pembayaran", dibayar: "Dibayar", dikerjakan: "Dikerjakan", selesai: "Selesai", batal: "Batal" },
};
const L = {
  en: { login: "Log in", signup: "Sign up", name: "Name", email: "Email", pass: "Password (min. 6 characters)",
    wa: "WhatsApp (optional)", have: "Already have an account?", nohave: "No account yet?",
    profile: "Profile", history: "Order history", save: "Save profile", logout: "Log out",
    saved: "Profile saved", noOrders: "No orders yet. Your purchases will show up here.",
    member: "Member since", via: "via" },
  id: { login: "Login", signup: "Daftar", name: "Nama", email: "Email", pass: "Password (min. 6 karakter)",
    wa: "WhatsApp (opsional)", have: "Sudah punya akun?", nohave: "Belum punya akun?",
    profile: "Profil", history: "Riwayat order", save: "Simpan profil", logout: "Keluar",
    saved: "Profil tersimpan", noOrders: "Belum ada order. Pembelianmu akan muncul di sini.",
    member: "Member sejak", via: "via" },
};

export default function Account({ lang, user, setUser, close, toast }) {
  const t = L[lang];
  const [mode, setMode] = useState(user ? "profile" : "login");
  const [form, setForm] = useState({ name: "", email: "", password: "", whatsapp: "" });
  const [orders, setOrders] = useState([]);
  const [busy, setBusy] = useState(false);
  const token = localStorage.getItem("blm-token");
  const headers = { "Content-Type": "application/json", Authorization: `Bearer ${token}` };

  useEffect(() => {
    if (user) fetch("/api/my/orders", { headers }).then((r) => r.json()).then(setOrders).catch(() => {});
  }, [user]);

  const submit = async () => {
    setBusy(true);
    try {
      const r = await fetch(`/api/auth/${mode === "signup" ? "register" : "login"}`, {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(form),
      });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error);
      localStorage.setItem("blm-token", d.token);
      setUser(d.user); setMode("profile");
    } catch (e) { toast(e.message); }
    setBusy(false);
  };

  const saveProfile = async () => {
    const r = await fetch("/api/auth/me", {
      method: "PATCH", headers, body: JSON.stringify({ name: form.name || user.name, whatsapp: form.whatsapp }),
    });
    if (r.ok) { setUser(await r.json()); toast(t.saved); }
  };

  const logout = () => { localStorage.removeItem("blm-token"); setUser(null); close(); };

  return (
    <div className="overlay" onClick={close}>
      <div className="modal account" onClick={(e) => e.stopPropagation()}>
        <button className="xbtn" onClick={close}>×</button>
        <img className="acclogo" src="/logo.png" alt="BoldLime" />
        {!user ? (
          <>
            <h3>{mode === "signup" ? t.signup : t.login}</h3>
            <div className="dform">
              {mode === "signup" && <label>{t.name}<input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></label>}
              <label>{t.email}<input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></label>
              <label>{t.pass}<input type="password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })}
                onKeyDown={(e) => e.key === "Enter" && submit()} /></label>
              {mode === "signup" && <label>{t.wa}<input value={form.whatsapp} onChange={(e) => setForm({ ...form, whatsapp: e.target.value })} placeholder="08xxxxxxxxxx" /></label>}
            </div>
            <button className="buybtn big full" disabled={busy} onClick={submit}>{mode === "signup" ? t.signup : t.login}</button>
            <p className="accswitch">{mode === "signup" ? t.have : t.nohave}{" "}
              <button onClick={() => setMode(mode === "signup" ? "login" : "signup")}>{mode === "signup" ? t.login : t.signup}</button>
            </p>
          </>
        ) : (
          <>
            <h3>{user.name}</h3>
            <p className="meta">{user.email} · {t.member} {String(user.created_at).slice(0, 10)}</p>
            <div className="tabs">
              {[["profile", t.profile], ["history", `${t.history} (${orders.length})`]].map(([k, l]) =>
                <button key={k} className={mode === k ? "tab on" : "tab"} onClick={() => setMode(k)}>{l}</button>)}
            </div>
            {mode === "profile" ? (
              <>
                <div className="dform">
                  <label>{t.name}<input defaultValue={user.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></label>
                  <label>{t.email}<input value={user.email} disabled /></label>
                  <label>WhatsApp<input defaultValue={user.whatsapp || ""} onChange={(e) => setForm({ ...form, whatsapp: e.target.value })} placeholder="08xxxxxxxxxx" /></label>
                </div>
                <button className="buybtn big full" onClick={saveProfile}>{t.save}</button>
                <button className="detailbtn full logout" onClick={logout}>{t.logout}</button>
              </>
            ) : orders.length === 0
              ? <p className="empty">{t.noOrders}</p>
              : <div className="histlist">
                  {orders.map((o) => (
                    <article className="histcard" key={o.id}>
                      <div className="ohead"><b>{o.id}</b>
                        <span className={`pill ${o.status}`}>{STATUS[lang][o.status]}</span>
                        <span className="otime">{o.created_at}</span>
                        <b className="ototal">{rp(o.total)}</b>
                      </div>
                      <ul className="oitems">
                        {o.items.map((i, n) => <li key={n}>{i.name} — {rp(i.price)}</li>)}
                      </ul>
                      <small className="otime">{t.via} {o.channel === "whatsapp" ? "WhatsApp" : "Email"}</small>
                    </article>
                  ))}
                </div>}
          </>
        )}
      </div>
    </div>
  );
}
