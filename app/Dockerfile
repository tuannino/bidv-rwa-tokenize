FROM node:20-alpine AS deps
WORKDIR /repo

RUN apk add --no-cache python3 make g++ libc6-compat

COPY app/package.json app/package-lock.json ./app/
COPY packages/shared ./packages/shared
WORKDIR /repo/app
RUN npm ci --no-audit --no-fund

FROM node:20-alpine AS builder
WORKDIR /repo
COPY --from=deps /repo/app/node_modules ./app/node_modules
COPY packages/shared ./packages/shared
COPY app ./app
WORKDIR /repo/app

ARG NEXT_PUBLIC_RPC_HARDHAT=http://localhost:8545
ARG NEXT_PUBLIC_RPC_EVM=
ARG NEXT_PUBLIC_DEFAULT_CHAIN=mock
ENV NEXT_PUBLIC_RPC_HARDHAT=$NEXT_PUBLIC_RPC_HARDHAT \
    NEXT_PUBLIC_RPC_EVM=$NEXT_PUBLIC_RPC_EVM \
    NEXT_PUBLIC_DEFAULT_CHAIN=$NEXT_PUBLIC_DEFAULT_CHAIN \
    NEXT_TELEMETRY_DISABLED=1

ENV NODE_OPTIONS=--max-old-space-size=1280 \
    NEXT_SKIP_TYPECHECK=1

RUN npm run build

FROM node:20-alpine AS runner
WORKDIR /repo/app
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1

COPY --from=builder /repo/app/node_modules ./node_modules
COPY --from=builder /repo/app/.next ./.next
COPY --from=builder /repo/app/public ./public
COPY --from=builder /repo/app/package.json ./package.json
COPY --from=builder /repo/app/next.config.ts ./next.config.ts
COPY --from=builder /repo/app/prisma ./prisma
COPY --from=builder /repo/packages/shared /repo/packages/shared

EXPOSE 3000
CMD ["npm", "run", "start"]
