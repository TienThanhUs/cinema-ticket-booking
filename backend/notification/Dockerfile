FROM node:22-alpine AS deps
WORKDIR /app
COPY package.json package-lock.json ./
COPY shared/package.json ./shared/
COPY frontend/package.json ./frontend/
COPY e2e/package.json ./e2e/
COPY backend/api/package.json ./backend/api/
COPY backend/payment/package.json ./backend/payment/
COPY backend/notification/package.json ./backend/notification/
RUN npm ci --omit=dev

FROM node:22-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production

COPY --from=deps /app/node_modules ./node_modules
COPY package.json ./
COPY shared ./shared
COPY backend/notification ./backend/notification

USER node
WORKDIR /app/backend/notification
EXPOSE 4002
CMD ["node", "src/index.js"]
