/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      // theme colours are CSS variables (src/lib/theme.js), so gear colours and light mode can change them at runtime
      
      colors: {
        'bodyzero-bg': 'rgb(var(--bz-bg) / <alpha-value>)',
        'bodyzero-sidebar': 'rgb(var(--bz-sidebar) / <alpha-value>)',
        'bodyzero-card': 'rgb(var(--bz-card) / <alpha-value>)',
        'bodyzero-border': 'rgb(var(--bz-border) / <alpha-value>)',

        'bodyzero-accent': 'rgb(var(--bz-accent) / <alpha-value>)',
        'bodyzero-accent-bright': 'rgb(var(--bz-accent-bright) / <alpha-value>)',
        'bodyzero-accent-2': 'rgb(var(--bz-accent-2) / <alpha-value>)',
        'bodyzero-accent-3': 'rgb(var(--bz-accent-3) / <alpha-value>)',

        'bodyzero-tint': 'rgb(var(--bz-tint) / <alpha-value>)',

        'bodyzero-gear-1': 'rgb(var(--bz-gear-1) / <alpha-value>)',
        'bodyzero-gear-2': 'rgb(var(--bz-gear-2) / <alpha-value>)',
        'bodyzero-gear-3': 'rgb(var(--bz-gear-3) / <alpha-value>)',
        'bodyzero-gear-4': 'rgb(var(--bz-gear-4) / <alpha-value>)',

        'bodyzero-text': 'rgb(var(--bz-text) / <alpha-value>)',
        'bodyzero-muted': 'rgb(var(--bz-muted) / <alpha-value>)',

        'bodyzero-success': '#22C55E',
        'bodyzero-warning': '#F59E0B',
        'bodyzero-danger': '#EF4444',
      },

      fontFamily: {
        Inter: ['Inter', 'sans-serif'],
      },
    },
  },
  plugins: [],
}
