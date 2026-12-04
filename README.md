# Telebirr receipt passthrough

Ethio Telecom's Telebirr receipt page (`transactioninfo.ethiotelecom.et`) only answers requests from Ethiopian IP addresses. Servers hosted abroad, such as Vercel or Render, can't read it.

This service runs **on an Ethiopian network**. It fetches the official receipt page and returns it unchanged, with Ethio Telecom's own status code and HTML. It doesn't parse or validate anything: the caller keeps doing that.

It is not an open proxy. The upstream address is fixed, only receipt codes (`A-Z0-9`, 6–20 characters) are accepted, and a redirect away from Ethio Telecom is refused.

Built from the MIT-licensed [cheki](https://github.com/1RB/cheki) project.

## API

```http
GET /telebirr/receipt/{REF}
Authorization: Bearer <CHEKI_API_KEY>      (or X-Api-Key: <CHEKI_API_KEY>)
```

| Status | Meaning |
|---|---|
| Ethio Telecom's own (200, 404, …) | Its HTML, passed through unchanged |
| 400 | Not a receipt code |
| 401 | Missing or wrong key |
| 502 | Ethio Telecom unreachable, or it redirected somewhere else |
| 504 | Ethio Telecom didn't answer before the timeout |

`GET /health` returns `{"status":"ok"}` and needs no key.

## Deploy (no Docker needed)

**The host must have an Ethiopian outbound IP.** Ethio Telecom blocks everyone else, so check this with your hosting provider first.

Build the upload-ready files once on your own machine:

```bash
npm ci
npm run package        # creates release/php and release/node
```

Generate a key, and use the same key in the mini app's `CHEKI_API_KEY`:

```bash
openssl rand -hex 32
```

### A. Shared hosting with PHP (cPanel, DirectAdmin, Plesk…)

You need PHP 7.4 or later with the `curl` extension (almost every host has it) and Apache or LiteSpeed with `.htaccess` enabled.

1. Upload the contents of `release/php/` to a folder, for example `public_html/cheki/`. This includes the hidden `.htaccess` file.
2. In that folder, copy `config.example.php` to `config.php` and set `api_key`.
3. Open `https://your-domain/cheki/health`. You should see `{"status":"ok"}`.
4. In the mini app, set `CHEKI_BASE_URL=https://your-domain/cheki`.

If you get `401` even with the right key, your host is dropping the `Authorization` header. The mini app also sends `X-Api-Key`, so this normally works anyway.

### B. Shared hosting with Node.js (cPanel "Setup Node.js App")

1. Upload `release/node/app.cjs` to a folder, for example `~/cheki`.
2. In cPanel, open **Setup Node.js App → Create Application** and fill it in:
   - **Node.js version:** 18 or later.
   - **Application root:** `cheki`.
   - **Application URL:** `your-domain/cheki`.
   - **Application startup file:** `app.cjs`.
   - **Environment variables:** `CHEKI_API_KEY=<key>` and `BASE_PATH=/cheki` (use the same path as the Application URL; leave it out if the app is on the domain root).
3. Start the app, then open `https://your-domain/cheki/health`.
4. In the mini app, set `CHEKI_BASE_URL=https://your-domain/cheki`.

No `npm install` is needed: `app.cjs` has no dependencies.

### C. Linux VPS (systemd)

Copy `release/node/` to the server, then run:

```bash
sudo CHEKI_API_KEY=<key> bash install.sh      # optional: PORT=8080 UPSTREAM_TIMEOUT_MS=15000
```

The script installs the service to `/opt/cheki`, stores the key in `/etc/cheki.env` (readable only by root), and starts it on boot.

- Logs: `journalctl -u cheki -f`
- Restart: `sudo systemctl restart cheki`

Put it behind HTTPS with Nginx or Caddy, or a Cloudflare Tunnel (see below).

### D. Any machine with PM2 (Linux, macOS or Windows)

```bash
npm i -g pm2
cd release/node
CHEKI_API_KEY=<key> pm2 start ecosystem.config.cjs && pm2 save
```

### Settings (Node versions)

| Env | Default | |
|---|---|---|
| `CHEKI_API_KEY` | **required**, 16+ characters | Shared secret with the caller |
| `PORT` / `HOST` | `8080` / `0.0.0.0` | |
| `UPSTREAM_TIMEOUT_MS` | `15000` | How long to wait for Ethio Telecom |
| `BASE_PATH` | none | URL prefix to strip when mounted under a sub-path |

The PHP version reads `api_key` and `timeout_seconds` from `config.php`.

### Exposing a machine in Ethiopia with Cloudflare Tunnel

A tunnel needs no public IP and no open ports, and the outbound request to Ethio Telecom still leaves from the Ethiopian machine.

```bash
cloudflared tunnel create cheki
cloudflared tunnel route dns cheki cheki.example.com
cloudflared tunnel run --url http://localhost:8080 cheki
```

### Check it

Run this from a machine **outside** Ethiopia:

```bash
curl -i -H "Authorization: Bearer $CHEKI_API_KEY" https://your-domain/cheki/telebirr/receipt/<real-ref>
```

You should get `200` and the receipt HTML.

## Develop

```bash
npm test          # vitest
npm run typecheck
```

On Windows, run the tests from a path with an uppercase drive letter (`D:\...`).

## License

MIT. See [LICENSE](LICENSE).
