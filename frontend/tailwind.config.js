/** @type {import('tailwindcss').Config} */
export default {
    content: [
        "./index.html",
        "./src/**/*.{js,ts,jsx,tsx}",
    ],
    darkMode: 'class',
    theme: {
        extend: {
            fontFamily: {
                sans: ['"Inter"', 'ui-sans-serif', 'system-ui', '-apple-system', 'sans-serif'],
                mono: ['"JetBrains Mono"', 'ui-monospace', 'SFMono-Regular', 'monospace'],
            },
            colors: {
                canvas: 'var(--canvas)',
                side: 'var(--side)',
                surface: 'var(--surface)',
                elevated: 'var(--elev)',
                border: 'var(--border)',
                border2: 'var(--border2)',
                background: 'var(--canvas)',
                surfaceLight: 'var(--elev)',
                accent: {
                    DEFAULT: 'var(--acc)',
                    solid: 'var(--acc-solid)',
                    hover: 'var(--acc-h)',
                    text: 'var(--acc-t)',
                    emerald: 'var(--acc)',
                    amber: 'var(--warn-t)',
                    sky: 'var(--c3)',
                    rose: 'var(--c2)',
                },
                accentSoft: 'var(--acc-soft)',
                accentBorder: 'var(--acc-b)',
                onAccent: 'var(--on)',
                ink: {
                    canvas: 'var(--canvas)',
                    side: 'var(--side)',
                    surface: 'var(--surface)',
                    elevated: 'var(--elev)',
                    border: 'var(--border)',
                    borderStrong: 'var(--border2)',
                    text: 'var(--text)',
                    secondary: 'var(--sec)',
                    muted: 'var(--mut)',
                },
                primary: {
                    DEFAULT: 'var(--acc-solid)',
                    hover: 'var(--acc-h)',
                    light: 'var(--acc-t)',
                    dark: 'var(--g2)',
                },
                status: {
                    ok: 'var(--ok-t)',
                    warn: 'var(--warn-t)',
                    info: 'var(--info-t)',
                    danger: 'var(--danger-t)',
                },
            },
            boxShadow: {
                card: 'var(--shadow)',
            },
        },
    },
    plugins: [],
};
