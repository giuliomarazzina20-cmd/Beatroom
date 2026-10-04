/**
 * Demo-only account switcher flag. Set to false (or VITE_DEMO_MODE=false) before production:
 * the Switch Account button disappears and the server refuses every switch.
 */
export const DEMO_MODE = (import.meta.env["VITE_DEMO_MODE"] ?? "true") !== "false";
