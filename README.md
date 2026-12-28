# site-kit

What the sites for my Claude Code plugins share, so each plugin's repo can hold its own site without a copy of the same code. The sites live under [mattblack.space/skills/](https://mattblack.space/skills/proofmark/): Logowright, Crawlspace, Reelwright, Front Door, Showpiece and Proofmark.

It's built for those sites, not as a general tool. You're welcome to read it or borrow from it.

## What's in it

- **Components** (`components/`, imported from `site-kit`): starting a page, the theme switch, the phone menu, command panels with a Copy button, looping videos, the tip button (a site that uses it also imports `site-kit/tipjar.css`, ahead of its own styles) and the "Also by Matt" links. They carry no look of their own; each site passes its class names.
- **Dev server** (`site-kit dev`).
- **Build** (`site-kit build`): Vite, then every page's markup rendered into its HTML, with JSON-LD, license notices and a check that the finished site loads nothing from outside its own path.
- **Fonts** (`site-kit fonts`): copies the latin files from `@fontsource` packages and writes `src/fonts.css`.
- **Browser checks** (`site-kit verify`): axe in both themes on a phone and a desktop, 320 px reflow, console errors, stray requests, the menu, the theme switch, the Copy button, the tip button and the first video loop. `CHROME_PATH` uses an installed Chrome, and `VERIFY_PORT` picks the port.

## A site

```
site/
  site.config.js    slug, title, description, repo and fonts (see below)
  vercel.json       "outputDirectory": "dist", and the security headers on every page
  index.html        one HTML file per page, with its own head and data-page
  skills/index.html
  public/           served as it is
  src/pages.json    [{ "key": "home", "path": "/skills/<slug>/", "label": "Overview" }]
  src/Pages.jsx     PAGE_COMPONENTS: a component for each key, and one for '404'
  src/main.jsx      bootSkillSite(slug, pages, PAGE_COMPONENTS)
  verify.js         optional: the site's own browser checks
```

`site.config.js` can also have:

- `stars: { min: 10 }`: writes the repo's star count to `src/stars.json` at build time, once it reaches `min`. Leave that file out of git. The build uses `GITHUB_TOKEN` if it's set.
- `themes: ['dark']`: for a site with one theme. The checks then skip the theme switch.
- `verify: { pages, pictures, known }`: `pages(page, i, pages)` says which pages the checks open, for a site with too many to open them all. `pictures` lists selectors axe skips: drawings of a screen, whose text is part of the picture. `known: { home: ['rule-id'] }` turns off an axe rule on one page, for a problem in someone else's markup.
- `minify: ['name.js']`: scripts in `public/` to minify, which Vite would copy as they are. `/*!` comments stay.
- `vite`: merged into the Vite config.

The build fails if `vercel.json` leaves any page without a Content-Security-Policy that keeps scripts to the site's own, or without `X-Content-Type-Options`, `Referrer-Policy` or `Strict-Transport-Security`.

Install it at a commit, so a site changes only when its repo says so:

```
npm install --save-dev github:mtblck/site-kit#<commit>
```

The build writes to `dist/skills/<slug>/`, the path the site is served at. The portfolio sends that path to the site's own Vercel project with a rewrite.

[`sites.json`](sites.json) lists the sites for the footer links. A new site goes there, and each site shows it once it installs that version.

## Working on it

`npm run lint` and `npm test`. To try a change in a site before merging it, run `npm pack` here and install the file it makes.

MIT licensed.
