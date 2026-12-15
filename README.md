# Website Health Check

Paste a website address and get a plain-language check-up for the business owner:

- **Security:** HTTPS and the http → https redirect, the TLS certificate (trust, expiry, protocol), browser security headers (HSTS, CSP, clickjacking, nosniff…), mixed content, insecure forms, cookie flags, software versions leaking in headers, and email spoofing protection (SPF and DMARC).
- **Data cost:** how many megabytes one first visit downloads, and how many visits fit in a 1 GB mobile data bundle, with the heaviest files.

Every problem comes with an explanation a non-technical owner can understand and the exact fix to send to their developer. The report can be saved as a PDF.

Built for small businesses in West Africa, where most visitors browse on prepaid mobile data.

## How it works

- **Next.js route handlers** (`/api/scan`, `/api/weight`) run the checks on the server, in parallel.
- **SSRF protection:** the server fetches addresses typed by anyone, so every connection goes through a custom DNS lookup that refuses private, loopback, link-local and cloud-metadata addresses at connection time (which also blocks DNS rebinding), on ports 80 and 443 only, re-checked on every redirect. Requests have time and size limits, and each visitor is rate-limited.
- **Pure, tested rules:** each check is a pure function (facts in, verdicts out), so the rules are unit-tested without network access (48 Vitest tests).
- **Page weight:** the server downloads the page and the files it lists (scripts, styles, images, fonts, including those referenced from CSS) and counts compressed bytes. With a `PSI_API_KEY`, it uses Google PageSpeed Insights instead, which also counts files loaded by JavaScript.
- **Technical details (Lighthouse):** a folded section at the bottom of the report runs a real Google Lighthouse audit through the PageSpeed Insights API, on mobile or desktop: the four scores (performance, accessibility, best practices, SEO), speed metrics (FCP, LCP, TBT, CLS, Speed Index), browser console errors and the main suggestions. It only runs when the visitor opens it, and needs `PSI_API_KEY`.
- **Email records** are read with DNS over HTTPS (Cloudflare); a failed lookup is reported as "not checked", never as a failure.
- **Its own headers:** the site passes its own header checks. `src/proxy.ts` sends a strict Content-Security-Policy with a fresh nonce for every page view (no `'unsafe-inline'` scripts, `frame-ancestors 'none'`), so pages are rendered per request. `next.config.ts` adds `X-Frame-Options: DENY`, `nosniff`, `Referrer-Policy` and `Permissions-Policy`, and removes `X-Powered-By`. Netlify adds HSTS.

## What it does not do

It only reads what any browser receives from a public website and its public DNS records. It does not scan ports, guess passwords or test for vulnerabilities: that is a penetration test and needs the owner's written permission.

## Stack

Next.js (App Router), TypeScript, Tailwind CSS, Node.js (`http`, `https`, `tls`, `net`), Vitest. Hosted on Netlify.

## Run locally

```bash
npm install
npm run dev        # http://localhost:3000
npm test           # unit tests
```

Optional: `PSI_API_KEY=... npm run dev` to measure page weight with Google PageSpeed Insights and turn on the Lighthouse details. Without the key, the free API refuses requests (quota of zero).
