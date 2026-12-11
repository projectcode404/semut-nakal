// Layar Login: satu tombol Masuk dengan Google + tautan kebijakan.
// Di localhost ditampilkan juga login dev (butuh AUTH_DEV_LOGIN=1 di server).
import { h, mount } from "../dom.ts";

export function renderLogin(root: HTMLElement): void {
  const card = h(
    "div",
    { class: "card" },
    h("h1", {}, "Semut Nakal 🐜"),
    h("p", { class: "sub" }, "Artillery semut, giliran demi giliran. Masuk dulu untuk bermain."),
    h("a", { class: "btn btn--google", href: "/auth/google" }, "Masuk dengan Google"),
    h("a", { class: "btn btn--ghost", href: "/latihan.html" }, "Coba latihan (tanpa login)"),
    h(
      "p",
      { class: "fine" },
      h("a", { href: "/privacy.html" }, "Kebijakan Privasi"),
      " · ",
      h("a", { href: "/terms.html" }, "Ketentuan"),
    ),
  );

  if (location.hostname === "localhost" || location.hostname === "127.0.0.1") {
    const input = h("input", { class: "input", placeholder: "nick dev", value: "Tester1" });
    const go = h("button", {
      class: "btn btn--ghost",
      onclick: () => {
        const n = (input as HTMLInputElement).value.trim();
        location.href = `/auth/dev?nick=${encodeURIComponent(n)}`;
      },
    }, "Login dev");
    card.append(h("div", { class: "dev" }, h("span", { class: "fine" }, "Dev:"), input, go));
  }

  mount(root, h("main", { class: "layar" }, card));
}
