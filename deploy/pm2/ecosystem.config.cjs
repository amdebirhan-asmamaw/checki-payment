// PM2 setup (Linux, macOS or Windows), no Docker:
//   npm i -g pm2
//   pm2 start ecosystem.config.cjs && pm2 save
//   pm2 startup        # Linux/macOS: start on boot (Windows: use pm2-installer)
module.exports = {
  apps: [
    {
      name: "cheki",
      script: "./app.cjs",
      env: {
        // Optional: set a key to require it from callers.
        CHEKI_API_KEY: process.env.CHEKI_API_KEY || "",
        PORT: process.env.PORT || "8080",
        UPSTREAM_TIMEOUT_MS: process.env.UPSTREAM_TIMEOUT_MS || "15000",
      },
      max_restarts: 50,
      restart_delay: 3000,
    },
  ],
};
