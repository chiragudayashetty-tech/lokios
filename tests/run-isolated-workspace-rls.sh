#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
image=postgres:16-alpine
docker image inspect "$image" >/dev/null
container=$(docker run -d --rm --network none --tmpfs /var/lib/postgresql/data:rw,size=256m -e POSTGRES_HOST_AUTH_METHOD=trust "$image")
trap 'docker stop "$container" >/dev/null' EXIT
for attempt in {1..45}; do
  if docker exec "$container" pg_isready -U postgres -h 127.0.0.1 >/dev/null 2>&1; then
    sed '/^\\ir /{
      r supabase/migrations/20261218_workspace_documents.sql
      d
    }' tests/isolated-workspace-rls.sql |
      docker exec -i "$container" psql -U postgres -v ON_ERROR_STOP=1
    exit
  fi
  sleep 1
done
echo 'Disposable PostgreSQL did not start' >&2
exit 1
