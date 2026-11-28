import { mesaApi } from "@/lib/client";

export const resumeMfa = async () => null;
export const loadSignInOptions = async () => ({ auth_config: { mfa_policy: "optional", providers: [] } });
export const signInWithProvider = async (provider) => mesaApi.auth.loginWithProvider(provider);
export const signInToManageMfa = async () => { throw new Error("Autenticação em duas etapas ainda não está habilitada."); };
export const mfaSession = () => { throw new Error("Autenticação em duas etapas ainda não está habilitada."); };
export const finishSignIn = (_token, returnTo) => { window.location.href = returnTo || "/painel"; };
export const continueMfa = async () => { throw new Error("Autenticação em duas etapas ainda não está habilitada."); };
