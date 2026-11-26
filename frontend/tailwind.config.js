/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      fontFamily: {
        display: ['"Instrument Sans"', 'Inter', 'sans-serif'],
        sans: ['Inter', 'system-ui', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'monospace'],
      },
      colors: {
        ink: '#141519',
        surface: '#1C1D24',
        card: '#23252E',
        accent: '#F97316',
        espresso: '#1E1915',
        cream: '#FAF7F2',
      },
    },
  },
  plugins: [],
}
