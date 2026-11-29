/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        lab: {
          bg: '#07090d',
          panel: '#0d1117',
          raised: '#121821',
          hover: '#18202b',
          border: '#1d2633',
          line: '#273244',
          text: '#e6edf3',
          muted: '#8b98a9',
          dim: '#5b6778',
        },
        accent: {
          DEFAULT: '#3ee0cf',
          soft: '#3ee0cf1f',
          strong: '#7ff3e6',
        },
        signal: {
          amber: '#f5b84b',
          violet: '#a993ff',
          rose: '#ff7a93',
          lime: '#a3e36b',
          blue: '#5aa9ff',
        },
      },
      fontFamily: {
        sans: ['"Inter Variable"', 'system-ui', 'sans-serif'],
        display: ['"Space Grotesk Variable"', '"Inter Variable"', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'ui-monospace', 'monospace'],
      },
      boxShadow: {
        panel: '0 1px 0 0 rgba(255,255,255,0.03) inset, 0 12px 32px -16px rgba(0,0,0,0.6)',
        glow: '0 0 0 1px rgba(62,224,207,0.35), 0 0 24px -4px rgba(62,224,207,0.35)',
      },
      keyframes: {
        pulseDot: { '0%,100%': { opacity: 1 }, '50%': { opacity: 0.35 } },
      },
      animation: { pulseDot: 'pulseDot 1.6s ease-in-out infinite' },
    },
  },
  plugins: [],
};
