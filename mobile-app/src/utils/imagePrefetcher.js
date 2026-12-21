import { useRef, useEffect } from 'react';
import { Image, Platform } from 'react-native';

/**
 * Instagram Reels-style Sliding-Window Image Prefetcher.
 *
 * How it works:
 * - Maintains a concurrency-limited queue (max 4 simultaneous requests on mobile)
 *   so weak 3G/4G networks never choke competing with visible images.
 * - Priority Window: when the user scrolls or jumps with the draggable scrollbar,
 *   images right around the viewport (12 behind, 24 ahead ≈ ~4–6 screens) jump
 *   immediately to the front of the HIGH-priority queue.
 * - Background Trickle: when the user is idle, remaining catalog images quietly
 *   preload in the background so fast scrolling later feels instant.
 * - Respects backend `Cache-Control: public, max-age=31536000, immutable` headers.
 */

const MAX_CONCURRENT = Platform.OS === 'web' ? 6 : 4;
const AHEAD_COUNT = 24;
const BEHIND_COUNT = 12;
const IMMEDIATE_WARMUP_COUNT = 24;
const MAX_RETRIES = 1;

const prefetchedUrls = new Set();
const inFlightUrls = new Set();
const failCounts = new Map();

let highQueue = []; // Replaced/re-prioritized on scroll jumps
let lowQueue = []; // Gentle background preload of full catalog
let activeCount = 0;
let drainScheduled = false;

const isValidImageUrl = (url) =>
  typeof url === 'string' && /^(https?:\/\/)/i.test(url.trim());

const normalizeUrl = (url) => url.trim();

const shouldQueue = (url) => {
  if (!isValidImageUrl(url)) return false;
  const clean = normalizeUrl(url);
  if (prefetchedUrls.has(clean)) return false;
  if (inFlightUrls.has(clean)) return false;
  if ((failCounts.get(clean) || 0) > MAX_RETRIES) return false;
  return true;
};

const pickNextUrl = () => {
  while (highQueue.length > 0) {
    const candidate = highQueue.shift();
    if (shouldQueue(candidate)) return normalizeUrl(candidate);
  }
  while (lowQueue.length > 0) {
    const candidate = lowQueue.shift();
    if (shouldQueue(candidate)) return normalizeUrl(candidate);
  }
  return null;
};

const scheduleDrain = () => {
  if (drainScheduled) return;
  drainScheduled = true;
  setTimeout(() => {
    drainScheduled = false;
    drainQueue();
  }, 0);
};

const drainQueue = () => {
  while (activeCount < MAX_CONCURRENT) {
    const url = pickNextUrl();
    if (!url) break;

    activeCount += 1;
    inFlightUrls.add(url);

    Promise.resolve()
      .then(() => Image.prefetch(url))
      .then((ok) => {
        if (ok === false) {
          failCounts.set(url, (failCounts.get(url) || 0) + 1);
        } else {
          prefetchedUrls.add(url);
          failCounts.delete(url);
        }
      })
      .catch(() => {
        failCounts.set(url, (failCounts.get(url) || 0) + 1);
      })
      .finally(() => {
        inFlightUrls.delete(url);
        activeCount = Math.max(0, activeCount - 1);
        scheduleDrain();
      });
  }
};

/**
 * Re-prioritizes prefetching around the currently visible FlatList slice.
 * Immediately drops stale far-away high-priority items so weak-network bandwidth
 * focuses 100% on the user's current screen + next few screens ahead and behind.
 */
export function prefetchViewportWindow(items, startIndex, endIndex) {
  if (!Array.isArray(items) || items.length === 0) return;

  const safeStart = Math.max(0, Number.isFinite(startIndex) ? startIndex : 0);
  const safeEnd = Math.min(
    items.length - 1,
    Number.isFinite(endIndex) ? endIndex : Math.min(items.length - 1, safeStart + 8)
  );

  // Order closest-first: visible -> ahead (scroll direction) -> behind
  const nextHigh = [];
  const seen = new Set();

  const pushAt = (idx) => {
    if (idx < 0 || idx >= items.length) return;
    const raw = items[idx]?.imageUrl;
    if (!raw || !shouldQueue(raw)) return;
    const clean = normalizeUrl(raw);
    if (seen.has(clean)) return;
    seen.add(clean);
    nextHigh.push(clean);
  };

  // 1. Currently visible items first
  for (let i = safeStart; i <= safeEnd; i++) pushAt(i);
  // 2. Ahead buffer (next ~4–6 screens)
  for (let i = safeEnd + 1; i <= safeEnd + AHEAD_COUNT; i++) pushAt(i);
  // 3. Behind buffer (previous ~2–3 screens for smooth scroll-back)
  for (let i = safeStart - 1; i >= safeStart - BEHIND_COUNT; i--) pushAt(i);

  highQueue = nextHigh;
  drainQueue();
}

/**
 * Warms up the top products immediately and queues remaining catalog items
 * for low-priority background prefetching when idle.
 */
export function warmUpCatalogImages(items) {
  if (!Array.isArray(items) || items.length === 0) return;

  const firstBatch = [];
  const restBatch = [];
  const seen = new Set();

  for (let i = 0; i < items.length; i++) {
    const raw = items[i]?.imageUrl;
    if (!raw || !shouldQueue(raw)) continue;
    const clean = normalizeUrl(raw);
    if (seen.has(clean)) continue;
    seen.add(clean);
    if (firstBatch.length < IMMEDIATE_WARMUP_COUNT) {
      firstBatch.push(clean);
    } else {
      restBatch.push(clean);
    }
  }

  // Merge new high-priority warmup items without discarding an active scroll window
  highQueue = [...firstBatch, ...highQueue.filter((u) => !seen.has(u))];
  lowQueue = restBatch;
  drainQueue();
}

/**
 * React hook for FlatList catalog screens.
 * Keeps stable refs for onViewableItemsChanged & viewabilityConfig (required by RN FlatList).
 */
export function useCatalogImagePrefetch(items) {
  const itemsRef = useRef(items);
  itemsRef.current = items;

  useEffect(() => {
    if (Array.isArray(items) && items.length > 0) {
      warmUpCatalogImages(items);
    }
  }, [items]);

  const viewabilityConfig = useRef({
    itemVisiblePercentThreshold: 10,
    minimumViewTime: 60,
  }).current;

  const onViewableItemsChanged = useRef(({ viewableItems }) => {
    if (!Array.isArray(viewableItems) || viewableItems.length === 0) return;
    let minIdx = Infinity;
    let maxIdx = -1;
    for (let i = 0; i < viewableItems.length; i++) {
      const idx = viewableItems[i]?.index;
      if (typeof idx === 'number') {
        if (idx < minIdx) minIdx = idx;
        if (idx > maxIdx) maxIdx = idx;
      }
    }
    if (maxIdx >= 0 && Number.isFinite(minIdx)) {
      prefetchViewportWindow(itemsRef.current, minIdx, maxIdx);
    }
  }).current;

  return {
    viewabilityConfig,
    onViewableItemsChanged,
  };
}
