// Router client Tahap 1: tentukan layar dari /api/me + hash.
import { getMe, logout } from "./api.ts";
import { renderLogin } from "./screens/login.ts";
import { renderOnboarding, renderCharacterEdit } from "./screens/onboarding.ts";
import { renderHome } from "./screens/home.ts";

const root = document.getElementById("app");
if (!root) throw new Error("#app tidak ditemukan");

async function route(): Promise<void> {
  const r = root as HTMLElement;
  let me;
  try {
    me = await getMe();
  } catch {
    r.textContent = "Gagal menghubungi server.";
    return;
  }

  if (!me) return renderLogin(r);

  if (me.needsOnboarding || location.hash === "#onboarding") {
    return renderOnboarding(r, me, reload);
  }

  renderHome(r, me, {
    edit: () => renderCharacterEdit(r, me!, reload),
    logout: async () => {
      await logout();
      reload();
    },
  });
}

function reload(): void {
  if (location.hash) history.replaceState(null, "", location.pathname);
  void route();
}

void route();
