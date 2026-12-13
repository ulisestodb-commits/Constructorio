import type { AuthError, EmailOtpType } from "@supabase/supabase-js";
import { getSupabaseClient } from "@/lib/supabase";

export type AuthMode = "login" | "register";

export const EMAIL_CONFIRMATION_MESSAGE =
  "Te enviamos un correo de confirmación. Revisá tu bandeja de entrada (o spam) para activar tu cuenta";

const EMAIL_NOT_CONFIRMED_MESSAGE =
  "Tu correo electrónico todavía no está confirmado. Revisá tu bandeja de entrada (o spam) y confirmá tu cuenta antes de iniciar sesión.";

const AUTH_ERROR_BY_CODE: Readonly<Record<string, string>> = {
  email_not_confirmed: EMAIL_NOT_CONFIRMED_MESSAGE,
  invalid_credentials: "Correo electrónico o contraseña incorrectos.",
  user_already_exists: "Ya existe una cuenta registrada con ese correo electrónico.",
  email_exists: "Ya existe una cuenta registrada con ese correo electrónico.",
  weak_password: "La contraseña es demasiado débil. Usá al menos 6 caracteres.",
  over_email_send_rate_limit:
    "Demasiados intentos recientes. Esperá unos minutos antes de volver a intentar.",
  over_request_rate_limit:
    "Demasiados intentos recientes. Esperá unos minutos antes de volver a intentar.",
  access_denied: "Se canceló el inicio de sesión con Google.",
  otp_expired: "El enlace de confirmación venció o ya fue utilizado. Solicitá uno nuevo.",
};

const AUTH_ERROR_PATTERNS: ReadonlyArray<readonly [RegExp, string]> = [
  [/email not confirmed/i, EMAIL_NOT_CONFIRMED_MESSAGE],
  [/invalid login credentials/i, "Correo electrónico o contraseña incorrectos."],
  [/user already registered/i, "Ya existe una cuenta registrada con ese correo electrónico."],
  [/access[_ ]denied/i, "Se canceló el inicio de sesión con Google."],
  [/rate limit/i, "Demasiados intentos recientes. Esperá unos minutos antes de volver a intentar."],
  [/expired|invalid.*code|code verifier/i, "El enlace de acceso venció o es inválido. Intentá iniciar sesión nuevamente."],
];

const VALID_EMAIL_OTP_TYPES: ReadonlySet<EmailOtpType> = new Set<EmailOtpType>([
  "signup",
  "invite",
  "magiclink",
  "recovery",
  "email_change",
  "email",
]);

function isAuthError(err: unknown): err is AuthError {
  return typeof err === "object" && err !== null && "message" in err;
}

function isEmailOtpType(value: string | null): value is EmailOtpType {
  return value !== null && VALID_EMAIL_OTP_TYPES.has(value as EmailOtpType);
}

export function formatAuthError(err: unknown): string {
  const code = isAuthError(err) && typeof err.code === "string" ? err.code.toLowerCase() : "";
  if (code && AUTH_ERROR_BY_CODE[code]) {
    return AUTH_ERROR_BY_CODE[code];
  }
  const message =
    err instanceof Error ? err.message : isAuthError(err) ? String(err.message) : "";
  for (const [pattern, friendly] of AUTH_ERROR_PATTERNS) {
    if (pattern.test(message)) {
      return friendly;
    }
  }
  return "No se pudo completar la autenticación. Verificá tus datos e intentá nuevamente.";
}

export async function signInWithGoogle(): Promise<void> {
  const supabase = getSupabaseClient();
  const { error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: {
      redirectTo: `${window.location.origin}/auth/callback`,
    },
  });
  if (error) {
    throw error;
  }
}

export async function authenticateWithEmail(
  mode: AuthMode,
  email: string,
  password: string
): Promise<string | null> {
  const supabase = getSupabaseClient();
  if (mode === "login") {
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) throw error;
    return null;
  }
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      emailRedirectTo: `${window.location.origin}/auth/callback`,
    },
  });
  if (error) throw error;
  if (data.user && !data.session) {
    return EMAIL_CONFIRMATION_MESSAGE;
  }
  return null;
}

export interface CallbackOutcome {
  ok: boolean;
  errorMessage?: string;
}

function extractCallbackError(searchParams: URLSearchParams, hashParams: URLSearchParams): string | null {
  const rawCode = searchParams.get("error") ?? hashParams.get("error");
  const rawDesc = searchParams.get("error_description") ?? hashParams.get("error_description");
  if (!rawCode && !rawDesc) return null;
  return formatAuthError({ code: rawCode ?? undefined, message: rawDesc ?? rawCode ?? "" });
}

export async function completeAuthCallback(
  search: string,
  hash: string
): Promise<CallbackOutcome> {
  const searchParams = new URLSearchParams(search);
  const hashParams = new URLSearchParams(hash.replace(/^#/, ""));
  const urlError = extractCallbackError(searchParams, hashParams);
  if (urlError) {
    return { ok: false, errorMessage: urlError };
  }

  const supabase = getSupabaseClient();
  const { data: initialData, error: initialError } = await supabase.auth.getSession();
  if (initialData.session) {
    return { ok: true };
  }

  const code = searchParams.get("code");
  if (code) {
    const { data, error } = await supabase.auth.exchangeCodeForSession(code);
    if (error) return { ok: false, errorMessage: formatAuthError(error) };
    if (data.session) return { ok: true };
  }

  const tokenHash = searchParams.get("token_hash");
  const otpType = searchParams.get("type");
  if (tokenHash && isEmailOtpType(otpType)) {
    const { data, error } = await supabase.auth.verifyOtp({ token_hash: tokenHash, type: otpType });
    if (error) return { ok: false, errorMessage: formatAuthError(error) };
    if (data.session) return { ok: true };
  }

  if (initialError) {
    return { ok: false, errorMessage: formatAuthError(initialError) };
  }
  return {
    ok: false,
    errorMessage: "No se encontró una sesión válida. Intentá iniciar sesión nuevamente.",
  };
}
