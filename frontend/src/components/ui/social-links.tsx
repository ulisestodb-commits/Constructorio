import {
  INSTAGRAM_HANDLE,
  INSTAGRAM_URL,
  getAppSupportWhatsAppUrl,
  getLandingWhatsAppUrl,
} from "@/lib/constants/social-links";

const EXTERNAL_LINK_PROPS = {
  target: "_blank",
  rel: "noopener noreferrer",
} as const;

export function WhatsAppIcon({ className = "h-3.5 w-3.5 shrink-0" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
    >
      <path d="M3 21l1.65-3.8a9 9 0 1 1 3.4 2.9L3 21" />
      <path d="M9 10a.5.5 0 0 0 1 0V9a.5.5 0 0 0-1 0v1a5 5 0 0 0 5 5h1a.5.5 0 0 0 0-1h-1a.5.5 0 0 0 0 1" />
    </svg>
  );
}

export function InstagramIcon({ className = "h-3.5 w-3.5 shrink-0" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
    >
      <rect x={3} y={3} width={18} height={18} rx={5} />
      <circle cx={12} cy={12} r={4} />
      <circle cx={17.5} cy={6.5} r={0.8} fill="currentColor" stroke="none" />
    </svg>
  );
}

export function SidebarSocialLinks({ collapsed }: { collapsed: boolean }) {
  const whatsappUrl = getAppSupportWhatsAppUrl();
  const baseClass =
    "inline-flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-[11px] text-[#A39E98] transition hover:bg-[#292524] hover:text-[#F7F5F2]";

  return (
    <div
      className={`mt-2 flex border-t border-[#2E2C29] pt-2 ${
        collapsed ? "flex-col items-center gap-1" : "items-center justify-between gap-1"
      }`}
    >
      {whatsappUrl ? (
        <a
          href={whatsappUrl}
          {...EXTERNAL_LINK_PROPS}
          title="Soporte WhatsApp"
          aria-label="Soporte por WhatsApp en nueva pestaña"
          className={baseClass}
        >
          <WhatsAppIcon />
          {!collapsed ? <span className="truncate">Ayuda</span> : null}
        </a>
      ) : null}
      <a
        href={INSTAGRAM_URL}
        {...EXTERNAL_LINK_PROPS}
        title={`Instagram ${INSTAGRAM_HANDLE}`}
        aria-label={`Seguinos en Instagram ${INSTAGRAM_HANDLE} en nueva pestaña`}
        className={baseClass}
      >
        <InstagramIcon />
        {!collapsed ? <span className="truncate">{INSTAGRAM_HANDLE}</span> : null}
      </a>
    </div>
  );
}

export function ProjectsSocialFooter() {
  const whatsappUrl = getAppSupportWhatsAppUrl();
  const linkClass =
    "inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-xs text-stone-500 transition hover:text-[#C84311]";

  return (
    <footer className="mt-10 flex flex-wrap items-center justify-center gap-4 border-t border-stone-200 pt-5">
      {whatsappUrl ? (
        <a
          href={whatsappUrl}
          {...EXTERNAL_LINK_PROPS}
          aria-label="Soporte por WhatsApp en nueva pestaña"
          className={linkClass}
        >
          <WhatsAppIcon />
          <span>Soporte WhatsApp</span>
        </a>
      ) : null}
      <a
        href={INSTAGRAM_URL}
        {...EXTERNAL_LINK_PROPS}
        aria-label={`Seguinos en Instagram ${INSTAGRAM_HANDLE} en nueva pestaña`}
        className={linkClass}
      >
        <InstagramIcon />
        <span>{INSTAGRAM_HANDLE}</span>
      </a>
    </footer>
  );
}

export function LandingFaqWhatsAppHint() {
  const whatsappUrl = getLandingWhatsAppUrl();
  if (!whatsappUrl) return null;

  return (
    <p className="mt-6 text-center text-sm text-[#A39E98]">
      ¿Tenés alguna otra duda?{" "}
      <a
        href={whatsappUrl}
        {...EXTERNAL_LINK_PROPS}
        aria-label="Escribinos directo por WhatsApp en nueva pestaña"
        className="inline-flex items-center gap-1 font-medium text-[#F7F5F2] underline decoration-[#C84311] underline-offset-4 transition hover:text-[#C84311]"
      >
        <WhatsAppIcon className="h-3.5 w-3.5 shrink-0 text-[#C84311]" />
        <span>Escribinos directo por WhatsApp</span>
      </a>
    </p>
  );
}

export function LandingSocialButtons() {
  const whatsappUrl = getLandingWhatsAppUrl();
  const btnClass =
    "inline-flex min-h-[38px] items-center gap-2 rounded-lg border border-[#2E2C29] bg-[#23211F] px-3 py-1.5 text-xs font-medium text-[#A39E98] transition hover:border-[#C84311] hover:text-[#F7F5F2]";

  return (
    <div className="flex flex-wrap items-center justify-center gap-2">
      <a
        href={INSTAGRAM_URL}
        {...EXTERNAL_LINK_PROPS}
        aria-label={`Instagram ${INSTAGRAM_HANDLE} en nueva pestaña`}
        className={btnClass}
      >
        <InstagramIcon />
        <span>{INSTAGRAM_HANDLE}</span>
      </a>
      {whatsappUrl ? (
        <a
          href={whatsappUrl}
          {...EXTERNAL_LINK_PROPS}
          aria-label="Consultas por WhatsApp en nueva pestaña"
          className={btnClass}
        >
          <WhatsAppIcon />
          <span>WhatsApp</span>
        </a>
      ) : null}
    </div>
  );
}
