/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        dark: {
          DEFAULT: '#0B0B0F',
          card: '#12121A',
          border: '#1E1E2F',
          input: '#161622',
          muted: '#8E92B2',
          glow: 'rgba(99, 102, 241, 0.15)'
        },
        primary: {
          light: '#818CF8',
          DEFAULT: '#6366F1',
          dark: '#4F46E5',
        },
        secondary: {
          light: '#22D3EE',
          DEFAULT: '#06B6D4',
          dark: '#0891B2',
        }
      },
      fontFamily: {
        sans: ['Outfit', 'Inter', 'system-ui', 'sans-serif'],
      },
      boxShadow: {
        'glass': '0 8px 32px 0 rgba(0, 0, 0, 0.37)',
        'glass-hover': '0 8px 32px 0 rgba(99, 102, 241, 0.25)',
      }
    },
  },
  plugins: [],
}
