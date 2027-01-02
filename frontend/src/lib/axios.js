import axios from 'axios';
import { useAuthStore } from '../store/authStore.js';

const api = axios.create({
  // In dev, always go through the Vite proxy (/api/v1) unless an explicit
  // cross-origin URL was configured. Falls back to '/api/v1' when unset.
  baseURL: import.meta.env.VITE_API_BASE_URL || '/api/v1',
  headers: {
    'Content-Type': 'application/json'
  }
});

api.interceptors.request.use(
  (config) => {
    const { token, currentWorkspace } = useAuthStore.getState();
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    if (currentWorkspace?._id || currentWorkspace?.id) {
      config.headers['X-Workspace-Id'] = currentWorkspace._id || currentWorkspace.id;
    }
    return config;
  },
  (error) => Promise.reject(error)
);

api.interceptors.response.use(
  (response) => response.data,
  (error) => {
    const isAuthRoute =
      error.config?.url?.includes('/auth/login') ||
      error.config?.url?.includes('/auth/register');

    if (error.response?.status === 401 && !isAuthRoute) {
      useAuthStore.getState().logout();
    }

    // Requirement 12: If membership is revoked/removed, clear active workspace and route to selection
    if (
      error.response?.status === 403 &&
      typeof error.response?.data?.message === 'string' &&
      error.response.data.message.toLowerCase().includes('not a member')
    ) {
      useAuthStore.getState().setWorkspace(null);
      localStorage.removeItem('currentWorkspace');
      if (window.location.pathname !== '/select-organization') {
        window.location.href = '/select-organization?error=membership_revoked';
      }
    }
    return Promise.reject(error);
  }
);

export default api;
