/** @type {import('tailwindcss').Config} */
module.exports = {
  darkMode: "class",
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        canvas: "var(--canvas)",
        surface: "var(--surface)",
        "surface-2": "var(--surface-2)",
        line: "var(--line)",
        "line-strong": "var(--line-strong)",
        ink: "var(--ink)",
        muted: "var(--muted)",
        accent: "var(--accent)",
        blue: {
          DEFAULT: "#168DE5",
          hover: "#147FCE",
          pressed: "#116AAB",
        },
        violet: "#8B5CF6",
        teal: "#2DD4BF",
        amber: "#F5B544",
        rose: "#F472B6",
      },
      borderRadius: {
        card: "20px",
        tile: "16px",
      },
      fontFamily: {
        sans: ["var(--font-geist-sans)", "system-ui", "sans-serif"],
        mono: ["var(--font-geist-mono)", "ui-monospace", "monospace"],
      },
      boxShadow: {
        card: "var(--shadow-card)",
        lift: "var(--shadow-lift)",
      },
      keyframes: {
        rise: {
          from: { opacity: "0", transform: "translateY(14px)" },
          to: { opacity: "1", transform: "none" },
        },
        fade: {
          from: { opacity: "0" },
          to: { opacity: "1" },
        },
      },
      animation: {
        rise: "rise 0.6s cubic-bezier(0.22, 0.61, 0.36, 1) both",
        fade: "fade 0.45s ease both",
      },
    },
  },
  plugins: [],
};
