# Datahub

A datahub for collection data: the researcher application, its workspace
packages, and the container image a deployment runs. Search and the object
pages read an Elasticsearch index, written from a Tabulous delivery; community
enrichments are Nanopublications.

A fork of the Colonial Collections datahub
([colonial-heritage](https://github.com/colonial-heritage)), with no upstream
remote — the two have diverged.

## One codebase, one content folder per customer

Nothing in this repository belongs to one customer. A customer's name and
addresses, colours and font, logos, texts and pages live in that customer's
own content folder, in a repository of its own. The datahub is built against
one such folder at a time:

    npm run content -- <folder>

The command checks the folder and stops, naming every problem, when something
is wrong with it. A folder that passes is copied to `packages/content/current`,
which is not in the repository and is where the application reads from. Run it
once after cloning, and again after the content changed.

`packages/content/example` is the example folder; its README says what a
content folder holds. The tests always run against the example, whichever
folder is in use.

## Development

### Develop without Docker

#### Prerequisites

1. Node.js version 22
1. NPM version 10+

The following commands will run for all the workspaces. If you want to run a command for one workspace add the `-w` argument. For example, to add a package to the researcher app:

    npm install myPackage --save-exact -w researcher

#### Install packages

    npm install

#### Choose a content folder

    npm run content -- packages/content/example

#### Before pushing

    npm run verify

Runs everything CI runs, in CI's order — a content folder in use, lint, the RSC boundary check, tests,
compile, the enrichment scripts, and the production build — stopping at the
first failure and writing the whole output to `tmp/verify.log`. Two pushes on
2026-09-23 went red for things already true on disk; both would have been
caught here in a couple of minutes.

#### Run development server

    npm run dev

Open the datahub on [http://localhost:3001](http://localhost:3001).

#### Create production build (for testing locally)

Create the file `apps/researcher/.env.production.local` and set the endpoint URLs:

    SEARCH_ENDPOINT_URL=
    IMAGE_HOSTS=
    IMAGE_STORE_URL=
    NANOPUB_WRITE_ENDPOINT_URL=
    NANOPUB_WRITE_PROXY_ENDPOINT_URL=
    NANOPUB_SPARQL_ENDPOINT_URL=
    GEONAMES_USERNAME=

Then run:

    npm run build

#### Run production server (for testing locally)

    npm run start

### Develop with Docker

#### Install packages

    docker run --rm -it -v "$PWD":/app -w /app node:22 npm install --no-progress

#### Run container

    docker run --rm -it -v "$PWD":/app -w /app --env-file .env.local node:22 /bin/bash

#### Connect to the MySQL server

Add the environment variable `DATABASE_URL` to `apps/researcher/.env.local`. More information about connecting to the database is in the [database readme](packages/database/README.md).

#### Use the Nanopublications infrastructure for storing and retrieving user enrichments

Add the environment variables `NANOPUB_WRITE_ENDPOINT_URL`, `NANOPUB_WRITE_PROXY_ENDPOINT_URL` and `NANOPUB_SPARQL_ENDPOINT_URL` to `apps/researcher/.env.local`.

#### Run development server

    docker run --rm -it -v "$PWD":/app -w /app -p 3000:3000 -p 3001:3001 node:22 npm run dev

Open the datahub on [http://localhost:3001](http://localhost:3001).

#### Create production build (for testing locally)

Create the file `.env.production.local` in the root and set the endpoint URLs:

    SEARCH_ENDPOINT_URL=
    IMAGE_HOSTS=
    IMAGE_STORE_URL=
    NANOPUB_WRITE_ENDPOINT_URL=
    NANOPUB_WRITE_PROXY_ENDPOINT_URL=
    NANOPUB_SPARQL_ENDPOINT_URL=
    GEONAMES_USERNAME=

Then run:

    docker run --rm -it -v "$PWD":/app -w /app node:22 npm run build

#### Run production server (for testing locally)

    docker run --rm -it -v "$PWD":/app -w /app -p 3000:3000 -p 3001:3001 node:22 npm run start
