/**
 * The address to count a connection against, worked out as Express does for
 * requests: each trusted proxy appends the address it saw, so anything further
 * left was written by the client and cannot be believed.
 */
export function clientIp(req, trustedProxies) {
  const forwarded = String(req.headers['x-forwarded-for'] ?? '')
    .split(',')
    .map((part) => part.trim())
    .filter(Boolean);
  if (!trustedProxies || forwarded.length === 0) return req.socket.remoteAddress;
  return forwarded[Math.max(0, forwarded.length - trustedProxies)];
}
