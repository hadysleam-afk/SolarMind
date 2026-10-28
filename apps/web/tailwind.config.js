/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        solar: {
          navy: {
            DEFAULT: '#092328',
            deep: '#06171B',
            light: '#10373F',
            card: '#0D2D34',
            border: '#174852',
          },
          teal: {
            DEFAULT: '#1AAE9F',
            hover: '#16988B',
            glow: 'rgba(26, 174, 159, 0.15)',
            light: '#E2F7F5',
          },
          amber: {
            DEFAULT: '#F59E0B',
            light: '#FEF3C7',
            border: '#FCD34D',
          },
          gray: {
            DEFAULT: '#F4F7F8',
            surface: '#EAEFF2',
            border: '#D8E2E6',
            muted: '#8A9BA8',
          },
        },
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'sans-serif'],
        arabic: ['Noto Sans Arabic', 'Segoe UI', 'Tahoma', 'sans-serif'],
      },
      boxShadow: {
        glow: '0 0 25px -5px rgba(26, 174, 159, 0.25)',
        card: '0 4px 20px -2px rgba(9, 35, 40, 0.08)',
      },
    },
  },
  plugins: [],
}
