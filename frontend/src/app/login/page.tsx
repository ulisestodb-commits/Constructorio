"use client";

import { useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAuth } from "@/features/auth/auth-context";
import { LoginForm } from "@/features/auth/login-form";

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
      <LoginForm />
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
