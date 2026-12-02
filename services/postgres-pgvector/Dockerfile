# Opt-in PostGIS + pgvector image for LOCA Phase 4 Hybrid RAG.
# Build/apply only when ready via services/docker-compose.pgvector.yml after DB backup.
FROM postgis/postgis:16-3.4-alpine

ARG PGVECTOR_VERSION=v0.8.0

RUN apk add --no-cache --virtual .build-deps \
    build-base \
    ca-certificates \
    git \
  && git clone --branch "${PGVECTOR_VERSION}" --depth 1 https://github.com/pgvector/pgvector.git /tmp/pgvector \
  && cd /tmp/pgvector \
  && make OPTFLAGS="" with_llvm=no \
  && make OPTFLAGS="" with_llvm=no install \
  && cd / \
  && rm -rf /tmp/pgvector \
  && apk del .build-deps
