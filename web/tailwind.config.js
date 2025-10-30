/** @type {import('tailwindcss').Config} */
export default {
  content: [
    './index.html',
    './src/**/*.{js,jsx,ts,tsx}'
  ],
  theme: {
    extend: {
      colors: {
        surface: {
          50: '#f8fafc',
          900: '#0b1220',
          800: '#10172b',
          700: '#1b243a'
        },
        accent: {
          400: '#38bdf8',
          500: '#3b82f6',
          600: '#2563eb',
          700: '#1d4ed8'
        }
      },
      backgroundImage: {
        'aurora': 'radial-gradient(circle at 20% 20%, rgba(56, 189, 248, 0.35), transparent 40%), radial-gradient(circle at 80% 0%, rgba(129, 140, 248, 0.35), transparent 45%), radial-gradient(circle at 50% 100%, rgba(2, 132, 199, 0.25), transparent 50%)'
      },
      boxShadow: {
        'glow': '0 20px 60px -15px rgba(56, 189, 248, 0.45)',
        'inner-glow': 'inset 0 1px 0 rgba(255, 255, 255, 0.06)'
      },
      fontFamily: {
        display: ['"Plus Jakarta Sans"', 'Inter', 'sans-serif'],
        body: ['"Inter"', 'system-ui', 'sans-serif']
      },
      keyframes: {
        float: {
          '0%, 100%': { transform: 'translateY(0)' },
          '50%': { transform: 'translateY(-6px)' }
        },
        pulseGlow: {
          '0%, 100%': { opacity: 0.25 },
          '50%': { opacity: 0.75 }
        }
      },
      animation: {
        float: 'float 8s ease-in-out infinite',
        pulseGlow: 'pulseGlow 4s ease-in-out infinite'
      }
    }
  },
  plugins: []
};
