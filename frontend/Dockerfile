FROM node:22-alpine AS builder
WORKDIR /app

COPY package.json package-lock.json ./
COPY shared/package.json ./shared/
COPY frontend/package.json ./frontend/
COPY e2e/package.json ./e2e/
COPY backend/api/package.json ./backend/api/
COPY backend/payment/package.json ./backend/payment/
COPY backend/notification/package.json ./backend/notification/
RUN npm ci

COPY shared ./shared
COPY frontend ./frontend

ARG VITE_API_URL=http://localhost:4000
ENV VITE_API_URL=$VITE_API_URL

RUN npm run build --workspace=@cinema/frontend

FROM nginx:alpine AS runner
COPY frontend/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=builder /app/frontend/dist /usr/share/nginx/html
EXPOSE 80
CMD ["nginx", "-g", "daemon off;"]
