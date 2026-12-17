# Tablet access: authentication and HTTPS

## Purpose
Let the event's Android tablet use the backend without letting any other device
spend money.

## What protects the backend today
| Layer | Effect |
| ----- | ------ |
| Backend listens on `127.0.0.1` | No other device can reach it directly |
| Dev and preview proxy (`dev/localApiOnly.js`) | With `--host`, other devices get the app but `/api` answers 403 |
| Pairing code (`backend/app/auth.py`) | Every generation request needs a paired device |
| Host check and custom headers | Other web pages cannot start a generation |
| Spending limits | One paid portrait per visit, and a daily cap |

## Pairing
- `KIOSK_TOKEN` in `backend/.env` is the pairing code, at least 32 characters.
  Make one with `python -c "import secrets; print(secrets.token_urlsafe(32))"`.
- Required whenever `AI_PROVIDER=wavespeed`: without it paid generation stays off
  and every generation request is refused. In mock mode it applies only if set.
- On the tablet, staff open `/api/pair` once and enter the code. The server sets a
  cookie (`HttpOnly`, `Secure`, `SameSite=Strict`, path `/api`, 90 days) holding a
  value derived from the code, not the code.
- The code is never in the React app, the build or a URL, and is not logged.
- At most 5 pairing attempts a minute. This is shared by all devices, so someone
  on the network could delay pairing.
- Changing the code and restarting the backend unpairs every device. Do this if a
  tablet is lost.
- An unpaired kiosk shows "AI portraits are not available right now. Please ask
  our staff." The screens are unchanged.

## HTTPS design for the tablet
```
Tablet (Chrome/PWA) --HTTPS--> Caddy on the booth computer --> 127.0.0.1:8000 (backend)
                                 └─ serves dist/ (the built app)
Phones --HTTPS--> /d/<token> only (the QR download pages)
```
The QR download pages need to be reachable by visitors' phones; see
[QR download](qr-download.md). Do not expose `/api` with them.

1. Give the booth computer a fixed address on a private event Wi-Fi.
2. Point a host name you own, such as `booth.yourdomain.com`, at that address and
   get a publicly trusted certificate with a DNS challenge. Caddy can do this with
   the plug-in for your DNS provider. Nothing is installed on the tablet.
3. Build with `VITE_AI_MODE=api` and `VITE_API_BASE_URL` empty. The app and API
   must share one address, or the cookie is not sent.
4. In `backend/.env` set `ALLOWED_HOSTS=booth.yourdomain.com,localhost,127.0.0.1`
   and a `KIOSK_TOKEN`.
5. Start the backend on `127.0.0.1` and Caddy with
   [deploy/Caddyfile.example](../deploy/Caddyfile.example).
6. Open only port 443 in the computer's firewall.
7. Pair the tablet at `https://booth.yourdomain.com/api/pair`, then install the
   app.

A self-signed or private certificate (`tls internal`) is a fallback for testing:
its root must be installed on the tablet, and Android apps, including a Flutter
WebView, do not trust user-installed roots by default.

## Status
Pairing and the local-only proxy are built and tested. The Caddy setup is a design:
it has not been run, and no certificate or domain exists yet. The hosted Vercel
build has no backend and can only run in mock mode.
