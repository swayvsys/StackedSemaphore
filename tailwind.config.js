/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    "./App.{js,jsx,ts,tsx}",
    "./src/**/*.{js,jsx,ts,tsx}",
  ],
  presets: [require("nativewind/preset")],
  theme: {
    extend: {
      colors: {
        app: {
          bg: "#1d1f23",
          subtle: "#16191c",
          card: "#25282c",
          popover: "#2f3338",
          border: "#34383e",
          text: "#dbdee2",
          muted: "#a2a5a9",
          primary: "#5b97d3",
          primaryHover: "#4c7eb0",
          teal: "#5b97d3",
          tealHover: "#4c7eb0",
        },
      },
    },
  },
  plugins: [],
};
