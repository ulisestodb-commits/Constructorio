import Image from "next/image";

interface BrandLogoMarkProps {
  size?: "sm" | "md";
  surface?: "dark" | "light";
}

const SIZE_CLASSES: Record<"sm" | "md", { box: string; px: number }> = {
  sm: { box: "h-8 w-8", px: 32 },
  md: { box: "h-9 w-9", px: 36 },
};

const SURFACE_CLASSES: Record<"dark" | "light", string> = {
  dark: "rounded-lg p-0.5",
  light: "rounded-lg bg-[#1A1918] p-1.5 shadow-xs",
};

export function BrandLogoMark({ size = "md", surface = "light" }: BrandLogoMarkProps) {
  const { box, px } = SIZE_CLASSES[size];
  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center overflow-hidden ${box} ${SURFACE_CLASSES[surface]}`}
    >
      <Image
        src="/logo-icon.png"
        alt="Constructorio"
        width={px}
        height={px}
        priority
        className="h-full w-full object-contain"
      />
    </span>
  );
}
