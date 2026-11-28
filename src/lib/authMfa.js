import { mesaApi } from "@/lib/client";

export async function loginWithMfa(email, password) {
  return mesaApi.auth.loginWithEmailPassword(email, password);
}

export async function loginWithGoogle() {
  return mesaApi.auth.loginWithProvider("google");
}
