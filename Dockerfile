FROM node:22-alpine

WORKDIR /app

COPY package.json ./
RUN npm install --only=production

COPY src ./src
COPY .env ./

EXPOSE 4000

CMD ["node", "src/index.js"]
