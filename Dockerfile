FROM eclipse-temurin:21-jre
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends nodejs npm ca-certificates && rm -rf /var/lib/apt/lists/*
COPY backend/package*.json ./backend/
RUN cd backend && npm install --omit=dev
COPY backend ./backend
COPY frontend ./frontend
# build frontend
RUN cd frontend && npm install && npm run build
ENV PORT=3000
ENV JAVA_HOME=/opt/java/openjdk
EXPOSE 3000
CMD ["node", "backend/src/index.js"]