import { createMiddleware } from "@tanstack/react-start";

const KEY = "amaka:admin-token";
export const adminToken = {
  get: () => (typeof window === "undefined" ? null : window.sessionStorage.getItem(KEY)),
  set: (t: string) => window.sessionStorage.setItem(KEY, t),
  clear: () => window.sessionStorage.removeItem(KEY),
};

/** Sends the admin token with every server call so access survives blocked cookies. */
export const attachAdminToken = createMiddleware({ type: "function" }).client(async ({ next }) => {
  const t = adminToken.get();
  return next(t ? { headers: { "x-amaka-admin": t } } : undefined);
});
