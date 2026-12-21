"use client";

import { useState, type FormEvent } from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { AlertCircle, Loader2, MailCheck } from "lucide-react";
import {
  authenticateWithEmail,
  formatAuthError,
  signInWithGoogle,
  type AuthMode,
} from "@/features/auth/auth-service";
import { GoogleAuthButton } from "@/features/auth/google-auth-button";
import { trackCompleteRegistration } from "@/lib/analytics/meta-pixel";

function useLoginHandlers(
  mode: AuthMode,
  email: string,
  password: string,
  setError: (v: string | null) => void,
  setInfo: (v: string | null) => void
) {
  const router = useRouter();
  const [submitting, setSubmitting] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);

  async function handleGoogleLogin() {
    setError(null);
    setInfo(null);
    setGoogleLoading(true);
    try {
      await signInWithGoogle();
    } catch (err) {
      setError(formatAuthError(err));
      setGoogleLoading(false);
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setInfo(null);
    setSubmitting(true);
    try {
      const confirmationMsg = await authenticateWithEmail(mode, email, password);
      if (mode === "register") trackCompleteRegistration();
      if (confirmationMsg) setInfo(confirmationMsg);
      else router.replace("/projects");
    } catch (err) {
      setError(formatAuthError(err));
    } finally {
      setSubmitting(false);
    }
  }

  return { submitting, googleLoading, handleGoogleLogin, handleSubmit };
}

export function LoginForm({ initialMode = "login" }: { initialMode?: AuthMode }) {
  const [mode, setMode] = useState<AuthMode>(initialMode);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const { submitting, googleLoading, handleGoogleLogin, handleSubmit } = useLoginHandlers(
    mode, email, password, setError, setInfo
  );
  const busy = submitting || googleLoading;

  return (
    <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-8 shadow-sm">
      <LoginBrandHeader />
      <AuthModeTabs mode={mode} onSelect={(m) => { setMode(m); setError(null); setInfo(null); }} />
      <GoogleAuthButton loading={googleLoading} disabled={busy} onClick={handleGoogleLogin} />
      <LoginFields
        mode={mode} email={email} password={password} error={error} info={info}
        submitting={submitting} disabled={busy}
        onEmail={setEmail} onPassword={setPassword} onSubmit={handleSubmit}
      />
    </div>
  );
}

function LoginBrandHeader() {
  return (
    <div className="mb-6 flex flex-col items-center text-center">
      <div className="h-28 w-28 overflow-hidden rounded-2xl bg-[#1A1918] shadow-sm sm:h-32 sm:w-32">
        <Image
          src="/logo-square.jpg"
          alt="Constructorio"
          width={160}
          height={160}
          priority
          className="h-full w-full object-contain"
        />
      </div>
      <h1 className="sr-only">Constructorio</h1>
      <p className="mt-3 text-xs font-medium text-stone-500">
        Dirección Técnica y Control de Obra
      </p>
    </div>
  );
}

function AuthModeTabs({ mode, onSelect }: { mode: AuthMode; onSelect: (m: AuthMode) => void }) {
  const base = "flex-1 rounded-md py-1.5 text-xs font-medium transition";
  return (
    <div className="mb-5 flex rounded-lg bg-stone-100 p-1">
      <button
        type="button" onClick={() => onSelect("login")}
        className={`${base} ${mode === "login" ? "bg-white text-[#1C1917] shadow-xs" : "text-stone-600"}`}
      >
        Iniciar sesión
      </button>
      <button
        type="button" onClick={() => onSelect("register")}
        className={`${base} ${mode === "register" ? "bg-white text-[#1C1917] shadow-xs" : "text-stone-600"}`}
      >
        Registrarse
      </button>
    </div>
  );
}

function AuthStatusBanner({ error, info }: { error: string | null; info: string | null }) {
  if (error) {
    return (
      <div
        role="alert"
        className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2.5 text-xs text-red-800"
      >
        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
        <span>{error}</span>
      </div>
    );
  }
  if (!info) return null;
  return (
    <div
      role="status"
      className="flex items-start gap-2 rounded-lg border border-orange-200 bg-[#FFF7ED] px-3 py-2.5 text-xs text-[#9A3412]"
    >
      <MailCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#C2410C]" />
      <span>{info}</span>
    </div>
  );
}

interface LoginFieldsProps {
  mode: AuthMode; email: string; password: string; error: string | null;
  info: string | null; submitting: boolean; disabled: boolean;
  onEmail: (v: string) => void; onPassword: (v: string) => void;
  onSubmit: (e: FormEvent<HTMLFormElement>) => void;
}

function LoginFields(p: LoginFieldsProps) {
  return (
    <form onSubmit={p.onSubmit} className="space-y-4">
      <div>
        <label className="mb-1 block text-xs font-medium text-stone-700">Correo electrónico</label>
        <input
          type="email" required value={p.email} onChange={(e) => p.onEmail(e.target.value)}
          placeholder="arquitecto@estudio.com" disabled={p.disabled}
          className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm outline-none focus:border-[#C2410C] disabled:bg-stone-50"
        />
      </div>
      <div>
        <label className="mb-1 block text-xs font-medium text-stone-700">Contraseña</label>
        <input
          type="password" required minLength={6} value={p.password} disabled={p.disabled}
          onChange={(e) => p.onPassword(e.target.value)} placeholder="Mínimo 6 caracteres"
          className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm outline-none focus:border-[#C2410C] disabled:bg-stone-50"
        />
      </div>
      <AuthStatusBanner error={p.error} info={p.info} />
      <button
        type="submit" disabled={p.disabled}
        className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#C2410C] py-2.5 text-sm font-medium text-white transition hover:bg-[#9A3412] disabled:cursor-not-allowed disabled:opacity-60"
      >
        {p.submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
        {p.mode === "login" ? "Ingresar" : "Crear cuenta"}
      </button>
    </form>
  );
}
