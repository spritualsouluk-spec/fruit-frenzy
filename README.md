# Mini Game Arcade

A lightweight static arcade website built with HTML, CSS and vanilla JavaScript. The original Fruit Frenzy gameplay source is preserved.

## Project structure

- `index.html` — arcade homepage
- `games/fruit-frenzy.html` — playable Fruit Frenzy page
- `games/snake.html`, `games/snake.css`, `games/snake.js` — Snake Game
- `games/brick-breaker.html`, `.css`, `.js` — Brick Breaker
- `game.js` and `styles.css` — original Fruit Frenzy game logic and styling (preserved)
- `about.html`, `contact.html`, `privacy.html`, `terms.html`, `guides.html` — supporting pages
- `site.css`, `site.js` — shared site layout and responsive navigation
- `robots.txt`, `sitemap.xml` — basic crawler files

## Run locally

You can double-click `index.html` for a basic preview. For a local HTTP server, use VS Code Live Server or, if Python is installed, run `python -m http.server 5173` from this folder and open `http://localhost:5173`.

## Deploy to Vercel

1. Upload the contents of this folder to the root of your GitHub repository (the root must contain `index.html`).
2. In Vercel, import or use the existing connected repository.
3. Select the **Other** framework preset.
4. Keep the root directory at `./`. No build command or install command is required.
5. Set the output directory to `.` if Vercel asks for one, then deploy.
6. Replace `YOUR-VERCEL-DOMAIN.vercel.app` in `robots.txt` and `sitemap.xml` with your actual deployed hostname, then commit the update.

## Snake Game

- Controls: arrow keys / WASD, Space or P (pause), Enter (start), R (restart), M (sound); swipe or on-screen pad on touch devices.
- Speed settings are in `LEVELS` at the top of `games/snake.js`; grid size is `GRID`.
- Best scores are stored per difficulty in `localStorage`.
- Ad placements are the empty `.ad-slot` elements in `games/snake.html`. The page does not load AdSense; add your script and ad unit when ready.

## Update an existing deployment

Copy these files over your repository (or upload them with GitHub's "Add file → Upload files"), commit to the production branch, and Vercel redeploys automatically. Then open `/games/snake.html` on your live site.

## Before public launch / AdSense review

- Replace the contact-page notice with a real, monitored email address. No email was supplied, so none has been invented.
- Review the Privacy Policy and Terms against your actual practices and applicable requirements. The policy currently reflects the code as supplied: Fruit Frenzy stores its best score in browser local storage; AdSense code is installed and analytics is not. Update the policy before adding advertising, analytics, forms or other tracking.
- Confirm all pages and links on the live URL. AdSense approval is not guaranteed.
- Only add new games after they are fully implemented and tested. No non-working game cards are included.

## Notes

This is a static site. The Contact page does not yet provide a submission form because there is no backend and no real contact email was supplied.
