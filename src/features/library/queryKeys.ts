/**
 * Cache key of the on-device library snapshot. The Library tab and the
 * catalog's per-publication badges read the same entry, so a change made in
 * one shows up in the other.
 */
export const libraryQueryKey = ["library", "snapshot"] as const;
