// Onboarding sekali: nickname → pembuat karakter sederhana → pilih senjata (permanen).
// Juga dipakai untuk "Ubah Karakter" dari layar Awal (mode edit, senjata terkunci).
import { h, mount } from "../dom.ts";
import { drawAntPreview } from "../render/ant.ts";
import { defaultAvatar, AVATAR_COUNTS, type Avatar, type AvatarPart } from "../../../shared/avatar.ts";
import { WEAPONS, WEAPON_IDS, type WeaponId } from "../../../shared/weapons.ts";
import { nicknameAvailable, putProfile, postWeapon, ApiError, type Me } from "../api.ts";

const LABELS: Record<AvatarPart, string> = {
  gender: "Gender", hair: "Rambut", hairColor: "Warna rambut",
  brows: "Alis", eyes: "Mata", mouth: "Mulut", skin: "Warna kulit",
};
const ORDER: AvatarPart[] = ["gender", "hair", "hairColor", "brows", "eyes", "mouth", "skin"];

// ---- Pembuat karakter (dipakai onboarding & edit) ----
function characterEditor(avatar: Avatar, weapon: WeaponId | null): { node: HTMLElement; redraw: () => void } {
  const canvas = h("canvas", { class: "preview", width: "220", height: "240" }) as HTMLCanvasElement;
  const ctx = canvas.getContext("2d")!;
  const redraw = () => {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    drawAntPreview(ctx, avatar, weapon, canvas.width / 2, canvas.height * 0.45, 150);
  };

  const rows = ORDER.map((part) => {
    const count = AVATAR_COUNTS[part];
    const valueLabel = h("span", { class: "pick__val" }, `${avatar[part] + 1}/${count}`);
    const step = (d: number) => {
      avatar[part] = (avatar[part] + d + count) % count;
      valueLabel.textContent = `${avatar[part] + 1}/${count}`;
      redraw();
    };
    return h(
      "div",
      { class: "pick" },
      h("span", { class: "pick__name" }, LABELS[part]),
      h("button", { class: "btn btn--mini", onclick: () => step(-1) }, "◀"),
      valueLabel,
      h("button", { class: "btn btn--mini", onclick: () => step(1) }, "▶"),
    );
  });

  const acak = h("button", {
    class: "btn btn--ghost",
    onclick: () => {
      for (const part of ORDER) avatar[part] = Math.floor(Math.random() * AVATAR_COUNTS[part]);
      node.querySelectorAll<HTMLElement>(".pick__val").forEach((span, i) => {
        const part = ORDER[i]!;
        span.textContent = `${avatar[part] + 1}/${AVATAR_COUNTS[part]}`;
      });
      redraw();
    },
  }, "🎲 Acak");

  const node = h("div", { class: "editor" }, canvas, h("div", { class: "picks" }, ...rows, acak));
  redraw();
  return { node, redraw };
}

