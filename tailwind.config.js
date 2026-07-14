/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    "./pages/**/*.{js,jsx}",
    "./components/**/*.{js,jsx}"
  ],
  theme: {
    extend: {
      colors: {
        arena: {
          bg: "#0b0e14",
          panel: "#12161f",
          panel2: "#1a1f2b",
          line: "#262d3d",
          gold: "#e8b84b",
          blue: "#2f7de1",
          blued: "#153a6b",
          red: "#e0483e",
          redd: "#6b1a17"
        }
      },
      fontFamily: {
        display: ["'Barlow Condensed'", "sans-serif"],
        body: ["'Inter'", "sans-serif"]
      }
    }
  },
  plugins: []
};
