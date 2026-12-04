"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/features/auth/auth-context";

export default function HomePage() {
  const { user, loading } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (!loading) {
      router.replace(user ? "/projects" : "/login");
    }
  }, [loading, user, router]);

  return (
    <div className="flex min-h-[60vh] items-center justify-center text-sm text-slate-500">
      Cargando Constructorio...
    </div>
  );
}
