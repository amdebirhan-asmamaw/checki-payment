// Builds upload-ready folders in release/:
//   release/php/   shared hosting with PHP (upload the folder, add config.php)
//   release/node/  cPanel "Setup Node.js App", PM2 or a Linux VPS (app.cjs + scripts)
import { cpSync, mkdirSync, rmSync, copyFileSync } from "node:fs";

rmSync("release", { recursive: true, force: true });
mkdirSync("release/node", { recursive: true });

cpSync("deploy/php", "release/php", { recursive: true });

copyFileSync("dist/server.cjs", "release/node/app.cjs");
copyFileSync("deploy/vps/install.sh", "release/node/install.sh");
copyFileSync("deploy/vps/cheki.service", "release/node/cheki.service");
copyFileSync("deploy/pm2/ecosystem.config.cjs", "release/node/ecosystem.config.cjs");

console.log("release/php  -> upload to PHP shared hosting");
console.log("release/node -> cPanel Node.js app, PM2 or VPS (install.sh)");
