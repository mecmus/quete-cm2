FROM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build

FROM node:22-alpine AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev

FROM node:22-alpine AS run
WORKDIR /app
ENV NODE_ENV=production PORT=3000 DATA_DIR=/data
RUN addgroup -S -g 10001 app && adduser -S -u 10001 app -G app && mkdir /data && chown app:app /data
COPY --from=deps /app/node_modules ./node_modules
COPY --from=build /app/package.json ./
COPY --from=build /app/dist ./dist
COPY --from=build /app/scripts/sauvegarde.mjs ./scripts/
USER 10001:10001
VOLUME /data
EXPOSE 3000
CMD ["node", "dist/server/index.js"]
