FROM node:22-slim
WORKDIR /app
COPY package*.json ./
RUN npm install --omit=dev
COPY api ./api
COPY src/domain.mjs ./src/domain.mjs
ENV NODE_ENV=production
USER node
EXPOSE 8080
CMD ["node","api/server.mjs"]
