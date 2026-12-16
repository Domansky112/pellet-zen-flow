// Tryb podglądu („zaloguj jako"): zapamiętujemy sesję administratora w przeglądarce,
// żeby po wejściu na konto pracownika można było wrócić jednym kliknięciem.

const KEY = "impersonation_admin_session";

export type ImpersonationState = {
  admin_email: string;
  admin_refresh_token: string;
  admin_access_token: string;
  target_email: string;
};

export function saveImpersonation(state: ImpersonationState) {
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
  } catch {
    /* brak dostępu do localStorage — pomijamy */
  }
}

export function getImpersonation(): ImpersonationState | null {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    const p = JSON.parse(raw) as ImpersonationState;
    if (!p?.admin_refresh_token || !p?.admin_access_token) return null;
    return p;
  } catch {
    return null;
  }
}

export function clearImpersonation() {
  try {
    localStorage.removeItem(KEY);
  } catch {
    /* ignore */
  }
}

/** Przełącza przeglądarkę na konto wskazane przez administratora, zapamiętując jego sesję do powrotu. */
export async function switchToImpersonatedSession(res: { email: string; token_hash: string }) {
  const { supabase } = await import("@/integrations/supabase/client");
  const { data: cur } = await supabase.auth.getSession();
  if (cur.session?.refresh_token && cur.session?.access_token) {
    saveImpersonation({
      admin_email: cur.session.user?.email ?? "administrator",
      admin_access_token: cur.session.access_token,
      admin_refresh_token: cur.session.refresh_token,
      target_email: res.email,
    });
  }
  await supabase.auth.signOut({ scope: "local" });
  const { error } = await supabase.auth.verifyOtp({ type: "magiclink", token_hash: res.token_hash });
  if (error) throw new Error(error.message);
}
