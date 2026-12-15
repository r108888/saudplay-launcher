const esbuild = require("esbuild");
esbuild.buildSync({
  entryPoints: ["src/online.js"],
  bundle: true,
  format: "iife",
  platform: "browser",
  target: ["chrome120"],
  outfile: "public/online.bundle.js",
  minify: true
});
console.log("Built Saudplay online account module.");
