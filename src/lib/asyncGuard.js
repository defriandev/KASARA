/**
 * Creates a monotonic request ticket guard so stale async responses from older
 * selections (e.g. rapid month switching) are ignored once a newer request starts.
 */
export function createLatestRequestGuard() {
  let latestId = 0;

  return {
    next() {
      latestId += 1;
      const ticketId = latestId;
      return {
        isLatest: () => ticketId === latestId,
      };
    },
    invalidate() {
      latestId += 1;
    },
  };
}
