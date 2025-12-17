# Build Stage for Frontend
FROM node:20-alpine AS frontend-builder
WORKDIR /app/frontend
# Copy frontend dependency definitions
COPY frontend/package*.json ./
# Install dependencies
RUN npm ci
# Copy frontend source code
COPY frontend/ ./
# Build frontend
RUN npm run build

# Runtime Stage for Backend
FROM node:20-alpine
WORKDIR /app

# Copy backend dependency definitions
COPY package*.json ./
# Install production dependencies only
RUN npm ci --only=production

# Copy backend source code
COPY src/ ./src/
# Copy services seed file (if available)
COPY services_seed.csv ./services_seed.csv

# Copy built frontend from builder stage
COPY --from=frontend-builder /app/frontend/dist ./frontend/dist

# Create data directory for SQLite
RUN mkdir -p data

# Expose port
EXPOSE 3000

# Start application
CMD ["node", "src/index.mjs"]
