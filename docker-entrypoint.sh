#!/bin/sh
set -e
mkdir -p "${DATA_DIR:-/data}"
# Next keeps resized headshots in .next/cache. Pointing it at the volume means each one is resized once and the copies
# survive deploys and restarts, instead of the small CPU redoing them after every deploy.
mkdir -p "${DATA_DIR:-/data}/next-cache"
rm -rf /app/.next/cache
ln -sfn "${DATA_DIR:-/data}/next-cache" /app/.next/cache
chown -R node:node "${DATA_DIR:-/data}"
exec setpriv --reuid=node --regid=node --init-groups "$@"
