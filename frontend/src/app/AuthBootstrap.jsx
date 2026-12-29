import React, { useEffect } from "react";
import { useAuthStore } from "../store/authStore.js";
import { authApi } from "../features/auth/auth.api.js";

/**
 * Verifies a persisted token against the backend on app start.
 * If /api/auth/me fails (expired / invalid token), credentials are cleared so
 * stale sessions never cause redirect loops to /login.
 * Public pages render immediately; this runs quietly in the background.
 */
export const AuthBootstrap = ({ children }) => {
  const token = useAuthStore((state) => state.token);
  const syncUserData = useAuthStore((state) => state.syncUserData);
  const clearAuth = useAuthStore((state) => state.clearAuth);

  useEffect(() => {
    let cancelled = false;
    const verify = async () => {
      if (!token) {
        useAuthStore.setState({ isBootstrapped: true });
        return;
      }
      try {
        const res = await authApi.getMe();
        if (cancelled) return;
        const userData = res?.data?.user || res?.user;
        const workspacesData = res?.data?.workspaces || res?.workspaces || [];
        if (userData) {
          syncUserData({ user: userData, workspaces: workspacesData });
        } else {
          clearAuth();
        }
      } catch {
        if (!cancelled) clearAuth();
      }
    };
    verify();
    return () => { cancelled = true; };
  }, [token, syncUserData, clearAuth]);

  return children;
};
