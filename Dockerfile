FROM node:22-alpine
WORKDIR /app
COPY . .
RUN npm install --include=dev && npm run build
ENV NODE_ENV=production
USER node
CMD ["node","server/src/cluster.js"]
