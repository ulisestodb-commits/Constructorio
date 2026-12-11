export function BrandLogoMark({ size = "md" }: { size?: "sm" | "md" }) {
  const box = size === "sm" ? "h-8 w-8 rounded-lg" : "h-9 w-9 rounded-lg";
  const svg = size === "sm" ? "h-4 w-4" : "h-5 w-5";
  return (
    <span className={`inline-flex shrink-0 items-center justify-center bg-[#C2410C] text-white shadow-xs ${box}`}>
      <svg viewBox="0 0 24 24" fill="none" className={svg} aria-hidden="true">
        <rect x="3" y="4" width="11" height="4.5" rx="1" fill="currentColor" />
        <rect x="16" y="4" width="5" height="4.5" rx="1" fill="currentColor" opacity="0.65" />
        <rect x="3" y="10" width="6" height="4.5" rx="1" fill="currentColor" opacity="0.7" />
        <rect x="11" y="10" width="10" height="4.5" rx="1" fill="currentColor" />
        <rect x="3" y="16" width="12" height="4.5" rx="1" fill="currentColor" />
        <rect x="17" y="16" width="4" height="4.5" rx="1" fill="currentColor" opacity="0.65" />
      </svg>
    </span>
  );
}
