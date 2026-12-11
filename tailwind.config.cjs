module.exports = {
  content: ["./*.html", "./js/**/*.js"],
  corePlugins: {
    preflight: false,
  },
  theme: {
    extend: {
      colors: {
        epsilon: {
          forest: "#123f37",
          green: "#245c4e",
          gold: "#c69b58",
          sage: "#dce5d8",
        },
      },
    },
  },
  plugins: [],
};
