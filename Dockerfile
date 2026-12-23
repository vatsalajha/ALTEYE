FROM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
COPY scripts/prepare-map.mjs scripts/
RUN npm ci
COPY . .
# Builds the search database from data/, then the site. Needs about 3 GB of memory.
ENV NODE_OPTIONS=--max-old-space-size=3072
RUN STANDALONE=1 npm run build

FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production PORT=3000 HOSTNAME=0.0.0.0 RECORDS_DB=/app/records.db CIVIC_DB=file:/data/civic.db LOG_KEY_FILE=/data/log.key
COPY --from=build /app/.next/standalone ./
COPY --from=build /app/.next/static ./.next/static
COPY --from=build /app/public ./public
COPY --from=build /app/.data/records.db ./records.db
RUN mkdir /data && chown node /data
USER node
# Reports, funds and the log's key live here. Keep this volume and back it up.
VOLUME /data
EXPOSE 3000
HEALTHCHECK CMD wget -qO- http://localhost:3000/api/health || exit 1
CMD ["node", "server.js"]
