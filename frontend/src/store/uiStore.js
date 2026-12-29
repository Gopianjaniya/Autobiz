import { create } from 'zustand';

const STORAGE_KEY = 'ab-mode';

function resolveInitialTheme() {
    if (typeof window === 'undefined') return 'light';
    try {
        const saved = localStorage.getItem(STORAGE_KEY);
        if (saved === 'dark' || saved === 'light') return saved;
        return window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
    } catch {
        return 'light';
    }
}

export function applyThemeClass(theme) {
    if (typeof document === 'undefined') return;
    document.documentElement.classList.toggle('dark', theme === 'dark');
}

const initialTheme = resolveInitialTheme();
applyThemeClass(initialTheme);

export const useUIStore = create((set) => ({
    sidebarOpen: typeof window !== 'undefined' ? window.innerWidth >= 768 : true,
    theme: initialTheme,
    activeModal: null,
    globalSearch: '',

    toggleSidebar: () => set((state) => ({ sidebarOpen: !state.sidebarOpen })),
    setTheme: (theme) => {
        const next = theme === 'dark' ? 'dark' : 'light';
        try {
            localStorage.setItem(STORAGE_KEY, next);
        } catch {
            /* ignore storage errors */
        }
        applyThemeClass(next);
        set({ theme: next });
    },
    toggleTheme: () => set((state) => {
        const theme = state.theme === 'dark' ? 'light' : 'dark';
        try {
            localStorage.setItem(STORAGE_KEY, theme);
        } catch {
            /* ignore storage errors */
        }
        applyThemeClass(theme);
        return { theme };
    }),
    setGlobalSearch: (globalSearch) => set({ globalSearch }),
    openModal: (modalName) => set({ activeModal: modalName }),
    closeModal: () => set({ activeModal: null })
}));
