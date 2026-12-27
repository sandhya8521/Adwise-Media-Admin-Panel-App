# -----------------------------
# 1️⃣ Base Image (Lightweight)
# -----------------------------
FROM node:18-alpine AS base

WORKDIR /app

# Install system dependencies if needed (optional)
RUN apk add --no-cache libc6-compat

# -----------------------------
# 2️⃣ Dependencies Layer
# -----------------------------
FROM base AS deps

COPY package*.json ./

# Install only production dependencies
RUN npm install --only=production

# -----------------------------
# 3️⃣ Build Layer (optional future use)
# -----------------------------
FROM base AS build

COPY package*.json ./
RUN npm install

COPY . .

# -----------------------------
# 4️⃣ Final Production Image
# -----------------------------
FROM base AS runner

WORKDIR /app

ENV NODE_ENV=production

# Create non-root user (security best practice)
RUN addgroup -S nodejs && adduser -S nodeuser -G nodejs

# Copy only necessary files
COPY --from=deps /app/node_modules ./node_modules
COPY --from=build /app ./

# Change ownership
RUN chown -R nodeuser:nodejs /app

USER nodeuser

# Expose port
EXPOSE 5000

# Healthcheck (important for ECS)
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD wget --quiet --tries=1 --spider http://localhost:5000 || exit 1

# Start app
CMD ["node", "server.js"]