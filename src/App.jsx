import { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { T } from "./i18n.js";
import Account from "./Account.jsx";
import Legal from "./Legal.jsx";

const rp = (n) => "Rp" + n.toLocaleString("id-ID");
const PLANS = {
  standar: { name: "Standar", mult: 1, desc: "Fitur sesuai katalog, garansi bug-fix standar." },
  pro: { name: "Pro", mult: 1.5, desc: "Kustomisasi tema, prioritas pengerjaan, garansi 2x lebih lama." },
};
const planPrice = (p, plan) => Math.round((p.price * PLANS[plan].mult) / 5000) * 5000;
const CATS = ["all", "best", "system", "ui", "map", "paket"];

function roundedRectShape(w, h, r) {
  const s = new THREE.Shape(), x = -w / 2, y = -h / 2;
  s.moveTo(x + r, y);
  s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r);
  s.lineTo(x + w, y + h - r); s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  s.lineTo(x + r, y + h); s.quadraticCurveTo(x, y + h, x, y + h - r);
  s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y);
  return s;
}
function slab(w, d, h, r) {
  const geo = new THREE.ExtrudeGeometry(roundedRectShape(w, d, r),
    { depth: h, bevelEnabled: true, bevelThickness: 0.07, bevelSize: 0.07, bevelSegments: 3, curveSegments: 10 });
  geo.rotateX(-Math.PI / 2);
  return geo;
}
function capTexture(p) {
  const tex = new THREE.TextureLoader().load(`/cap/${p.id}.png`);
  tex.anisotropy = 8;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function Keyboard3D({ products }) {
  const ref = useRef(null);
  useEffect(() => {
    if (!products.length || !ref.current) return;
    const mount = ref.current;
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(32, 2.4, 0.1, 100);
    camera.position.set(0, 8.4, 12.6); camera.lookAt(0, -0.2, 0);
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    mount.appendChild(renderer.domElement);
    scene.add(new THREE.AmbientLight(0xffffff, 0.85));
    const key = new THREE.DirectionalLight(0xffffff, 2.4);
    key.position.set(5, 10, 7); key.castShadow = true;
    key.shadow.mapSize.set(2048, 2048);
    key.shadow.camera.left = -9; key.shadow.camera.right = 9;
    key.shadow.camera.top = 7; key.shadow.camera.bottom = -7;
    key.shadow.bias = -0.0004;
    scene.add(key);
    const rim = new THREE.DirectionalLight(0x8fb0ff, 1.1);
    rim.position.set(-8, 5, -7); scene.add(rim);
    const under = new THREE.PointLight(0xb5f13d, 14, 24);
    under.position.set(0, 1.6, 5.5); scene.add(under);

    const group = new THREE.Group(); scene.add(group);
    const plate = new THREE.Mesh(slab(12.1, 4.9, 0.42, 0.55),
      new THREE.MeshStandardMaterial({ color: 0x151518, roughness: 0.38, metalness: 0.45 }));
    plate.position.y = -0.1; plate.receiveShadow = true; group.add(plate);
    const plateTop = new THREE.Mesh(slab(11.7, 4.5, 0.1, 0.45),
      new THREE.MeshStandardMaterial({ color: 0x1b1b1f, roughness: 0.5, metalness: 0.3 }));
    plateTop.position.y = 0.3; plateTop.receiveShadow = true; group.add(plateTop);

    const capGeo = slab(1.44, 1.44, 0.52, 0.3);
    const capMat = new THREE.MeshStandardMaterial({ color: 0x1e1e23, roughness: 0.42, metalness: 0.25 });
    const caps = products.slice(0, 14).map((p, i) => {
      const holder = new THREE.Group();
      const cap = new THREE.Mesh(capGeo, capMat);
      cap.castShadow = true; cap.receiveShadow = true;
      holder.add(cap);
      const top = new THREE.Mesh(
        new THREE.PlaneGeometry(1.34, 1.34),
        new THREE.MeshBasicMaterial({ map: capTexture(p), transparent: true, toneMapped: false })
      );
      top.rotation.x = -Math.PI / 2; top.position.y = 0.675;
      holder.add(top);
      holder.position.set(-4.98 + (i % 7) * 1.66, 0.42, -0.98 + Math.floor(i / 7) * 1.96);
      holder.userData = { baseY: 0.42, phase: i * 0.45, press: 0, target: 0 };
      group.add(holder); return holder;
    });

    let mx = 0, my = 0, tx = 0, ty = 0;
    const onMove = (e) => { mx = (e.clientX / innerWidth - 0.5) * 2; my = (e.clientY / innerHeight - 0.5) * 2; };
    addEventListener("pointermove", onMove);
    const ray = new THREE.Raycaster(), pointer = new THREE.Vector2(-2, -2);
    const onHover = (e) => {
      const r = renderer.domElement.getBoundingClientRect();
      pointer.x = ((e.clientX - r.left) / r.width) * 2 - 1;
      pointer.y = -((e.clientY - r.top) / r.height) * 2 + 1;
    };
    renderer.domElement.addEventListener("pointermove", onHover);
    renderer.domElement.addEventListener("pointerleave", () => pointer.set(-2, -2));
    const resize = () => {
      const w = mount.clientWidth || 760, h = Math.max(240, Math.min(380, w * 0.44));
      renderer.setSize(w, h); camera.aspect = w / h; camera.updateProjectionMatrix();
    };
    addEventListener("resize", resize); resize();
    let raf; const start = performance.now();
    const tick = (now) => {
      raf = requestAnimationFrame(tick);
      const t = (now - start) / 1000;
      tx += (mx - tx) * 0.045; ty += (my - ty) * 0.045;
      group.rotation.y = tx * 0.15; group.rotation.x = 0.05 + ty * 0.06;
      group.position.y = Math.sin(t * 0.9) * 0.08;
      ray.setFromCamera(pointer, camera);
      const hit = ray.intersectObjects(caps, true)[0];
      caps.forEach((cap) => {
        let node = hit?.object;
        while (node && !caps.includes(node)) node = node.parent;
        cap.userData.target = node === cap ? 1 : 0;
        cap.userData.press += (cap.userData.target - cap.userData.press) * 0.22;
        cap.position.y = cap.userData.baseY + Math.sin(t * 1.6 + cap.userData.phase) * 0.02 - cap.userData.press * 0.16;
      });
      renderer.render(scene, camera);
    };
    raf = requestAnimationFrame(tick);
    return () => { cancelAnimationFrame(raf); removeEventListener("pointermove", onMove);
      removeEventListener("resize", resize); renderer.dispose(); mount.innerHTML = ""; };
  }, [products]);
  return <div id="kb3d" ref={ref} aria-hidden="true" />;
}

export default function App() {
  const [products, setProducts] = useState([]);
  const [cat, setCat] = useState("all");
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState("best");
  const [detail, setDetail] = useState(null);
  const [plan, setPlan] = useState("standar");
  const [tab, setTab] = useState("isi");
  const [cart, setCart] = useState(() => {
    try { return JSON.parse(localStorage.getItem("blm-cart") || "[]"); } catch { return []; }
  });
  const [drawer, setDrawer] = useState(false);
  const [toast, setToast] = useState("");
  const [form, setForm] = useState({ name: "", email: "", whatsapp: "", channel: "email", game: "", note: "" });
  const [order, setOrder] = useState(null);
  const [user, setUser] = useState(null);
  const [account, setAccount] = useState(false);
  const legalPage = ["/privacy", "/terms", "/refund"].find((x) => location.pathname.startsWith(x))?.slice(1);
  const [busy, setBusy] = useState(false);
  const [lang, setLang] = useState(() => localStorage.getItem("blm-lang") || "en");
  const t = T[lang];
  const switchLang = (l) => { setLang(l); localStorage.setItem("blm-lang", l); };
  const pname = (p) => (lang === "en" ? p.name_en || p.name : p.name);
  const pdesc = (p) => (lang === "en" ? p.desc_en || p.desc : p.desc);
  const pterm = (p) => t.term[p.term] || p.term;

  useEffect(() => {
    const tk = localStorage.getItem("blm-token");
    if (tk) fetch("/api/auth/me", { headers: { Authorization: `Bearer ${tk}` } })
      .then((r) => (r.ok ? r.json() : null)).then(setUser).catch(() => {});
  }, []);
  useEffect(() => { fetch("/api/products").then((r) => r.json()).then(setProducts).catch(() => {}); }, []);
  useEffect(() => { localStorage.setItem("blm-cart", JSON.stringify(cart)); }, [cart]);
  useEffect(() => {
    const onKey = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") { e.preventDefault(); document.getElementById("search")?.focus(); }
      if (e.key === "Escape") { setDetail(null); setDrawer(false); }
    };
    addEventListener("keydown", onKey); return () => removeEventListener("keydown", onKey);
  }, []);

  const showToast = (m) => { setToast(m); setTimeout(() => setToast(""), 2600); };
  const list = useMemo(() => {
    let l = products.filter((p) =>
      (cat === "all" || (cat === "best" ? p.best : p.cat === cat)) &&
      (!query || (p.name + " " + p.desc).toLowerCase().includes(query)));
    if (sort === "low") l = [...l].sort((a, b) => a.price - b.price);
    if (sort === "high") l = [...l].sort((a, b) => b.price - a.price);
    if (sort === "best") l = [...l].sort((a, b) => (b.best || 0) - (a.best || 0));
    return l;
  }, [products, cat, query, sort]);

  const cartItems = cart.map((x) => {
    const p = products.find((q) => q.id === x.id);
    return p ? { ...p, plan: "standar", final: p.price } : null;
  }).filter(Boolean);
  const total = cartItems.reduce((s, i) => s + i.final, 0);

  const buy = (p, pl = "standar") => {
    if (!cart.some((x) => x.id === p.id && x.plan === pl)) {
      setCart([...cart, { id: p.id, plan: pl }]);
      showToast(t.toastCart(pname(p)));
    }
    setDetail(null); setDrawer(true);
  };

  const checkout = async () => {
    if (!form.name.trim() && !user) return showToast(t.toastName);
    if (form.channel === "email" && !form.email.trim()) return showToast(t.toastEmail);
    if (form.channel === "whatsapp" && !form.whatsapp.trim()) return showToast(t.toastWa);
    setBusy(true);
    try {
      const r = await fetch("/api/orders", {
        method: "POST", headers: { "Content-Type": "application/json", ...(localStorage.getItem("blm-token") ? { Authorization: `Bearer ${localStorage.getItem("blm-token")}` } : {}) },
        body: JSON.stringify({ ...form, name: form.name || user?.name || "", email: form.email || user?.email || "", whatsapp: form.whatsapp || user?.whatsapp || "", items: cart }),
      });
      const data = await r.json();
      if (!r.ok) throw new Error(data.error || t.toastFail);
      setOrder(data); setCart([]);
    } catch (e) { showToast(e.message); }
    setBusy(false);
  };

  const related = detail ? products.filter((p) => p.cat === detail.cat && p.id !== detail.id).slice(0, 3) : [];

  return (
    <>
      <header>
        <div className="wrap hrow">
          <a className="brand" href="/"><img className="logo" src="/logo.png" alt="BoldLime" />BoldLime <em>Market</em></a>
          <nav>{t.nav.map((n, i) =>
            <a key={n} className={i === 0 ? "on" : ""} href={i === 1 ? "#katalog" : i === 2 ? "#cara" : i === 3 ? "#faq" : "#"}>{n}</a>)}</nav>
          <div className="langsw">
            {["en", "id"].map((l) => (
              <button key={l} className={lang === l ? "on" : ""} onClick={() => switchLang(l)}>{l.toUpperCase()}</button>
            ))}
          </div>
          <button className="cartbtn" onClick={() => setAccount(true)}>
            {user ? user.name.split(" ")[0] : lang === "en" ? "Log in" : "Login"}
          </button>
          <button className="cartbtn" onClick={() => setDrawer(true)}>
            {t.cart} <span className="n">{cart.length}</span>
          </button>
        </div>
      </header>

      {legalPage ? <Legal page={legalPage} lang={lang} /> : <>
      <main className="wrap">
        <section className="hero">
          <Keyboard3D products={products} />
          <h1>{t.hero1}<br />{t.hero2}</h1>
          <p>{t.heroP}</p>
          <div className="searchbox">
            <input id="search" placeholder={t.search}
              value={query} onChange={(e) => setQuery(e.target.value.toLowerCase())} />
            <kbd>Ctrl K</kbd>
          </div>
          <div className="chips">
            {["inventory", "shop", "ui", "map", "full game"].map((q) =>
              <button key={q} onClick={() => { setQuery(q); document.getElementById("katalog")?.scrollIntoView({ behavior: "smooth" }); }}>{q}</button>)}
          </div>
        </section>

        <section id="katalog" className="catalog">
          <aside className="rail">
            <h3>{t.category}</h3>
            {CATS.map((cid) => { const c = { id: cid }; return (
              <button key={c.id} className={cat === c.id ? "cat on" : "cat"} onClick={() => setCat(c.id)}>
                {t.cats[c.id]}<span>{c.id === "all" ? products.length : c.id === "best" ? products.filter((p) => p.best).length : products.filter((p) => p.cat === c.id).length}</span>
              </button>
            ); })}
          </aside>

          <div className="gridcol">
            <div className="gridhead">
              <h2>{query ? `${t.results} “${query}”` : t.cats[cat]} <span>· {list.length} {t.features}</span></h2>
              <div className="sortwrap">
                {[["best", t.sort.best], ["low", t.sort.low], ["high", t.sort.high]].map(([v, l]) =>
                  <button key={v} className={sort === v ? "sort on" : "sort"} onClick={() => setSort(v)}>{l}</button>)}
              </div>
            </div>
            {products.length === 0 ? <div className="empty">{t.loading}</div> : list.length === 0
              ? <div className="empty">{t.empty}<br />{t.empty2}</div>
              : <div className="cards">
                  {list.map((p) => (
                    <article className="card" key={p.id}>
                      {p.badge && <span className="badge">{t.badge[p.badge] || p.badge}</span>}
                      <img src={p.image} alt={pname(p)} loading="lazy" />
                      <h4>{pname(p)}</h4>
                      <div className="descrow">
                        <p>{pdesc(p)}</p>
                        <button className="detailbtn" onClick={() => { setDetail(p); setPlan("standar"); setTab("isi"); }}>{t.detail}</button>
                      </div>
                      <div className="foot">
                        <span className="price">{rp(p.price)}<small>{t.finalPrice} · {pterm(p)}</small></span>
                        <button className="buybtn" onClick={() => buy(p)}>Buy</button>
                      </div>
                    </article>
                  ))}
                </div>}
          </div>

          <aside className="rail right">
            <h3>{t.bestSeller}</h3>
            {products.filter((p) => p.best).slice(0, 4).map((p) => (
              <button key={p.id} className="bestrow" onClick={() => { setDetail(p); setPlan("standar"); }}>
                <img src={p.image} alt="" /><span>{pname(p)}<small>{rp(p.price)}</small></span>
              </button>
            ))}
            <div className="shortcut"><h3>{t.shortcut}</h3><p><kbd>Ctrl K</kbd> {t.searchKey} · <kbd>Esc</kbd> {t.closeKey}</p></div>
          </aside>
        </section>

        <section id="cara" className="steps">
          <h2>{t.howTitle}</h2>
          <div className="stepgrid">
            {t.steps.map(([n, t, d]) => <div className="step" key={n}><b>{n}</b><h4>{t}</h4><p>{d}</p></div>)}
          </div>
        </section>

        <section id="faq" className="faq">
          <h2>{t.faqTitle}</h2>
          {t.faq.map(([q, a]) => <details key={q}><summary>{q}</summary><p>{a}</p></details>)}
        </section>
      </main>

      </>}
      <footer><div className="wrap">
        <img className="logo" src="/logo.png" alt="BoldLime" /><b>BoldLime Market</b><span>{t.footer}</span>
        <nav className="footnav">
          <a href="/privacy">{lang === "en" ? "Privacy Policy" : "Kebijakan Privasi"}</a>
          <a href="/terms">{lang === "en" ? "Terms of Service" : "Syarat & Ketentuan"}</a>
          <a href="/refund">{lang === "en" ? "Refund Policy" : "Kebijakan Refund"}</a>
          <a href="/admin">Admin</a>
          <a href="https://wa.me/6283178438779" target="_blank" rel="noreferrer">{t.help}</a>
        </nav>
      </div></footer>

      {detail && (
        <div className="overlay" onClick={() => setDetail(null)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <button className="xbtn" onClick={() => setDetail(null)}>×</button>
            <img className="mimg" src={detail.image} alt={pname(detail)} />
            <h3>{pname(detail)}</h3>
            <div className="meta">{t.cats[detail.cat]} · Roblox · {pterm(detail)}{detail.badge ? " · " + (t.badge[detail.badge] || detail.badge) : ""}</div>
            <p className="mdesc">{pdesc(detail)}</p>
            <div className="specs">
              <div className="spec"><span>{t.estimate}</span><b>{detail.cat === "paket" ? t.estScope : detail.price >= 300000 ? t.est35 : t.est13}</b></div>
              <div className="spec"><span>{t.install}</span><b>Email / WhatsApp</b></div>
              <div className="spec"><span>{t.ownership}</span><b>{t.own100}</b></div>
              <div className="spec"><span>{t.delivery}</span><b>Email / WhatsApp</b></div>
            </div>
            <div className="tabs">
              {[["isi", t.tabs.isi], ["pasang", t.tabs.pasang], ["garansi", t.tabs.garansi]].map(([k, l]) =>
                <button key={k} className={tab === k ? "tab on" : "tab"} onClick={() => setTab(k)}>{l}</button>)}
            </div>
            {tab === "isi" && <ul>{(lang === "en" ? detail.feat_en : detail.feat).map((f) => <li key={f}>{f}</li>)}</ul>}
            {tab === "pasang" && <ul>{t.installSteps.map((f) => <li key={f}>{f}</li>)}</ul>}
            {tab === "garansi" && <ul>{t.warranty.map((f) => <li key={f}>{f}</li>)}</ul>}
            {related.length > 0 && <>
              <h4 className="relh">{t.related}</h4>
              <div className="rel">{related.map((r) => (
                <button key={r.id} className="relcard" onClick={() => { setDetail(r); setPlan("standar"); }}>
                  <img src={r.image} alt="" /><h6>{pname(r)}</h6><span>{rp(r.price)}</span>
                </button>))}</div>
            </>}
            <ul className="trust">
              {t.trust.map((x) => <li key={x}>{x}</li>)}
            </ul>
            <div className="mfoot">
              <span className="price"><small>{t.finalPrice} · {pterm(detail)}</small>{rp(detail.price)}</span>
              <button className="buybtn big" onClick={() => buy(detail)}>Buy</button>
            </div>
          </div>
        </div>
      )}

      {drawer && (
        <div className="overlay" onClick={() => setDrawer(false)}>
          <aside className="drawer" onClick={(e) => e.stopPropagation()}>
            <div className="dhead"><h3>{t.cartTitle}</h3><button className="xbtn" onClick={() => setDrawer(false)}>×</button></div>
            {order ? (
              <div className="orderok">
                <h4>Order {order.id} {t.orderReceived}</h4>
                <p>{t.orderText(rp(order.total), form.channel)}</p>
                <button className="buybtn big" onClick={() => { setOrder(null); setDrawer(false); }}>{t.backShop}</button>
              </div>
            ) : <>
              {cartItems.length === 0
                ? <p className="empty">{t.cartEmpty}</p>
                : cartItems.map((i) => (
                  <div className="ditem" key={i.id + i.plan}>
                    <img src={i.image} alt="" />
                    <div><h5>{pname(i)}</h5><div className="p">{rp(i.final)} <span>· {t.finalPrice} · {pterm(i)}</span></div></div>
                    <button className="rm" onClick={() => setCart(cart.filter((x) => !(x.id === i.id && x.plan === i.plan)))}>×</button>
                  </div>
                ))}
              <div className="dform">
                <label>{t.yourName}<input autoComplete="name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder={t.namePh} /></label>
                <label>{t.sendVia}
                  <div className="channel">
                    {[["email", "Email"], ["whatsapp", "WhatsApp"]].map(([v, l]) =>
                      <button type="button" key={v} className={form.channel === v ? "chan on" : "chan"} onClick={() => setForm({ ...form, channel: v })}>{l}</button>)}
                  </div>
                </label>
                {form.channel === "email"
                  ? <label>{t.emailLabel}<input type="email" autoComplete="email" inputMode="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} placeholder="email@kamu.com" /></label>
                  : <label>{t.waLabel}<input autoComplete="tel" inputMode="tel" value={form.whatsapp} onChange={(e) => setForm({ ...form, whatsapp: e.target.value })} placeholder="08xxxxxxxxxx" /></label>}
                <label>{t.gameLabel}<input value={form.game} onChange={(e) => setForm({ ...form, game: e.target.value })} placeholder="roblox.com/games/…" /></label>
                <label>{t.noteLabel}<textarea rows="2" value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} placeholder={t.notePh} /></label>
              </div>
              <div className="summary">
                <span>{t.summary} · {cartItems.length} {t.items}</span>
                <span>{t.deliveryFree}</span>
              </div>
              <div className="dtotal"><span>{t.totalFinal}</span><b>{rp(total)}</b></div>
              <p className="dnote">{t.cartNote}</p>
              <button className="detailbtn full" onClick={() => setDrawer(false)}>{t.continueShop}</button>
              <button className="buybtn big full" disabled={!cartItems.length || busy} onClick={checkout}>
                {busy ? t.sending : t.checkout}
              </button>
            </>}
          </aside>
        </div>
      )}

      {account && <Account lang={lang} user={user} setUser={setUser} close={() => setAccount(false)} toast={showToast} />}
      {toast && <div className="toast">{toast}</div>}
    </>
  );
}
