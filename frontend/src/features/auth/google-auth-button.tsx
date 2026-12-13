"use client";

import { Loader2 } from "lucide-react";

interface GoogleAuthButtonProps {
  loading: boolean;
  disabled: boolean;
  onClick: () => void;
}

export function GoogleAuthButton({ loading, disabled, onClick }: GoogleAuthButtonProps) {
  return (
    <div className="mb-5">
      <button
        type="button"
        onClick={onClick}
        disabled={disabled}
        className="flex w-full items-center justify-center gap-2.5 rounded-lg border border-stone-300 bg-white px-4 py-2.5 text-sm font-medium text-[#1C1917] shadow-xs transition hover:border-stone-400 hover:bg-stone-50 disabled:cursor-not-allowed disabled:opacity-60"
      >
        {loading ? <Loader2 className="h-4 w-4 animate-spin text-stone-600" /> : <GoogleLogoIcon />}
        Continuar con Google
      </button>
      <div className="mt-5 flex items-center gap-3">
        <span className="h-px flex-1 bg-stone-200" />
        <span className="text-[11px] font-medium uppercase tracking-wide text-stone-400">
          o con tu correo
        </span>
        <span className="h-px flex-1 bg-stone-200" />
      </div>
    </div>
  );
}

function GoogleLogoIcon() {
  return (
    <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.49 12.27c0-.79-.07-1.54-.2-2.27H12v4.3h6.45a5.52 5.52 0 0 1-2.39 3.62v3h3.87c2.26-2.08 3.56-5.15 3.56-8.65Z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.07 7.94-2.91l-3.87-3a7.17 7.17 0 0 1-10.67-3.77H1.4v3.09A12 12 0 0 0 12 24Z"
      />
      <path
        fill="#FBBC05"
        d="M5.4 14.32a7.21 7.21 0 0 1 0-4.64V6.59H1.4a12 12 0 0 0 0 10.82l4-3.09Z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.76 0 3.35.61 4.6 1.8l3.45-3.45A11.96 11.96 0 0 0 12 0 12 12 0 0 0 1.4 6.59l4 3.09A7.16 7.16 0 0 1 12 4.75Z"
      />
    </svg>
  );
}
