// Layar Awal: avatar + nickname, statistik, senjata, tombol Main/Ubah/Keluar.
// Membuka WebSocket untuk menandakan koneksi (dan menerima `kicked` dari tab lain).
import { h, mount } from "../dom.ts";
import { drawAntPreview } from "../render/ant.ts";
import { getStats, type Me } from "../api.ts";
import { WEAPONS } from "../../../shared/weapons.ts";
import { defaultAvatar } from "../../../shared/avatar.ts";

let ws: WebSocket | null = null;

export function renderHome(root: HTMLElement, me: Me, nav: { edit: () => void; logout: () => void }): void {
  const canvas = h("canvas", { class: "preview", width: "200", height: "220" }) as HTMLCanvasElement;
  const ctx = canvas.getContext("2d")!;
  drawAntPreview(ctx, me.avatar ?? defaultAvatar(), me.weapon, canvas.width / 2, canvas.height * 0.45, 140);

  const statLine = h("p", { class: "fine" }, "Memuat statistik…");
  const conn = h("span", { class: "dot dot--off", title: "koneksi" });

  const card = h("div", { class: "card card--wide" },
    h("div", { class: "home-head" }, conn, h("h2", {}, me.nickname ?? "Semut")),
    canvas,
    h("p", {}, "Senjata: ", h("strong", {}, me.weapon ? WEAPONS[me.weapon].name : "-")),
    statLine,
    h("div", { class: "row" },
      h("button", { class: "btn", onclick: () => alert("Lobi menyusul di tahap berikutnya.") }, "Main"),
      h("a", { class: "btn btn--ghost", href: "/latihan.html" }, "Latihan"),
      h("button", { class: "btn btn--ghost", onclick: nav.edit }, "Ubah Karakter"),
      h("button", { class: "btn btn--ghost", onclick: nav.logout }, "Keluar"),
    ),
  );
  mount(root, h("main", { class: "layar" }, card));

  getStats()
    .then(({ stats }) => {
      const s = stats ?? { matches_played: 0, wins: 0, losses: 0 };
      statLine.textContent = `Main ${s.matches_played} · Menang ${s.wins} · Kalah ${s.losses}`;
    })
    .catch(() => (statLine.textContent = "Statistik tidak tersedia."));

  // Koneksi WebSocket (indikator + kicked).
  ws?.close();
  const proto = location.protocol === "https:" ? "wss" : "ws";
  ws = new WebSocket(`${proto}://${location.host}/ws`);
  ws.addEventListener("open", () => conn.className = "dot dot--on");
  ws.addEventListener("close", () => conn.className = "dot dot--off");
  ws.addEventListener("message", (e) => {
    try {
      const m = JSON.parse(e.data);
      if (m.t === "kicked") {
        conn.className = "dot dot--off";
        statLine.textContent = "Sesi dibuka di perangkat/tab lain.";
      }
    } catch {
      /* abaikan */
    }
  });
}
