'use client';
import React, { useEffect, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Animated,
  Easing,
  ScrollView,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Colors, Spacing, BorderRadius, Typography } from '../constants/theme';
import { useFloorplan } from '../context/FloorplanContext';

export default function ProcessingScreen() {
  const { floors } = useFloorplan();

  const spinAnim  = useRef(new Animated.Value(0)).current;
  const pulseAnim = useRef(new Animated.Value(0.95)).current;

  useEffect(() => {
    Animated.loop(
      Animated.timing(spinAnim, { toValue: 1, duration: 1800, easing: Easing.linear, useNativeDriver: true }),
    ).start();
    Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnim, { toValue: 1.05, duration: 900, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
        Animated.timing(pulseAnim, { toValue: 0.95, duration: 900, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
      ]),
    ).start();
  }, []);

  const spin = spinAnim.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] });

  const pending = floors.filter(f => f.imageUri);
  const completedCount = pending.filter(f => f.floorplan || f.error).length;

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.container}>
        {/* Animated logo */}
        <View style={styles.logoWrap}>
          <Animated.View style={[styles.ring, styles.ring1, { transform: [{ rotate: spin }] }]} />
          <Animated.View style={[styles.ring, styles.ring2, { transform: [{ rotate: spin }, { scaleX: -1 }] }]} />
          <Animated.View style={{ transform: [{ scale: pulseAnim }] }}>
            <LinearGradient
              colors={[Colors.primary, Colors.secondary]}
              style={styles.logoCenter}
              start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}
            >
              <Ionicons name="cube" size={32} color={Colors.textInverse} />
            </LinearGradient>
          </Animated.View>
        </View>

        <Text style={styles.title}>Generating 3D Model</Text>
        <Text style={styles.subtitle}>
          Claude AI is analysing {pending.length === 1 ? 'your floor plan' : `${pending.length} floor plans`}
        </Text>

        {/* Per-floor progress */}
        <ScrollView style={styles.floorList} showsVerticalScrollIndicator={false}>
          {pending.map((floor) => {
            const isComplete = !!floor.floorplan;
            const hasError   = !!floor.error;
            const isActive   = floor.isProcessing && !isComplete && !hasError;

            return (
              <View key={floor.id} style={styles.floorRow}>
                <View style={[
                  styles.floorDot,
                  isComplete && styles.dotDone,
                  hasError   && styles.dotError,
                  isActive   && styles.dotActive,
                ]} />
                <View style={styles.floorText}>
                  <Text style={styles.floorLabel}>{floor.label}</Text>
                  <Text style={[
                    styles.floorStep,
                    isComplete && { color: Colors.primary },
                    hasError   && { color: Colors.warning },
                  ]}>
                    {hasError ? floor.error : isComplete ? 'Complete' : (floor.processingStep || 'Waiting…')}
                  </Text>
                </View>
                {isComplete && <Ionicons name="checkmark-circle" size={16} color={Colors.primary} />}
                {hasError   && <Ionicons name="alert-circle-outline" size={16} color={Colors.warning} />}
                {isActive   && <ActivityDots />}
              </View>
            );
          })}
        </ScrollView>

        {pending.length > 1 && (
          <Text style={styles.progress}>
            {completedCount} / {pending.length} floors processed
          </Text>
        )}
      </View>
    </SafeAreaView>
  );
}

function ActivityDots() {
  const dot1 = useRef(new Animated.Value(0.3)).current;
  const dot2 = useRef(new Animated.Value(0.3)).current;
  const dot3 = useRef(new Animated.Value(0.3)).current;

  useEffect(() => {
    const anim = (val: Animated.Value, delay: number) =>
      Animated.loop(
        Animated.sequence([
          Animated.delay(delay),
          Animated.timing(val, { toValue: 1, duration: 300, useNativeDriver: true }),
          Animated.timing(val, { toValue: 0.3, duration: 300, useNativeDriver: true }),
          Animated.delay(600 - delay),
        ]),
      );
    Animated.parallel([anim(dot1, 0), anim(dot2, 200), anim(dot3, 400)]).start();
  }, []);

  const dotStyle = (val: Animated.Value) => ({
    width: 4, height: 4, borderRadius: 2,
    backgroundColor: Colors.primary,
    opacity: val,
    marginHorizontal: 1,
  });

  return (
    <View style={{ flexDirection: 'row', alignItems: 'center' }}>
      <Animated.View style={dotStyle(dot1)} />
      <Animated.View style={dotStyle(dot2)} />
      <Animated.View style={dotStyle(dot3)} />
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: Colors.background },
  container: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: Spacing.xl },

  logoWrap: { width: 120, height: 120, alignItems: 'center', justifyContent: 'center', marginBottom: Spacing.xl },
  ring: { position: 'absolute', width: 110, height: 110, borderRadius: BorderRadius.full, borderWidth: 1.5 },
  ring1: { borderColor: Colors.primary, borderStyle: 'dashed', opacity: 0.4 },
  ring2: { borderColor: Colors.secondary, borderStyle: 'dashed', opacity: 0.25, width: 90, height: 90 },
  logoCenter: { width: 72, height: 72, borderRadius: BorderRadius.full, alignItems: 'center', justifyContent: 'center' },

  title: { color: Colors.text, fontSize: Typography.xl, fontWeight: '700', letterSpacing: -0.5, marginBottom: Spacing.xs },
  subtitle: { color: Colors.textSecondary, fontSize: Typography.sm, marginBottom: Spacing.xl, textAlign: 'center' },

  floorList: { width: '100%', maxWidth: 320, maxHeight: 220 },
  floorRow: {
    flexDirection: 'row', alignItems: 'center', gap: Spacing.sm,
    paddingVertical: Spacing.sm,
    borderBottomWidth: 1, borderColor: Colors.borderSubtle,
  },
  floorDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: Colors.textTertiary },
  dotActive: { backgroundColor: Colors.primary },
  dotDone:   { backgroundColor: Colors.primary },
  dotError:  { backgroundColor: Colors.warning },
  floorText: { flex: 1 },
  floorLabel: { color: Colors.text, fontSize: Typography.sm, fontWeight: '600' },
  floorStep:  { color: Colors.textTertiary, fontSize: Typography.xs, marginTop: 1 },

  progress: { color: Colors.textSecondary, fontSize: Typography.xs, marginTop: Spacing.md },
});
