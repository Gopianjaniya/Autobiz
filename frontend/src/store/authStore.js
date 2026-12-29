import { create } from 'zustand';

const initialToken = localStorage.getItem('token');
const initialUser = localStorage.getItem('user') ? JSON.parse(localStorage.getItem('user')) : null;
const initialWorkspace = localStorage.getItem('currentWorkspace')
  ? JSON.parse(localStorage.getItem('currentWorkspace'))
  : null;

export const useAuthStore = create((set, get) => ({
  user: initialUser,
  token: initialToken,
  currentWorkspace: initialWorkspace,
  workspaces: initialWorkspace ? [initialWorkspace] : [],
  isAuthenticated: !!initialToken,
  isBootstrapped: !initialToken,

  setAuth: ({ token, user, workspace, workspaces = [] }) => {
    localStorage.setItem('token', token);
    localStorage.setItem('user', JSON.stringify(user));
    if (workspace) {
      localStorage.setItem('currentWorkspace', JSON.stringify(workspace));
    }

    set({
      token,
      user,
      currentWorkspace: workspace || (workspaces[0] ?? null),
      workspaces: workspaces.length > 0 ? workspaces : (workspace ? [workspace] : []),
      isAuthenticated: true,
      isBootstrapped: true,
    });
  },

  syncUserData: ({ user, workspaces = [] }) => {
    localStorage.setItem('user', JSON.stringify(user));

    const current = get().currentWorkspace;
    let validWorkspace = null;

    if (workspaces.length > 0) {
      // Find matching workspace by ID
      if (current) {
        const currentId = current._id || current.id;
        validWorkspace = workspaces.find((w) => (w._id || w.id) === currentId) || null;
      }
      // Fallback to first available workspace if current is missing or invalid
      if (!validWorkspace) {
        validWorkspace = workspaces[0];
      }
      localStorage.setItem('currentWorkspace', JSON.stringify(validWorkspace));
    } else {
      localStorage.removeItem('currentWorkspace');
    }

    set({
      user,
      workspaces,
      currentWorkspace: validWorkspace,
      isBootstrapped: true,
    });

    return validWorkspace;
  },

  setWorkspace: (workspace) => {
    localStorage.setItem('currentWorkspace', JSON.stringify(workspace));
    set({ currentWorkspace: workspace });
  },

  setWorkspacesList: (workspaces) => {
    set({ workspaces });
  },

  updateUserFields: (patch) => {
    const current = get().user;
    if (!current) return;
    const nextUser = { ...current, ...patch };
    localStorage.setItem('user', JSON.stringify(nextUser));
    set({ user: nextUser });
  },

  /** Clear stale/invalid credentials without calling the logout API. */
  clearAuth: () => {
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    localStorage.removeItem('currentWorkspace');
    set({
      user: null,
      token: null,
      currentWorkspace: null,
      workspaces: [],
      isAuthenticated: false,
      isBootstrapped: true,
    });
  },

  logout: () => {
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    localStorage.removeItem('currentWorkspace');
    set({
      user: null,
      token: null,
      currentWorkspace: null,
      workspaces: [],
      isAuthenticated: false,
      isBootstrapped: true,
    });
  }
}));