// ---- Onboarding penuh ----
export function renderOnboarding(root: HTMLElement, _me: Me, goHome: () => void): void {
  const state = { nickname: "", avatar: defaultAvatar() as Avatar };

  const stepNickname = () => {
    const input = h("input", { class: "input", maxlength: "16", placeholder: "Nickname" }) as HTMLInputElement;
    const status = h("p", { class: "fine" }, "3–16 huruf, angka, atau _");
    const next = h("button", { class: "btn", disabled: "true" }, "Lanjut") as HTMLButtonElement;

    let timer: ReturnType<typeof setTimeout>;
    input.addEventListener("input", () => {
      const n = input.value.trim();
      next.disabled = true;
      clearTimeout(timer);
      if (!/^[A-Za-z0-9_]{3,16}$/.test(n)) {
        status.textContent = "3–16 huruf, angka, atau _";
        status.className = "fine";
        return;
      }
      status.textContent = "Mengecek…";
      timer = setTimeout(async () => {
        try {
          const ok = await nicknameAvailable(n);
          status.textContent = ok ? "✓ Tersedia" : "✗ Sudah dipakai";
          status.className = ok ? "fine ok" : "fine bad";
          next.disabled = !ok;
          if (ok) state.nickname = n;
        } catch {
          status.textContent = "Gagal mengecek.";
        }
      }, 300);
    });
    next.addEventListener("click", stepCharacter);

    mount(
      root,
      h("main", { class: "layar" },
        h("div", { class: "card" },
          h("h2", {}, "Pilih nickname"),
          input, status, next,
        ),
      ),
    );
  };

  const stepCharacter = () => {
    const { node } = characterEditor(state.avatar, null);
    const back = h("button", { class: "btn btn--ghost", onclick: stepNickname }, "Kembali");
    const next = h("button", { class: "btn", onclick: stepWeapon }, "Lanjut ke senjata");
    mount(
      root,
      h("main", { class: "layar" },
        h("div", { class: "card card--wide" },
          h("h2", {}, "Buat karaktermu"),
          node,
          h("div", { class: "row" }, back, next),
        ),
      ),
    );
  };

  const stepWeapon = () => {
    let chosen: WeaponId | null = null;
    const info = h("p", { class: "fine" }, "Pilih satu senjata. Pilihan ini permanen.");
    const confirmBtn = h("button", { class: "btn", disabled: "true" }, "Pilih senjata") as HTMLButtonElement;

    const cards = WEAPON_IDS.map((id) => {
      const w = WEAPONS[id];
      const card = h(
        "button",
        {
          class: "weapon",
          onclick: () => {
            chosen = id;
            root.querySelectorAll(".weapon").forEach((c) => c.classList.remove("weapon--on"));
            card.classList.add("weapon--on");
            confirmBtn.disabled = false;
          },
        },
        h("strong", {}, w.name),
        h("span", { class: "fine" }, `Sudut ${w.angleMin}°–${w.angleMax}°`),
        h("span", { class: "fine" }, `Damage ${w.damageMax}`),
      );
      return card;
    });

    confirmBtn.addEventListener("click", () => {
      if (!chosen) return;
      const w = WEAPONS[chosen];
      const panel = h("div", { class: "confirm" },
        h("p", {}, `Pakai ${w.name} selamanya? Senjata tidak bisa diganti.`),
        h("div", { class: "row" },
          h("button", { class: "btn btn--ghost", onclick: stepWeapon }, "Batal"),
          h("button", {
            class: "btn",
            onclick: async () => {
              try {
                await putProfile(state.nickname, state.avatar);
                await postWeapon(chosen!);
                goHome();
              } catch (e) {
                const msg = e instanceof ApiError ? e.message : "Gagal menyimpan.";
                if (e instanceof ApiError && e.code === "nickname_taken") {
                  alert("Nickname keburu dipakai orang lain, pilih lagi.");
                  stepNickname();
                } else alert(msg);
              }
            },
          }, "Ya, pilih"),
        ),
      );
      mount(root, h("main", { class: "layar" }, h("div", { class: "card" }, h("h2", {}, "Yakin?"), panel)));
    });

    mount(
      root,
      h("main", { class: "layar" },
        h("div", { class: "card card--wide" },
          h("h2", {}, "Pilih senjata"),
          info,
          h("div", { class: "weapons" }, ...cards),
          confirmBtn,
        ),
      ),
    );
  };

  stepNickname();
}

// ---- Edit karakter dari layar Awal (senjata terkunci) ----
export function renderCharacterEdit(root: HTMLElement, me: Me, done: () => void): void {
  const avatar: Avatar = me.avatar ?? defaultAvatar();
  const { node } = characterEditor(avatar, me.weapon);
  const save = h("button", {
    class: "btn",
    onclick: async () => {
      try {
        await putProfile(me.nickname!, avatar);
        done();
      } catch (e) {
        alert(e instanceof ApiError ? e.message : "Gagal menyimpan.");
      }
    },
  }, "Simpan");
  const cancel = h("button", { class: "btn btn--ghost", onclick: done }, "Batal");
  mount(
    root,
    h("main", { class: "layar" },
      h("div", { class: "card card--wide" },
        h("h2", {}, "Ubah Karakter"),
        node,
        h("div", { class: "row" }, cancel, save),
      ),
    ),
  );
}
