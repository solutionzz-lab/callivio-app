import { redisSnapshotCache, type SnapshotCacheClient } from "@Callivio/domain";

import { getRedis } from "./redis";

export const getAdminSnapshotCache = (): SnapshotCacheClient => redisSnapshotCache(getRedis);

