FROM mcr.microsoft.com/playwright:v1.57.0-noble

WORKDIR /app
ENV NODE_ENV=production
ENV PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1
ENV NO_OPEN=1

COPY package.json ./
RUN npm install --omit=dev

COPY . .
EXPOSE 10000

CMD ["node", "server.cjs"]
