# Deploying the range

`npm run build` produces **one self-contained file**: `dist/index.html` (~880 kB,
all JS, CSS and the rocket sample inlined). There are no external assets, so it
works from any path — including a subdirectory such as
<https://games.aetherkey.pro/simu/> — with no `base` setting or rewrite rules.

Two supported layouts. Pick one and stick to it: the problem to avoid is having
the *build output* and the *source entry* fight over the same filename.

## A. Serve `dist/` (recommended when the checkout is the docroot)

`/var/www/html/simu` stays the checkout, and nginx serves its `dist/`
subdirectory:

```
/var/www/html/simu        git checkout (src/, package.json, .git/)
/var/www/html/simu/dist   build output (ignored by git)
```

Use [`nginx-simu.conf`](./nginx-simu.conf):

```nginx
location = /simu { return 301 /simu/; }

location /simu/ {
    alias /var/www/html/simu/dist/;
    index index.html;
}
```

Then deploying is just:

```bash
cd /var/www/html/simu
git pull
./deploy/publish.sh            # npm ci + npm run build, artifact in dist/
```

A bonus: only `dist/` is web reachable, so `src/`, `node_modules/`, `.git/` and
`package.json` stop being downloadable.

## B. Publish to a separate directory

Keep the checkout out of the web root entirely and copy the artifact in:

```
/opt/simu-src             git checkout
/var/www/html/simu        public directory (only index.html in it)
```

```bash
cd /opt/simu-src
git pull
./deploy/publish.sh /var/www/html/simu
```

The script refuses to publish into its own checkout, because that overwrites
`index.html` with the build and the next `npm run build` fails with
`Could not resolve entry module "index.html"`.

## Local development

```bash
npm ci
npm run dev      # http://localhost:5173, entry is the source index.html
```

`npm run build` writes to `dist/`; `node_modules/` and `dist/` are ignored by
git, so a build never shows up as a change.

## Publishing from CI instead

If you would rather not build on the server, a GitHub Actions job can run
`npm ci && npm run build` and deploy `dist/` over SSH/rsync to
`/var/www/html/simu/dist/`. Not wired up yet — ask and it can be added.
