// In-memory store for hold tokens and guest booking tokens (never persisted to localStorage).
let activeHold = null;
const guestTokens = new Map();

export function getActiveHold() {
  return activeHold;
}

export function setActiveHold(hold) {
  activeHold = hold;
}

export function clearActiveHold() {
  activeHold = null;
}

export function setGuestToken(bookingId, token) {
  if (bookingId && token) {
    guestTokens.set(bookingId, token);
  }
}

export function getGuestToken(bookingId) {
  return guestTokens.get(bookingId) ?? null;
}

export function resetTokenStore() {
  activeHold = null;
  guestTokens.clear();
}
