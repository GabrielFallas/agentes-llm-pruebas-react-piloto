#!/usr/bin/env bash
# Prepara una corrida: .env del backend, esquema y datos sembrados en la base de la corrida.
set -euo pipefail
cd /work
cat > backend/.env <<ENV
NODE_ENV=development
PORT=3001
TRUST_PROXY_HOPS=0
DATABASE_URL="${DATABASE_URL}"
JWT_SECRET=<redactado>
JWT_REFRESH_SECRET=<redactado>
SEED_PASSWORD=<redactado>
CORS_ORIGIN="http://localhost:3000,http://localhost:5173"
MAX_FILE_SIZE=5242880
UPLOAD_PATH="./uploads"
ENV
cd backend
npx prisma migrate deploy > /tmp/migrate.log 2>&1 || npx prisma db push --skip-generate >> /tmp/migrate.log 2>&1
npm run db:seed > /tmp/seed.log 2>&1
cd /work
# .env no debe aparecer como cambio del agente
grep -qxF 'backend/.env' .git/info/exclude || echo 'backend/.env' >> .git/info/exclude
echo listo
