"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertCircle, Loader2 } from "lucide-react";
import { completeAuthCallback, formatAuthError } from "@/features/auth/auth-service";
import { isSupabaseConfigured } from "@/lib/supabase";

export default function AuthCallbackPage() {
  const router = useRouter();
  const hasProcessedRef = useRef(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    if (hasProcessedRef.current) return;
    hasProcessedRef.current = true;
    if (!isSupabaseConfigured()) {
      queueMicrotask(() => setErrorMessage("Falta configurar las credenciales de autenticación."));
      return;
    }
    void completeAuthCallback(window.location.search, window.location.hash)
      .then((outcome) => {
        if (outcome.ok) router.replace("/projects");
        else setErrorMessage(outcome.errorMessage ?? "No se pudo completar el inicio de sesión.");
      })
      .catch((err: unknown) => setErrorMessage(formatAuthError(err)));
  }, [router]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#F4F7F9] px-4 py-12">
      <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-8 shadow-sm">
        <div className="mb-6 flex flex-col items-center text-center">
          <div className="h-24 w-24 overflow-hidden rounded-2xl bg-[#1A1918] shadow-sm">
            <Image
              src="/logo-square.jpg"
              alt="Constructorio"
              width={128}
              height={128}
              priority
              className="h-full w-full object-contain"
            />
          </div>
          <h1 className="sr-only">Constructorio</h1>
          <p className="mt-3 text-xs font-medium text-stone-500">
            Dirección Técnica y Control de Obra
          </p>
        </div>
        {errorMessage ? <CallbackErrorState message={errorMessage} /> : <CallbackLoadingState />}
      </div>
    </div>
  );
}

function CallbackLoadingState() {
  return (
    <div className="flex flex-col items-center gap-3 py-6 text-center">
      <Loader2 className="h-7 w-7 animate-spin text-[#C2410C]" />
      <p className="text-sm font-medium text-[#1C1917]">Completando inicio de sesión...</p>
      <p className="text-xs text-stone-500">Te estamos redirigiendo a tus obras.</p>
    </div>
  );
}

function CallbackErrorState({ message }: { message: string }) {
  return (
    <div className="space-y-4">
      <div
        role="alert"
        className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-3 text-xs text-red-800"
      >
        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
        <span>{message}</span>
      </div>
      <Link
        href="/login"
        className="flex w-full items-center justify-center rounded-lg bg-[#C2410C] py-2.5 text-sm font-medium text-white transition hover:bg-[#9A3412]"
      >
        Volver a iniciar sesión
      </Link>
    </div>
  );
}
