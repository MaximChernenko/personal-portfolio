# The API image (story 4.1; AD-1, AD-20): the Fastify API with the static CMS
# export, built once in CI and deployed by digest. Configuration and secrets
# come from the environment at run time (docs/operations.md); none exists at
# build time, so dependency code run here never sees a credential.
#
# The build context is an allowlist (.dockerignore). Both stages use the same
# Node image, pinned by its multi-platform index digest.

FROM node:26.13.0-slim@sha256:5adad64f9a1fca2d51972caa65983634c8a774eb300d72b20f7f2a0f60368072 AS build
ENV CI=true NEXT_TELEMETRY_DISABLED=1
RUN npm install --global pnpm@12.18.0
WORKDIR /repo

# Manifests first: the frozen install of the API and the CMS (and the
# workspace packages they use) is cached until a manifest or the lockfile
# changes. The install hooks (.pnpmfile.cjs) are part of the lockfile's
# inputs: a frozen install refuses to run without them.
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml .pnpmfile.cjs ./
COPY apps/api/package.json apps/api/
COPY apps/cms/package.json apps/cms/
COPY apps/site/package.json apps/site/
COPY packages/contracts/package.json packages/contracts/
COPY packages/public-ui/package.json packages/public-ui/
RUN pnpm install --frozen-lockfile --filter "@portfolio/api..." --filter "@portfolio/cms..."

# The CMS build compiles for the declared browser targets (AD-17), not
# Next.js's defaults.
COPY .browserslistrc ./
COPY packages packages
COPY apps/api apps/api
COPY apps/cms apps/cms
RUN pnpm --filter @portfolio/contracts build \
  && pnpm --filter @portfolio/cms build \
  && pnpm --filter @portfolio/api build \
  && pnpm --filter @portfolio/api deploy --prod /deploy/api

FROM node:26.13.0-slim@sha256:5adad64f9a1fca2d51972caa65983634c8a774eb300d72b20f7f2a0f60368072
ENV NODE_ENV=production HOST=0.0.0.0 PORT=8080 CMS_STATIC_DIR=/app/cms
# glibc's allocator, for the image processing (story 15.1): two arenas, and
# blocks from 128 KiB up given back to the system as soon as they are freed.
# With the defaults the memory of one image is kept for the next, and grows
# until the container is killed (22 uploads reached 984 MB of 1 GiB; with these
# 548 MB, and 76 to 99 MB after each).
ENV MALLOC_ARENA_MAX=2 MALLOC_MMAP_THRESHOLD_=131072 MALLOC_TRIM_THRESHOLD_=131072
WORKDIR /app/api
# Owned by root and read-only to the runtime user. The API (dist/), its
# production dependencies and migrations/, which the migrate step runs from
# this same image: `node dist/adapters/db/migrate.js`.
COPY --from=build /deploy/api ./
COPY --from=build /repo/apps/cms/out /app/cms
USER node
EXPOSE 8080
CMD ["node", "dist/server.js"]
