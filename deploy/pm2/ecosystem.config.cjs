// PM2 setup (Linux, macOS or Windows), no Docker:
//   npm i -g pm2
//   set CHEKI_API_KEY in the environment (or edit it below), then:
//   pm2 start ecosystem.config.cjs && pm2 save
//   pm2 startup        # Linux/macOS: start on boot (Windows: use pm2-installer)
module.exports = {
  apps: [
    {
      name: "cheki",
      script: "./app.cjs",
      env: {
        CHEKI_API_KEY: process.env.CHEKI_API_KEY || "CHANGE_ME_TO_A_LONG_RANDOM_KEY",
        PORT: process.env.PORT || "8080",
        UPSTREAM_TIMEOUT_MS: process.env.UPSTREAM_TIMEOUT_MS || "15000",
      },
      max_restarts: 50,
      restart_delay: 3000,
    },
  ],
};
