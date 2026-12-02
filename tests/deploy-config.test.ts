import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (f: string) => readFileSync(new URL(`../${f}`, import.meta.url), "utf8");

test("fly.toml mounts the data volume and runs one suspending machine", () => {
  const fly = read("fly.toml");
  assert.match(fly, /app = 'sixth-man'/);
  assert.match(fly, /destination = '\/data'/);
  assert.match(fly, /DATA_DIR = '\/data'/);
  assert.match(fly, /auto_stop_machines = 'suspend'/);
  assert.match(fly, /path = '\/api\/health'/);
});

test("the nightly cron posts to /api/sync with the token", () => {
  const cron = read(".github/workflows/sync-cron.yml");
  assert.match(cron, /cron: '0 10 \* \* \*'/);
  assert.match(cron, /secrets\.SYNC_TOKEN/);
  assert.match(cron, /vars\.APP_URL/);
  assert.match(cron, /\/api\/sync/);
});

test("the image is Node 24 running the standalone server", () => {
  const docker = read("Dockerfile");
  assert.match(docker, /FROM node:24-slim/);
  assert.match(docker, /\.next\/standalone/);
});

test("the image includes public/ (the standalone build leaves it out), so the footer's Yahoo logo is served", () => {
  assert.match(read("Dockerfile"), /COPY --from=build \/app\/public \.\/public/);
});

test("the app (running as node) can write Next's resized-image cache, so headshots are resized once, not every view", () => {
  assert.match(read("Dockerfile"), /RUN mkdir -p \.next\/cache && chown -R node:node \.next\/cache/);
});

test("resized headshots live on the volume, so they survive deploys and restarts", () => {
  const entry = read("docker-entrypoint.sh");
  assert.match(entry, /mkdir -p "\$\{DATA_DIR:-\/data\}\/next-cache"/);
  assert.match(entry, /ln -sfn "\$\{DATA_DIR:-\/data\}\/next-cache" \/app\/\.next\/cache/);
});

test("DEPLOY.md warns that auto-suspend can interrupt the first backfill", () => {
  const deploy = read("DEPLOY.md");
  assert.match(deploy, /auto-suspend/);
  assert.match(deploy, /Sync now/);
  assert.match(deploy, /min_machines_running = 1/);
});
