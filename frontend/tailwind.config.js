/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,jsx}"],
  theme: {
    extend: {
      colors: {
        primary: {
          DEFAULT: "#EAB308",
          hover: "#CA8A04",
          on: "#1C1917",
          soft: "#FEF9C3",
          border: "#FDE68A",
          dot: "#FACC15",
        },
        espresso: {
          DEFAULT: "#1F1A14",
          light: "#2F271E",
          cream: "#FEFCE8",
        },
        accent: {
          dark: "#B45309",
          darker: "#92400E",
        },
        brand: {
          50: "#FEF9C3",
          100: "#FEF08A",
          200: "#FDE68A",
          300: "#FACC15",
          400: "#EAB308",
          500: "#EAB308",
          600: "#CA8A04",
          700: "#B45309",
          800: "#92400E",
        },
        saffron: {
          50: "#FEF9C3",
          100: "#FEF08A",
          500: "#D97706",
          600: "#B45309",
        },
        surface: {
          bg: "#FFFDF5",
          card: "#FFFFFF",
          border: "#E7E0C9",
          ink: "#1C1917",
          muted: "#57534E",
        },
      },
      fontFamily: {
        sans: [
          "Inter",
          "Noto Sans Devanagari",
          "system-ui",
          "-apple-system",
          "BlinkMacSystemFont",
          "Segoe UI",
          "Roboto",
          "sans-serif",
        ],
      },
    },
  },
  plugins: [],
};
