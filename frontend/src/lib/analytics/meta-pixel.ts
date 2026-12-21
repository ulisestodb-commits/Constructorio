type FbqCommand = "init" | "track" | "trackCustom";

type FbqFunction = (
  command: FbqCommand,
  eventName: string,
  parameters?: Record<string, string | number | boolean>
) => void;

declare global {
  interface Window {
    fbq?: FbqFunction;
  }
}

const RAW_META_PIXEL_ID = process.env.NEXT_PUBLIC_META_PIXEL_ID?.trim() ?? "";
export const META_PIXEL_ID = /^\d+$/.test(RAW_META_PIXEL_ID) ? RAW_META_PIXEL_ID : "";

const REGISTRATION_FLAG_PREFIX = "constructorio_meta_reg_";
const NEW_USER_WINDOW_MS = 5 * 60 * 1000;

function hasRegistrationFlag(userId: string): boolean {
  try {
    return window.localStorage.getItem(`${REGISTRATION_FLAG_PREFIX}${userId}`) === "1";
  } catch {
    return false;
  }
}

function setRegistrationFlag(userId: string): void {
  try {
    window.localStorage.setItem(`${REGISTRATION_FLAG_PREFIX}${userId}`, "1");
  } catch {
    // Ignore storage errors (private mode / restricted in-app browsers)
  }
}

export function trackPageView(): void {
  if (!META_PIXEL_ID || typeof window === "undefined") return;
  window.fbq?.("track", "PageView");
}

export function trackCompleteRegistration(userId?: string): void {
  if (!META_PIXEL_ID || typeof window === "undefined") return;
  if (userId && hasRegistrationFlag(userId)) return;

  window.fbq?.("track", "CompleteRegistration");
  if (userId) {
    setRegistrationFlag(userId);
  }
}

export function trackNewUserRegistrationIfEligible(user: {
  id: string;
  created_at?: string;
}): void {
  if (!META_PIXEL_ID || typeof window === "undefined" || !user.created_at) return;
  if (hasRegistrationFlag(user.id)) return;

  const createdAtMs = Date.parse(user.created_at);
  if (Number.isNaN(createdAtMs)) return;

  const ageMs = Date.now() - createdAtMs;
  if (ageMs >= 0 && ageMs < NEW_USER_WINDOW_MS) {
    trackCompleteRegistration(user.id);
  }
}
