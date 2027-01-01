FROM node:24-bookworm-slim AS build
WORKDIR /app
RUN npm install --global pnpm@10.34.11
COPY . .
RUN pnpm install --frozen-lockfile --ignore-scripts && node qa/build.mjs

FROM postgres:16-bookworm AS base
COPY --from=build /usr/local/bin/node /usr/local/bin/node
WORKDIR /app
ENV PATH="/usr/lib/postgresql/16/bin:$PATH"
COPY qa/cluster.sh qa/cluster.sh
USER postgres
ENTRYPOINT ["sh","qa/cluster.sh"]
CMD ["serve"]

FROM base AS checks
COPY --from=build --chown=postgres:postgres /app /app
RUN sh qa/cluster.sh check && touch /tmp/verified

FROM base AS runtime
COPY qa/launch.mjs /app/qa/launch.mjs
COPY lib/db/drizzle/0000_initial.sql /app/qa/initial.sql
COPY --from=checks /tmp/verified /app/verified
COPY --from=build /app/artifacts/api-server/dist/*.mjs artifacts/api-server/dist/
COPY --from=build /app/artifacts/thesis-tracker/dist/public artifacts/thesis-tracker/dist/public
ENV NODE_ENV=production PORT=8080 TT_CONTAINER=true
EXPOSE 8080
