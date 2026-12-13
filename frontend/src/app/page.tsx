"use client";

import { useEffect } from "react";
import Image from "next/image";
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
    <div className="flex min-h-[70vh] flex-col items-center justify-center gap-4 px-4 text-center">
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
      <p className="text-sm text-stone-500">Cargando Constructorio...</p>
    </div>
  );
}
