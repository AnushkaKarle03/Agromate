const buckets = new Map();
const MAX_BUCKETS = 10_000;

export function rateLimit({ windowMs, max, message = "Too many requests. Please try again later." }) {
  return (req, res, next) => {
    if (process.env.NODE_ENV === "test") return next();
    const now = Date.now();
    const key = `${req.ip}:${req.baseUrl}${req.path}`;
    let bucket = buckets.get(key);
    if (!bucket || bucket.resetAt <= now) {
      if (buckets.size >= MAX_BUCKETS) {
        for (const [bucketKey, item] of buckets) {
          if (item.resetAt <= now) buckets.delete(bucketKey);
        }
        if (buckets.size >= MAX_BUCKETS) {
          return res.status(503).json({ error: "Request capacity temporarily unavailable." });
        }
      }
      bucket = { count: 0, resetAt: now + windowMs };
      buckets.set(key, bucket);
    }

    bucket.count += 1;
    if (bucket.count > max) {
      res.set("Retry-After", String(Math.max(1, Math.ceil((bucket.resetAt - now) / 1000))));
      return res.status(429).json({ error: message });
    }
    return next();
  };
}
