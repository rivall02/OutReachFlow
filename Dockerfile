FROM node:24-bookworm-slim

ENV PLAYWRIGHT_BROWSERS_PATH=/ms-playwright
WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci
RUN npx playwright install --with-deps chromium

COPY . .
RUN npm run build \
    && mkdir -p /app/data /app/uploads /app/evidence \
    && chown -R node:node /app /ms-playwright

USER node
EXPOSE 3000
CMD ["sh", "-c", "node scripts/check-deploy.mjs && npm run start -- -H 0.0.0.0"]
