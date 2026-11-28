/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      fontFamily: {
        display: ['"Plus Jakarta Sans"', 'system-ui', 'sans-serif'],
        serif: ['"Fraunces"', 'Georgia', 'serif'],
        sans: ['"Plus Jakarta Sans"', 'system-ui', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'monospace'],
      },
      colors: {
        ink: '#17171A',
        charcoal: '#242429',
        ash: '#7B7E87',
        peach: {
          DEFAULT: '#F7DEC4',
          soft: '#FCF1E4',
          deep: '#E8B88C',
        },
        mist: '#DCE7F2',
        oat: '#EFECE3',
        cream: '#FAF7F2',
        surface: '#FFFFFF',
      },
      boxShadow: {
        crevio: '0 14px 36px -14px rgba(23, 23, 26, 0.12)',
        sheet: '0 -12px 38px -12px rgba(23, 23, 26, 0.10)',
        pill: '0 10px 28px -8px rgba(23, 23, 26, 0.28)',
      },
    },
  },
  plugins: [],
};
