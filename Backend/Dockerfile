
# Use Node.js 22 on Debian Linux
FROM node:22-bookworm-slim

# Install OpenSSL for Prisma-related compatibility
RUN apt-get update \
    && apt-get install -y --no-install-recommends openssl ca-certificates \
    && rm -rf /var/lib/apt/lists/*

# Application directory inside the container
WORKDIR /app

# Copy dependency files first for build caching
COPY package.json package-lock.json ./

# Install exact dependencies from the lockfile
RUN npm ci

# Copy the application source and Prisma files
COPY . .

# Prisma CLI configuration may require a URL
# while generating the client; no live DB is contacted
RUN DATABASE_URL="postgresql://build:build@localhost:5432/build" \
    DIRECT_URL="postgresql://build:build@localhost:5432/build" \
    npx prisma generate

# Environment for production execution
ENV NODE_ENV=production

# Document the internal Express port
EXPOSE 3000

# Use the non-root Node user
RUN chown -R node:node /app
USER node

# Launch your existing production script
CMD ["npm", "start"]
