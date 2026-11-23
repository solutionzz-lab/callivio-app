import { redisSnapshotCache, type SnapshotCacheClient } from "@Callivio/domain";

import { createRedisConnection } from "@Callivio/jobs";

let store: ReturnType<typeof createRedisConnection> | undefined;

export function getWorkerSnapshotCache(): SnapshotCacheClient {
  if (!store) {
    store = createRedisConnection({ prefix: process.env.REDIS_PREFIX ?? "Callivio" });
    store.on("error", () => undefined);
  }
  const connection = store;
  return redisSnapshotCache(() => connection);
}

