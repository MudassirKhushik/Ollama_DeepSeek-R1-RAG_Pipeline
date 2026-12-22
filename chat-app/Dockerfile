FROM node:20-slim
ENV NODE_ENV=production
WORKDIR /app
COPY package*.json ./
RUN npm ci --omit=dev
COPY server.js app.js demo-replies.js ./
COPY public ./public
USER node
EXPOSE 8501
CMD ["node", "server.js"]
