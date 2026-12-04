"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Building2, Loader2 } from "lucide-react";
import { getSupabaseClient } from "@/lib/supabase";

type AuthMode = "login" | "register";

export function LoginForm() {
  const router = useRouter();
  const [mode, setMode] = useState<AuthMode>("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setInfo(null);
    setSubmitting(true);
    try {
      const msg = await authenticateUser(mode, email, password);
      if (msg) setInfo(msg);
      else router.replace("/projects");
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo autenticar.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-8 shadow-sm">
      <LoginBrandHeader />
      <AuthModeTabs mode={mode} onSelect={setMode} />
      <LoginFields
        mode={mode} email={email} password={password} error={error} info={info}
        submitting={submitting} onEmail={setEmail} onPassword={setPassword} onSubmit={handleSubmit}
      />
    </div>
  );
}

async function authenticateUser(
  mode: AuthMode, email: string, password: string
): Promise<string | null> {
  const supabase = getSupabaseClient();
  if (mode === "login") {
    const res = await supabase.auth.signInWithPassword({ email, password });
    if (res.error) throw res.error;
    return null;
  }
  const res = await supabase.auth.signUp({ email, password });
  if (res.error) throw res.error;
  return res.data.session ? null : "Cuenta creada. Revisá tu correo para confirmar el acceso.";
}

function LoginBrandHeader() {
  return (
    <div className="mb-6 flex items-center gap-3">
      <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-[#16273E] text-white">
        <Building2 className="h-5 w-5" />
      </div>
      <div>
        <h1 className="text-xl font-semibold text-[#16273E]">Constructorio</h1>
        <p className="text-xs text-slate-500">Dirección Técnica y Control de Obra</p>
      </div>
    </div>
  );
}

function AuthModeTabs({ mode, onSelect }: { mode: AuthMode; onSelect: (m: AuthMode) => void }) {
  const base = "flex-1 rounded-md py-1.5 text-xs font-medium transition";
  return (
    <div className="mb-5 flex rounded-lg bg-slate-100 p-1">
      <button
        type="button" onClick={() => onSelect("login")}
        className={`${base} ${mode === "login" ? "bg-white text-[#16273E] shadow-xs" : "text-slate-600"}`}
      >
        Iniciar sesión
      </button>
      <button
        type="button" onClick={() => onSelect("register")}
        className={`${base} ${mode === "register" ? "bg-white text-[#16273E] shadow-xs" : "text-slate-600"}`}
      >
        Registrarse
      </button>
    </div>
  );
}

interface LoginFieldsProps {
  mode: AuthMode; email: string; password: string; error: string | null;
  info: string | null; submitting: boolean;
  onEmail: (v: string) => void; onPassword: (v: string) => void;
  onSubmit: (e: FormEvent<HTMLFormElement>) => void;
}

function LoginFields(p: LoginFieldsProps) {
  return (
    <form onSubmit={p.onSubmit} className="space-y-4">
      <div>
        <label className="mb-1 block text-xs font-medium text-slate-700">Correo electrónico</label>
        <input
          type="email" required value={p.email} onChange={(e) => p.onEmail(e.target.value)}
          placeholder="arquitecto@estudio.com"
          className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-[#218C90]"
        />
      </div>
      <div>
        <label className="mb-1 block text-xs font-medium text-slate-700">Contraseña</label>
        <input
          type="password" required minLength={6} value={p.password}
          onChange={(e) => p.onPassword(e.target.value)} placeholder="Mínimo 6 caracteres"
          className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-[#218C90]"
        />
      </div>
      {p.error ? <p className="rounded-md bg-red-50 px-3 py-2 text-xs text-red-700">{p.error}</p> : null}
      {p.info ? <p className="rounded-md bg-teal-50 px-3 py-2 text-xs text-[#218C90]">{p.info}</p> : null}
      <button
        type="submit" disabled={p.submitting}
        className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#218C90] py-2.5 text-sm font-medium text-white transition hover:bg-[#1b7477] disabled:opacity-60"
      >
        {p.submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
        {p.mode === "login" ? "Ingresar" : "Crear cuenta"}
      </button>
    </form>
  );
}
