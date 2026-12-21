import React, { useRef, useState, useCallback, useEffect, useMemo } from 'react';
import { Animated, PanResponder, StyleSheet, View } from 'react-native';

const TRACK_PADDING_V = 6;
const GRAB_WIDTH = 28; // Comfortable invisible hit zone for dragging the thumb

/**
 * Interactive auto-hiding fast-scrollbar hook for FlatList & ScrollView.
 * - Hidden when idle (pointerEvents="none" so right-side cards/buttons are never blocked).
 * - Appears immediately when the user scrolls OR drags the thumb.
 * - Dragging the thumb smoothly jumps/scrolls the list to any position (fast scroll).
 * - Fades out automatically after scrolling/dragging stops.
 */
export function useAutoHideScrollbar({ hideDelayMs = 1100, minThumbHeight = 42 } = {}) {
  const listRef = useRef(null);
  const opacity = useRef(new Animated.Value(0)).current;
  const hideTimerRef = useRef(null);
  const isVisibleRef = useRef(false);
  const isDraggingRef = useRef(false);
  const dragStartTopRef = useRef(0);

  const metricsRef = useRef({
    contentHeight: 0,
    viewportHeight: 0,
    offsetY: 0,
    trackHeight: 0,
    thumbHeight: minThumbHeight,
    thumbTop: 0,
  });

  const [thumb, setThumb] = useState({ top: 0, height: 0, visible: false, active: false });
  const [touchEnabled, setTouchEnabled] = useState(false);

  const cancelHideTimer = useCallback(() => {
    if (hideTimerRef.current) {
      clearTimeout(hideTimerRef.current);
      hideTimerRef.current = null;
    }
  }, []);

  const scheduleHide = useCallback(() => {
    cancelHideTimer();
    hideTimerRef.current = setTimeout(() => {
      if (isDraggingRef.current) return;
      Animated.timing(opacity, {
        toValue: 0,
        duration: 340,
        useNativeDriver: true,
      }).start(({ finished }) => {
        if (finished && !isDraggingRef.current) {
          isVisibleRef.current = false;
          setTouchEnabled(false);
        }
      });
    }, hideDelayMs);
  }, [cancelHideTimer, hideDelayMs, opacity]);

  const showBar = useCallback(() => {
    cancelHideTimer();
    if (!isVisibleRef.current) {
      isVisibleRef.current = true;
      setTouchEnabled(true);
    }
    Animated.timing(opacity, {
      toValue: 1,
      duration: 130,
      useNativeDriver: true,
    }).start();
  }, [cancelHideTimer, opacity]);

  const recalc = useCallback(
    (forceActive = null) => {
      const { contentHeight, viewportHeight, offsetY } = metricsRef.current;
      if (viewportHeight <= 0 || contentHeight <= viewportHeight + 6) {
        metricsRef.current.trackHeight = 0;
        metricsRef.current.thumbHeight = 0;
        metricsRef.current.thumbTop = 0;
        setThumb((prev) =>
          prev.visible ? { top: 0, height: 0, visible: false, active: false } : prev
        );
        return false;
      }

      const trackHeight = Math.max(0, viewportHeight - TRACK_PADDING_V * 2);
      const ratio = viewportHeight / contentHeight;
      const height = Math.max(minThumbHeight, Math.min(trackHeight, Math.round(trackHeight * ratio)));
      const maxOffset = Math.max(1, contentHeight - viewportHeight);
      const clampedOffset = Math.max(0, Math.min(maxOffset, offsetY));
      const maxTop = Math.max(0, trackHeight - height);
      const top = Math.round((clampedOffset / maxOffset) * maxTop);

      metricsRef.current.trackHeight = trackHeight;
      metricsRef.current.thumbHeight = height;
      metricsRef.current.thumbTop = top;

      setThumb({
        top,
        height,
        visible: true,
        active: forceActive !== null ? forceActive : isDraggingRef.current,
      });
      return true;
    },
    [minThumbHeight]
  );

  const scrollListToOffset = useCallback((targetOffset) => {
    const ref = listRef.current;
    if (!ref) return;
    if (typeof ref.scrollToOffset === 'function') {
      ref.scrollToOffset({ offset: targetOffset, animated: false });
    } else if (typeof ref.scrollTo === 'function') {
      ref.scrollTo({ y: targetOffset, animated: false });
    }
  }, []);

  const jumpToThumbTop = useCallback(
    (rawTop) => {
      const { contentHeight, viewportHeight, trackHeight, thumbHeight } = metricsRef.current;
      const maxTop = Math.max(1, trackHeight - thumbHeight);
      const clampedTop = Math.max(0, Math.min(maxTop, rawTop));
      const maxOffset = Math.max(0, contentHeight - viewportHeight);
      const targetOffset = (clampedTop / maxTop) * maxOffset;

      metricsRef.current.thumbTop = clampedTop;
      metricsRef.current.offsetY = targetOffset;

      setThumb({
        top: Math.round(clampedTop),
        height: thumbHeight,
        visible: true,
        active: true,
      });
      scrollListToOffset(targetOffset);
    },
    [scrollListToOffset]
  );

  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => isVisibleRef.current && metricsRef.current.trackHeight > 0,
        onMoveShouldSetPanResponder: () => isVisibleRef.current && metricsRef.current.trackHeight > 0,
        onPanResponderTerminationRequest: () => false,
        onPanResponderGrant: (evt) => {
          isDraggingRef.current = true;
          showBar();

          const touchY = Math.max(0, (evt?.nativeEvent?.locationY ?? 0) - TRACK_PADDING_V);
          const { thumbTop, thumbHeight, trackHeight } = metricsRef.current;
          const isOnThumb = touchY >= thumbTop - 16 && touchY <= thumbTop + thumbHeight + 16;

          if (isOnThumb) {
            dragStartTopRef.current = thumbTop;
          } else {
            // Tapped elsewhere on the track: jump centered under finger immediately
            const maxTop = Math.max(0, trackHeight - thumbHeight);
            const centered = Math.max(0, Math.min(maxTop, touchY - thumbHeight / 2));
            dragStartTopRef.current = centered;
            jumpToThumbTop(centered);
          }

          setThumb((prev) => ({ ...prev, active: true }));
        },
        onPanResponderMove: (_evt, gestureState) => {
          if (!isDraggingRef.current) return;
          jumpToThumbTop(dragStartTopRef.current + gestureState.dy);
        },
        onPanResponderRelease: () => {
          isDraggingRef.current = false;
          setThumb((prev) => ({ ...prev, active: false }));
          scheduleHide();
        },
        onPanResponderTerminate: () => {
          isDraggingRef.current = false;
          setThumb((prev) => ({ ...prev, active: false }));
          scheduleHide();
        },
      }),
    [jumpToThumbTop, scheduleHide, showBar]
  );

  useEffect(() => {
    return () => cancelHideTimer();
  }, [cancelHideTimer]);

  const onScroll = useCallback(
    (e) => {
      if (isDraggingRef.current) return;
      const native = e?.nativeEvent;
      if (!native) return;
      metricsRef.current.offsetY = native.contentOffset?.y ?? 0;
      if (native.contentSize?.height) metricsRef.current.contentHeight = native.contentSize.height;
      if (native.layoutMeasurement?.height) {
        metricsRef.current.viewportHeight = native.layoutMeasurement.height;
      }
      if (recalc(false)) {
        showBar();
        scheduleHide();
      }
    },
    [recalc, scheduleHide, showBar]
  );

  const onContentSizeChange = useCallback(
    (_w, h) => {
      metricsRef.current.contentHeight = h || 0;
      if (!isDraggingRef.current) recalc();
    },
    [recalc]
  );

  const onLayout = useCallback(
    (e) => {
      metricsRef.current.viewportHeight = e?.nativeEvent?.layout?.height || 0;
      if (!isDraggingRef.current) recalc();
    },
    [recalc]
  );

  const reset = useCallback(() => {
    isDraggingRef.current = false;
    isVisibleRef.current = false;
    cancelHideTimer();
    metricsRef.current.offsetY = 0;
    metricsRef.current.thumbTop = 0;
    setTouchEnabled(false);
    opacity.setValue(0);
    recalc(false);
  }, [cancelHideTimer, opacity, recalc]);

  return {
    listRef,
    scrollbarProps: {
      opacity,
      thumb,
      touchEnabled,
      panHandlers: panResponder.panHandlers,
    },
    scrollHandlers: {
      ref: listRef,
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
 * Draggable overlay scrollbar pill.
 * - When hidden, pointerEvents="none" so product cards/buttons stay 100% clickable.
 * - When visible, dragging anywhere along the thumb/track fast-scrolls the list.
 */
export function AutoHideScrollbar({ opacity, thumb, touchEnabled, panHandlers, right = 0 }) {
  if (!thumb?.visible || thumb.height <= 0) return null;

  return (
    <Animated.View
      style={[
        styles.touchTrack,
        {
          right,
          opacity,
        },
      ]}
      pointerEvents={touchEnabled ? 'box-only' : 'none'}
      {...panHandlers}
    >
      <View
        pointerEvents="none"
        style={[
          styles.visualTrack,
          thumb.active && styles.visualTrackActive,
        ]}
      />
      <View
        pointerEvents="none"
        style={[
          styles.thumb,
          thumb.active && styles.thumbActive,
          {
            height: thumb.height,
            transform: [{ translateY: thumb.top }],
          },
        ]}
      />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  touchTrack: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    width: GRAB_WIDTH,
    zIndex: 60,
    paddingTop: TRACK_PADDING_V,
    paddingBottom: TRACK_PADDING_V,
    alignItems: 'flex-end',
  },
  visualTrack: {
    position: 'absolute',
    top: TRACK_PADDING_V,
    bottom: TRACK_PADDING_V,
    right: 4,
    width: 4,
    borderRadius: 99,
    backgroundColor: 'rgba(148, 163, 184, 0.14)',
  },
  visualTrackActive: {
    right: 3,
    width: 6,
    backgroundColor: 'rgba(56, 189, 248, 0.22)',
  },
  thumb: {
    width: 5,
    marginRight: 3.5,
    borderRadius: 99,
    backgroundColor: 'rgba(148, 163, 184, 0.92)',
    borderWidth: 0.5,
    borderColor: 'rgba(15, 23, 42, 0.55)',
  },
  thumbActive: {
    width: 8,
    marginRight: 2,
    backgroundColor: '#38bdf8',
    borderColor: '#e0f2fe',
    elevation: 4,
  },
});
