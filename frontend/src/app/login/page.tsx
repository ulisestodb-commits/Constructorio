"use client";

import { Suspense, useEffect } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useAuth } from "@/features/auth/auth-context";
import type { AuthMode } from "@/features/auth/auth-service";
import { LoginForm } from "@/features/auth/login-form";

function LoginFormWithMode() {
  const searchParams = useSearchParams();
  const modeParam = searchParams.get("mode");
  const initialMode: AuthMode =
    modeParam === "signup" || modeParam === "register" ? "register" : "login";

  return <LoginForm key={initialMode} initialMode={initialMode} />;
}

export default function LoginPage() {
  const { user, loading } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (!loading && user) {
      router.replace("/projects");
    }
  }, [loading, user, router]);

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[#F4F7F9] px-4 py-12">
      <Suspense fallback={<LoginForm initialMode="login" />}>
        <LoginFormWithMode />
      </Suspense>
      <footer className="mt-6 flex items-center gap-3 text-xs text-stone-500">
        <Link href="/privacidad" className="transition hover:text-[#C2410C] hover:underline">
          Política de Privacidad
        </Link>
        <span aria-hidden="true">·</span>
        <Link href="/terminos" className="transition hover:text-[#C2410C] hover:underline">
          Condiciones del Servicio
        </Link>
      </footer>
    </div>
  );
}
