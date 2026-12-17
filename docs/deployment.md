# Source control and deployment

## Status (12 December 2026)
- **GitHub:** pushed to
  https://github.com/yashsagarwal206-dotcom/Vibrant-gujjarat, branch `main`.
- **Vercel:** **not deployed yet.** The Vercel connection available to the
  assistant is linked to a different GitHub account and cannot reach this
  repository.

## Deploy from Vercel
1. Open https://vercel.com/new and continue with GitHub as the repository owner.
2. Allow access to `Vibrant-gujjarat` and click Import.
3. Keep the detected settings (Vite, `npm run build`, output `dist`) and Deploy.

Later pushes to `main` then deploy automatically. The site is reachable by anyone
who has the address.

## After deploying
Check the manifest, installation and offline start on the live address, then
record the address here.

A hosted build has no backend, so it reports that the booth computer is not
reachable. It cannot be switched to a demo: production builds ignore
`VITE_AI_MODE=mock`.
