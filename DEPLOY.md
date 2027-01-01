# Deploying the range

**The repository directory is the web root. `index.html` is the whole app.**

`index.html` is a single self-contained file — all JS, CSS and the rocket sample
inlined, 880 kB, no external assets, no runtime dependencies. Any static server
serving this directory works: nginx, Apache, Caddy, `python3 -m http.server`,
GitHub Pages, a USB stick. No config, no rewrite rules, no build step on the
server, and it works from a subpath such as `/simu/` because everything is in
that one file.

## Deploying

```bash
cd /var/www/html/simu
git pull
```

That's it. `index.html` is committed, so a pull updates the live site — no
node, no `npm`, no nginx changes on the server.

## After changing the source

`app.html` is the Vite entry. `index.html` is generated from it and is safe to
overwrite, which is why the two have different names (they used to be the same
file, and the build kept destroying the entry).

```bash
./deploy/publish.sh      # npm ci + npm run build, then writes ./index.html
git add index.html && git commit -m "Rebuild" && git push
```

Publish somewhere else instead if you keep the checkout out of the web root:

```bash
./deploy/publish.sh /var/www/html/simu
```

## Local development

```bash
npm ci
npm run dev      # http://localhost:5173  (answers / with app.html)
```

`node_modules/` and `dist/` are ignored by git. `index.html` is committed but
never edited by hand.
