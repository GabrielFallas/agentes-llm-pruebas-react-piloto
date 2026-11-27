# Imagen del agente v3: copia depurada de MesaFácil (6cfe042) + dependencias + Chromium + Playwright MCP.
# El agente (bucle mínimo) corre en el anfitrión y ejecuta sus comandos aquí con `docker exec`.
FROM mcr.microsoft.com/playwright:v1.63.0-noble
RUN apt-get update && apt-get install -y --no-install-recommends git curl ca-certificates && rm -rf /var/lib/apt/lists/*
WORKDIR /work
COPY . /work
RUN npm ci --no-audit --no-fund && npm run db:generate
ARG PLAYWRIGHT_MCP=@playwright/mcp@latest
RUN npm install -g --no-audit --no-fund ${PLAYWRIGHT_MCP} && npm ls -g --depth=0 > /opt/versiones-globales.txt
RUN git init -q && git add -A && git -c user.email=arnes@local -c user.name=arnes commit -qm "base 6cfe042" \
 && mkdir -p tarea
COPY --from=arnes preparar.sh playwright-mcp.sh /opt/arnes/
RUN chmod +x /opt/arnes/*.sh
CMD ["sleep", "infinity"]
