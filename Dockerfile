FROM node:24-slim
WORKDIR /app
COPY package*.json ./
COPY web/package.json ./web/package.json
RUN npm ci --omit=dev --engine-strict
COPY api ./api
COPY src ./src
ENV PORT=8080
EXPOSE 8080
CMD ["node", "api/server.mjs"]
