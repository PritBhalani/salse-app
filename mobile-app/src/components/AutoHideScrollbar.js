import React, { useRef, useState, useCallback, useEffect } from 'react';
import { Animated, StyleSheet, View } from 'react-native';

/**
 * Reusable scroll-tracking hook for a sleek auto-hiding scrollbar overlay.
 * Appears immediately when the user scrolls and fades out automatically when scrolling stops.
 */
export function useAutoHideScrollbar({ hideDelayMs = 850, minThumbHeight = 36 } = {}) {
  const opacity = useRef(new Animated.Value(0)).current;
  const hideTimerRef = useRef(null);
  const metricsRef = useRef({
    contentHeight: 0,
    viewportHeight: 0,
    offsetY: 0,
  });
  const [thumb, setThumb] = useState({ top: 0, height: 0, visible: false });

  const recalc = useCallback(() => {
    const { contentHeight, viewportHeight, offsetY } = metricsRef.current;
    if (viewportHeight <= 0 || contentHeight <= viewportHeight + 6) {
      setThumb((prev) => (prev.visible ? { top: 0, height: 0, visible: false } : prev));
      return false;
    }
    const trackHeight = Math.max(0, viewportHeight - 12);
    const ratio = viewportHeight / contentHeight;
    const height = Math.max(minThumbHeight, Math.min(trackHeight, Math.round(trackHeight * ratio)));
    const maxOffset = Math.max(1, contentHeight - viewportHeight);
    const clampedOffset = Math.max(0, Math.min(maxOffset, offsetY));
    const maxTop = Math.max(0, trackHeight - height);
    const top = Math.round((clampedOffset / maxOffset) * maxTop);

    setThumb({ top, height, visible: true });
    return true;
  }, [minThumbHeight]);

  const showAndScheduleHide = useCallback(() => {
    if (hideTimerRef.current) {
      clearTimeout(hideTimerRef.current);
      hideTimerRef.current = null;
    }

    Animated.timing(opacity, {
      toValue: 1,
      duration: 140,
      useNativeDriver: true,
    }).start();

    hideTimerRef.current = setTimeout(() => {
      Animated.timing(opacity, {
        toValue: 0,
        duration: 340,
        useNativeDriver: true,
      }).start();
    }, hideDelayMs);
  }, [opacity, hideDelayMs]);

  useEffect(() => {
    return () => {
      if (hideTimerRef.current) clearTimeout(hideTimerRef.current);
    };
  }, []);

  const onScroll = useCallback(
    (e) => {
      const native = e?.nativeEvent;
      if (!native) return;
      metricsRef.current.offsetY = native.contentOffset?.y ?? 0;
      if (native.contentSize?.height) metricsRef.current.contentHeight = native.contentSize.height;
      if (native.layoutMeasurement?.height) {
        metricsRef.current.viewportHeight = native.layoutMeasurement.height;
      }
      if (recalc()) {
        showAndScheduleHide();
      }
    },
    [recalc, showAndScheduleHide]
  );

  const onContentSizeChange = useCallback(
    (_w, h) => {
      metricsRef.current.contentHeight = h || 0;
      recalc();
    },
    [recalc]
  );

  const onLayout = useCallback(
    (e) => {
      const h = e?.nativeEvent?.layout?.height || 0;
      metricsRef.current.viewportHeight = h;
      recalc();
    },
    [recalc]
  );

  const reset = useCallback(() => {
    metricsRef.current.offsetY = 0;
    recalc();
    if (hideTimerRef.current) clearTimeout(hideTimerRef.current);
    opacity.setValue(0);
  }, [opacity, recalc]);

  return {
    scrollbarProps: {
      opacity,
      thumb,
    },
    scrollHandlers: {
      onScroll,
      onContentSizeChange,
      onLayout,
      scrollEventThrottle: 16,
      showsVerticalScrollIndicator: false,
    },
    reset,
  };
}

/**
 * Overlay scrollbar pill — non-interactive (pointerEvents="none"), matches dark theme.
 */
export function AutoHideScrollbar({ opacity, thumb, right = 3 }) {
  if (!thumb?.visible || thumb.height <= 0) return null;

  return (
    <View style={[styles.track, { right }]} pointerEvents="none">
      <Animated.View
        style={[
          styles.thumb,
          {
            opacity,
            height: thumb.height,
            transform: [{ translateY: thumb.top }],
          },
        ]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  track: {
    position: 'absolute',
    top: 6,
    bottom: 6,
    width: 6,
    zIndex: 50,
    alignItems: 'center',
  },
  thumb: {
    width: 4,
    borderRadius: 99,
    backgroundColor: 'rgba(148, 163, 184, 0.85)',
    borderWidth: 0.5,
    borderColor: 'rgba(15, 23, 42, 0.45)',
  },
});
