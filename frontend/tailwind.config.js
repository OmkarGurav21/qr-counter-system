/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      fontFamily: {
        display: ['"Fraunces"', 'Georgia', 'serif'],
        serif: ['"Fraunces"', 'Georgia', 'serif'],
        sans: ['"Plus Jakarta Sans"', 'system-ui', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'monospace'],
        aiDisplay: ['"DM Serif Display"', 'Georgia', 'serif'],
        aiSans: ['"DM Sans"', 'system-ui', 'sans-serif'],
      },
      colors: {
        espresso: {
          DEFAULT: '#2C1A11',
          dark: '#22140D',
          card: '#56321F',
          soft: '#6B422B',
        },
        caramel: {
          DEFAULT: '#9E532E',
          hover: '#864423',
          light: '#EED7C5',
          glow: '#F4E3D4',
        },
        latte: {
          cream: '#FAF3EC',
          oat: '#EFE2D5',
          border: '#E8D8C8',
          muted: '#7D6657',
        },
      },
      boxShadow: {
        crevio: '0 14px 36px -14px rgba(44, 26, 17, 0.14)',
        card: '0 10px 24px -10px rgba(44, 26, 17, 0.10)',
        pill: '0 10px 28px -8px rgba(44, 26, 17, 0.30)',
      },
    },
  },
  plugins: [],
};
