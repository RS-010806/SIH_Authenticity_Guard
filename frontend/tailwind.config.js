/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        brand: {
          50: "#eef4ff",
          100: "#d9e4ff",
          500: "#3b5bdb",
          600: "#2747c1",
          700: "#1d3491"
        }
      }
    }
  },
  plugins: []
};

