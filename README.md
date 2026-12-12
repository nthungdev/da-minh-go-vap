# Da Minh Go Vap

## Getting Started

It is recommended to use [pnpm](https://pnpm.io/) as the package manager for this project. Assuming you have Node, pnpm can be activated by running:

```bash
corepack enable pnpm
```

Install dependencies:

```bash
pnpm install
```

Generate PayloadCMS secret:

```bash
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```

### Environment Variables

Create a `.env.local` file in the root directory using the `.env.example` file as a template.

### Development

Run the MongoDB database:

```bash
pnpm db:up
```

Run the web app:

```bash
pnpm dev
```

Go to [http://localhost:3000](http://localhost:3000) to view the web app.
Go to [http://localhost:3000/admin](http://localhost:3000/admin) to view the Payload CMS admin panel. On first boot, you will need to populate from data via Payload CMS namely navbar and root page.

## Database Management

### Local Database Lifecycle

```bash
pnpm db:up
pnpm db:down
```

### Database Backup

Backup a database to `./tmp/backups/dump_<timestamp>.gz`:

```bash
# Using DB_BACKUP_URL environment variable
DB_BACKUP_URL="mongodb://admin:admin@localhost:27017/da-minh-go-vap?authSource=admin" pnpm db:backup

# Or passing the DB URL as an argument
pnpm db:backup "mongodb://admin:admin@localhost:27017/da-minh-go-vap?authSource=admin"
```

The backup dump will be saved as a compressed archive to `./tmp/backups/dump_YYYYMMDD_HHMMSS.gz`.

### Database Restore

Restore a database from a dump archive (drops existing collections in target DB before importing):

```bash
# Restore from the latest dump in ./tmp/backups
DB_RESTORE_URL="mongodb://admin:admin@localhost:27017/da-minh-go-vap?authSource=admin" pnpm db:restore

# Restore from a specific dump file
DB_RESTORE_URL="mongodb://admin:admin@localhost:27017/da-minh-go-vap?authSource=admin" pnpm db:restore ./tmp/backups/dump_20260823_184111.gz

# Or passing destination URL and dump file as arguments
pnpm db:restore "mongodb://admin:admin@localhost:27017/da-minh-go-vap?authSource=admin" ./tmp/backups/dump_20260823_184111.gz
```

> **Prerequisite:** Make sure MongoDB Database Tools (`mongodump` and `mongorestore`) are installed on your machine (`brew install mongodb-database-tools` on macOS).

## PayloadCMS

Whenever you make changes to the PayloadCMS configuration, you need to re-generate the types

```bash
pnpm generate
```

## Production

Production and staging run on Firebase App Hosting. See [docs/deployment.md](docs/deployment.md).

For editors adding keyword tooltips to Markdown posts, see [docs/keyword-tooltip.md](docs/keyword-tooltip.md).

For editors adding footnotes to Markdown posts, see [docs/markdown-footnotes.md](docs/markdown-footnotes.md).

For how locales map to URLs and how public pages are cached, see [docs/locale-routing.md](docs/locale-routing.md).

## Test environment

Create a [.env.test](.env.test) file using the [.env.example](.env.example) file as a template.

The Docker images build with `NODE_ENV=production`, so `.env.test` (test image) and `.env.production` (`docker/production`) must set `REVALIDATION_SECRET`, and any `NEXT_PUBLIC_BASE_URL` value must use `https://` unless it points to a loopback host (`localhost`, `127.0.0.1`, or `[::1]`). Otherwise the build fails environment validation (and at runtime `revalidatePath` refuses to send `REVALIDATION_SECRET` over plain HTTP to non-loopback hosts).

Run

```sh
MEDIA_PATH=<path/for/media> docker compose -f docker/test/compose.yml up -d --build
```

Note that `MEDIA_PATH` is relative to the compose file.

Test environment is similar to production without SSL/HTTPS and with isolated db. Test environment is opened on port 3001.
