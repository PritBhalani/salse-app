import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  Dimensions,
  Image,
  Modal,
  PanResponder,
  Pressable,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';

const { width: SCREEN_WIDTH, height: SCREEN_HEIGHT } = Dimensions.get('window');
const MIN_SCALE = 1;
const MAX_SCALE = 4;

const getTouchDistance = (touches) => {
  if (!touches || touches.length < 2) return 0;
  const dx = touches[0].pageX - touches[1].pageX;
  const dy = touches[0].pageY - touches[1].pageY;
  return Math.sqrt(dx * dx + dy * dy);
};

export const ImageZoomModal = ({ visible, photo, onClose }) => {
  const [zoomDisplay, setZoomDisplay] = useState(1);

  const scaleAnim = useRef(new Animated.Value(1)).current;
  const panAnim = useRef(new Animated.ValueXY({ x: 0, y: 0 })).current;

  const currentScale = useRef(1);
  const currentPan = useRef({ x: 0, y: 0 });
  const boxSize = useRef({
    width: SCREEN_WIDTH - 24,
    height: Math.min(SCREEN_HEIGHT * 0.58, 460),
  });
  const gestureRef = useRef({
    isPinching: false,
    initialDistance: 0,
    initialScale: 1,
    startPan: { x: 0, y: 0 },
    lastTapTime: 0,
  });

  const clampPan = (x, y, scale) => {
    const maxX = Math.max(0, ((scale - 1) * boxSize.current.width) / 2);
    const maxY = Math.max(0, ((scale - 1) * boxSize.current.height) / 2);
    return {
      x: Math.max(-maxX, Math.min(maxX, x)),
      y: Math.max(-maxY, Math.min(maxY, y)),
    };
  };

  const animateZoom = (targetScale, targetPan = currentPan.current) => {
    const clampedScale = Math.max(MIN_SCALE, Math.min(MAX_SCALE, targetScale));
    const clampedPan = clampedScale <= 1.02 ? { x: 0, y: 0 } : clampPan(targetPan.x, targetPan.y, clampedScale);

    currentScale.current = clampedScale;
    currentPan.current = clampedPan;
    setZoomDisplay(Number(clampedScale.toFixed(1)));

    Animated.parallel([
      Animated.spring(scaleAnim, {
        toValue: clampedScale,
        useNativeDriver: true,
        friction: 7,
        tension: 70,
      }),
      Animated.spring(panAnim, {
        toValue: clampedPan,
        useNativeDriver: true,
        friction: 7,
        tension: 70,
      }),
    ]).start();
  };

  const resetZoomImmediate = () => {
    currentScale.current = 1;
    currentPan.current = { x: 0, y: 0 };
    scaleAnim.setValue(1);
    panAnim.setValue({ x: 0, y: 0 });
    setZoomDisplay(1);
  };

  useEffect(() => {
    resetZoomImmediate();
  }, [visible, photo?.url]);

  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: (_, gs) =>
          gs.numberActiveTouches >= 2 || Math.abs(gs.dx) > 2 || Math.abs(gs.dy) > 2,
        onPanResponderTerminationRequest: () => false,
        onPanResponderGrant: (evt) => {
          const touches = evt.nativeEvent.touches;
          if (touches.length >= 2) {
            gestureRef.current.isPinching = true;
            gestureRef.current.initialDistance = getTouchDistance(touches) || 1;
            gestureRef.current.initialScale = currentScale.current;
          } else {
            gestureRef.current.isPinching = false;
            gestureRef.current.startPan = { ...currentPan.current };

            const now = Date.now();
            if (now - gestureRef.current.lastTapTime < 280) {
              gestureRef.current.lastTapTime = 0;
              const next = currentScale.current > 1.25 ? 1 : 2.5;
              animateZoom(next, { x: 0, y: 0 });
            } else {
              gestureRef.current.lastTapTime = now;
            }
          }
        },
        onPanResponderMove: (evt, gs) => {
          const touches = evt.nativeEvent.touches;
          if (touches.length >= 2) {
            const dist = getTouchDistance(touches);
            if (!gestureRef.current.isPinching || gestureRef.current.initialDistance <= 0) {
              gestureRef.current.isPinching = true;
              gestureRef.current.initialDistance = dist || 1;
              gestureRef.current.initialScale = currentScale.current;
              return;
            }
            const nextScale = Math.max(
              MIN_SCALE,
              Math.min(MAX_SCALE, gestureRef.current.initialScale * (dist / gestureRef.current.initialDistance))
            );
            currentScale.current = nextScale;
            scaleAnim.setValue(nextScale);

            const clamped = clampPan(currentPan.current.x, currentPan.current.y, nextScale);
            currentPan.current = clamped;
            panAnim.setValue(clamped);
          } else if (!gestureRef.current.isPinching && currentScale.current > 1.02) {
            const nextX = gestureRef.current.startPan.x + gs.dx;
            const nextY = gestureRef.current.startPan.y + gs.dy;
            const clamped = clampPan(nextX, nextY, currentScale.current);
            currentPan.current = clamped;
            panAnim.setValue(clamped);
          }
        },
        onPanResponderRelease: () => {
          gestureRef.current.isPinching = false;
          if (currentScale.current <= 1.05) {
            animateZoom(1, { x: 0, y: 0 });
          } else {
            setZoomDisplay(Number(currentScale.current.toFixed(1)));
          }
        },
        onPanResponderTerminate: () => {
          gestureRef.current.isPinching = false;
        },
      }),
    []
  );

  if (!photo) return null;

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      <View style={styles.backdrop}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />

        <View style={styles.container}>
          {/* Header with Title and Close Button */}
          <View style={styles.header}>
            <View style={{ flex: 1, paddingRight: 8 }}>
              <Text style={styles.productName} numberOfLines={2}>
                {photo.name || 'Product Photo'}
              </Text>
              {photo.brand ? (
                <Text style={styles.brandSubtitle}>
                  Brand: <Text style={styles.brandHighlight}>{photo.brand}</Text>
                  {photo.price ? `  •  ₹${photo.price}` : ''}
                </Text>
              ) : null}
            </View>

            <TouchableOpacity
              style={styles.closeBtn}
              onPress={onClose}
              hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
            >
              <Text style={styles.closeBtnText}>✕</Text>
            </TouchableOpacity>
          </View>

          {/* Interactive Pinch / Double-Tap / Pan Zoom Area */}
          <View
            style={styles.imageBox}
            onLayout={(e) => {
              const { width, height } = e.nativeEvent.layout;
              if (width > 0 && height > 0) {
                boxSize.current = { width, height };
              }
            }}
            {...panResponder.panHandlers}
          >
            <Animated.View
              style={[
                styles.animatedImageWrap,
                {
                  transform: [
                    { translateX: panAnim.x },
                    { translateY: panAnim.y },
                    { scale: scaleAnim },
                  ],
                },
              ]}
            >
              <Image
                source={{ uri: photo.url }}
                style={styles.largeImage}
                resizeMode="contain"
              />
            </Animated.View>

            {/* Floating Zoom Controls */}
            <View style={styles.zoomControls}>
              <TouchableOpacity
                style={styles.zoomBtn}
                onPress={() => animateZoom(currentScale.current - 0.5)}
                activeOpacity={0.75}
              >
                <Text style={styles.zoomBtnText}>−</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.zoomBadgeBtn}
                onPress={() => animateZoom(1, { x: 0, y: 0 })}
                activeOpacity={0.75}
              >
                <Text style={styles.zoomBadgeText}>{zoomDisplay.toFixed(1)}x</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.zoomBtn}
                onPress={() => animateZoom(currentScale.current + 0.5)}
                activeOpacity={0.75}
              >
                <Text style={styles.zoomBtnText}>+</Text>
              </TouchableOpacity>
            </View>
          </View>

          {/* Hint & Close Bar */}
          <TouchableOpacity style={styles.tapHint} onPress={onClose}>
            <Text style={styles.tapHintText}>
              Pinch or double-tap to zoom • Drag to move • Tap here to close
            </Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.9)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 12,
  },
  container: {
    width: SCREEN_WIDTH - 24,
    maxHeight: SCREEN_HEIGHT * 0.88,
    backgroundColor: '#111827',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#374151',
    overflow: 'hidden',
    elevation: 10,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: '#1f2937',
    backgroundColor: '#0f172a',
  },
  productName: {
    fontSize: 15,
    fontWeight: 'bold',
    color: '#ffffff',
  },
  brandSubtitle: {
    fontSize: 12,
    color: '#94a3b8',
    marginTop: 2,
  },
  brandHighlight: {
    color: '#38bdf8',
    fontWeight: '600',
  },
  closeBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#1e293b',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#475569',
  },
  closeBtnText: {
    color: '#ffffff',
    fontSize: 16,
    fontWeight: 'bold',
  },
  imageBox: {
    width: '100%',
    height: Math.min(SCREEN_HEIGHT * 0.58, 460),
    backgroundColor: '#030712',
    justifyContent: 'center',
    alignItems: 'center',
    overflow: 'hidden',
    position: 'relative',
  },
  animatedImageWrap: {
    width: '100%',
    height: '100%',
    padding: 10,
  },
  largeImage: {
    width: '100%',
    height: '100%',
  },
  zoomControls: {
    position: 'absolute',
    bottom: 12,
    right: 12,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(15, 23, 42, 0.88)',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#334155',
    padding: 4,
    gap: 4,
  },
  zoomBtn: {
    width: 30,
    height: 30,
    borderRadius: 10,
    backgroundColor: '#1e293b',
    alignItems: 'center',
    justifyContent: 'center',
  },
  zoomBtnText: {
    color: '#ffffff',
    fontSize: 18,
    fontWeight: 'bold',
    lineHeight: 20,
  },
  zoomBadgeBtn: {
    paddingHorizontal: 8,
    height: 30,
    borderRadius: 10,
    backgroundColor: 'rgba(2, 132, 199, 0.25)',
    borderWidth: 1,
    borderColor: 'rgba(56, 189, 248, 0.4)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  zoomBadgeText: {
    color: '#38bdf8',
    fontSize: 11,
    fontWeight: 'bold',
  },
  tapHint: {
    paddingVertical: 11,
    alignItems: 'center',
    backgroundColor: '#0f172a',
    borderTopWidth: 1,
    borderTopColor: '#1f2937',
  },
  tapHintText: {
    color: '#94a3b8',
    fontSize: 11,
    fontWeight: '500',
  },
});
