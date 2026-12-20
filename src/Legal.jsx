const PAGES = {
  privacy: {
    en: { title: "Privacy Policy", body: [
      ["What we collect", "Your name, email, WhatsApp number (if you choose WhatsApp delivery), game link, and order history. Passwords are stored hashed, never in plain text."],
      ["Why", "To process your order, deliver your product, verify payment manually, and show your order history when you log in."],
      ["Sharing", "We do not sell your data. Order notifications go to our private Discord channel for admin checking only."],
      ["Your rights", "Ask us anytime via WhatsApp or email to see, correct, or delete your account data."],
    ]},
    id: { title: "Kebijakan Privasi", body: [
      ["Data yang kami kumpulkan", "Nama, email, nomor WhatsApp (bila memilih pengiriman WhatsApp), link game, dan riwayat order. Password disimpan ter-hash, tidak pernah polos."],
      ["Tujuan", "Memproses order, mengirim produk, verifikasi pembayaran manual, dan menampilkan riwayat order saat kamu login."],
      ["Berbagi data", "Kami tidak menjual datamu. Notifikasi order masuk ke channel Discord privat kami hanya untuk pengecekan admin."],
      ["Hak kamu", "Hubungi kami via WhatsApp atau email kapan pun untuk melihat, memperbaiki, atau menghapus data akunmu."],
    ]},
  },
  terms: {
    en: { title: "Terms of Service", body: [
      ["Prices", "All catalog prices are final prices. The total at checkout is what you pay."],
      ["Payment", "Payment is verified manually by admin. Your order status shows progress: awaiting payment, paid, in progress, delivered."],
      ["Delivery", "After payment is confirmed, the product is sent directly to your chosen email or WhatsApp with an installation guide."],
      ["License", "You own the delivered code for your game. Reselling or redistributing the raw product as-is is not allowed."],
      ["Warranty", "Bugs in our code are fixed free during the warranty period stated on the product page."],
    ]},
    id: { title: "Syarat & Ketentuan", body: [
      ["Harga", "Semua harga katalog adalah harga final. Total saat checkout adalah yang kamu bayar."],
      ["Pembayaran", "Pembayaran diverifikasi manual oleh admin. Status order menunjukkan progres: menunggu pembayaran, dibayar, dikerjakan, selesai."],
      ["Pengiriman", "Setelah pembayaran terkonfirmasi, produk dikirim langsung ke email atau WhatsApp pilihanmu beserta panduan pasang."],
      ["Lisensi", "Kode yang dikirim jadi milikmu untuk gamemu. Menjual ulang atau menyebar produk mentah apa adanya tidak diperbolehkan."],
      ["Garansi", "Bug dari kode kami diperbaiki gratis selama masa garansi yang tertera di halaman produk."],
    ]},
  },
  refund: {
    en: { title: "Refund Policy", body: [
      ["Not delivered", "If your product is not delivered after payment confirmation, you get a full refund."],
      ["Not as described", "If the delivered product materially differs from its catalog description and we cannot fix it, you get a refund."],
      ["Change of mind", "Digital products that have been delivered cannot be refunded for change of mind, since the files cannot be returned."],
      ["How", "Contact admin via WhatsApp with your order ID. Approved refunds are sent back to the original payment method."],
    ]},
    id: { title: "Kebijakan Refund", body: [
      ["Tidak terkirim", "Bila produk tidak terkirim setelah pembayaran terkonfirmasi, uang kembali penuh."],
      ["Tidak sesuai deskripsi", "Bila produk yang dikirim berbeda material dari deskripsi katalog dan tidak bisa kami perbaiki, kamu dapat refund."],
      ["Berubah pikiran", "Produk digital yang sudah terkirim tidak bisa di-refund karena berubah pikiran, sebab file tidak bisa dikembalikan."],
      ["Caranya", "Hubungi admin via WhatsApp dengan ID order kamu. Refund yang disetujui dikembalikan ke metode pembayaran asal."],
    ]},
  },
};

export default function Legal({ page, lang }) {
  const p = PAGES[page]?.[lang] || PAGES.privacy.en;
  return (
    <main className="wrap legal">
      <a className="backlink" href="/">← BoldLime Market</a>
      <h1>{p.title}</h1>
      {p.body.map(([h, b]) => (
        <section key={h}><h2>{h}</h2><p>{b}</p></section>
      ))}
    </main>
  );
}
