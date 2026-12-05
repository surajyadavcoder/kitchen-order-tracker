# Stage 1: build the React app
FROM node:22-slim AS client
WORKDIR /client
COPY client/package*.json ./
RUN npm ci
COPY client ./
RUN npm run build

# Stage 2: Node API that also serves the built app
FROM node:22-slim
WORKDIR /app
COPY package*.json ./
RUN npm ci --omit=dev
COPY src ./src
COPY --from=client /client/dist ./client/dist
ENV NODE_ENV=production PORT=4000 DB_PATH=/data/data.db
VOLUME /data
EXPOSE 4000
CMD ["node", "src/server.js"]
