type FbqCommand = "init" | "track" | "trackCustom";

type FbqParameters = Record<string, string | number | boolean>;

interface FbqOptions {
  eventID?: string;
}

type FbqFunction = (
  command: FbqCommand,
  eventName: string,
  parameters?: FbqParameters,
  options?: FbqOptions
) => void;

declare global {
  interface Window {
    fbq?: FbqFunction;
  }
}

export const ALLOWED_PIXEL_HOSTNAME = "constructorio.xendar.com.ar";

const RAW_META_PIXEL_ID = process.env.NEXT_PUBLIC_META_PIXEL_ID?.trim() ?? "";
export const META_PIXEL_ID = /^\d+$/.test(RAW_META_PIXEL_ID) ? RAW_META_PIXEL_ID : "";

const REGISTRATION_FLAG_PREFIX = "constructorio_meta_reg_";
const NEW_USER_WINDOW_MS = 24 * 60 * 60 * 1000;
const RETRY_INTERVAL_MS = 250;
const MAX_RETRY_ATTEMPTS = 12;

const trackedRegistrationIds = new Set<string>();
const pendingRegistrationRetries = new Set<string>();

export function isAllowedPixelHost(): boolean {
  return (
    typeof window !== "undefined" &&
    window.location.hostname === ALLOWED_PIXEL_HOSTNAME
  );
}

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

function dispatchRegistrationIfReady(userId: string): boolean {
  if (trackedRegistrationIds.has(userId) || hasRegistrationFlag(userId)) {
    return true;
  }
  if (typeof window.fbq !== "function") {
    return false;
  }

  trackedRegistrationIds.add(userId);
  setRegistrationFlag(userId);
  window.fbq(
    "track",
    "CompleteRegistration",
    {},
    { eventID: `reg_${userId}` }
  );
  return true;
}

export function trackPageView(): void {
  if (!META_PIXEL_ID || !isAllowedPixelHost()) return;
  if (typeof window.fbq === "function") {
    window.fbq("track", "PageView");
  }
}

export function trackCompleteRegistration(userId: string): void {
  const normalizedId = userId?.trim();
  if (!META_PIXEL_ID || !normalizedId || !isAllowedPixelHost()) return;
  if (dispatchRegistrationIfReady(normalizedId)) return;
  if (pendingRegistrationRetries.has(normalizedId)) return;

  pendingRegistrationRetries.add(normalizedId);
  let attempts = 0;

  const timer = window.setInterval(() => {
    attempts += 1;
    const finished =
      dispatchRegistrationIfReady(normalizedId) || attempts >= MAX_RETRY_ATTEMPTS;
    if (finished) {
      window.clearInterval(timer);
      pendingRegistrationRetries.delete(normalizedId);
    }
  }, RETRY_INTERVAL_MS);
}

export function trackNewUserRegistrationIfEligible(user: {
  id: string;
  created_at?: string;
}): void {
  const normalizedId = user.id?.trim();
  if (!META_PIXEL_ID || !normalizedId || !user.created_at || !isAllowedPixelHost()) {
    return;
  }
  if (trackedRegistrationIds.has(normalizedId) || hasRegistrationFlag(normalizedId)) {
    return;
  }

  const createdAtMs = Date.parse(user.created_at);
  if (Number.isNaN(createdAtMs)) return;

  const ageMs = Date.now() - createdAtMs;
  if (ageMs >= 0 && ageMs < NEW_USER_WINDOW_MS) {
    trackCompleteRegistration(normalizedId);
  }
}
