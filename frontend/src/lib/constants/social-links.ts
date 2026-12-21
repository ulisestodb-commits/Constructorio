export const INSTAGRAM_HANDLE = "@constructorioAR";
export const INSTAGRAM_URL = "https://www.instagram.com/constructorioAR/";

const LANDING_WHATSAPP_MESSAGE =
  "Hola, estoy viendo Constructorio y tengo una consulta antes de empezar los 30 días gratis.";

const APP_SUPPORT_WHATSAPP_MESSAGE =
  "Hola, estoy usando Constructorio y tengo una consulta o sugerencia.";

function getSanitizedWhatsAppNumber(): string | null {
  const raw = process.env.NEXT_PUBLIC_WHATSAPP_NUMBER?.trim() ?? "";
  if (!raw) return null;
  const digits = raw.replace(/\D/g, "");
  return digits.length >= 8 ? digits : null;
}

function buildWhatsAppUrl(message: string): string | null {
  const number = getSanitizedWhatsAppNumber();
  if (!number) return null;
  return `https://wa.me/${number}?text=${encodeURIComponent(message)}`;
}

export function getLandingWhatsAppUrl(): string | null {
  return buildWhatsAppUrl(LANDING_WHATSAPP_MESSAGE);
}

export function getAppSupportWhatsAppUrl(): string | null {
  return buildWhatsAppUrl(APP_SUPPORT_WHATSAPP_MESSAGE);
}
