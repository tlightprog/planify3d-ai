'use client';
import React, { useCallback, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  TextInput,
  Alert,
} from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';
import { Colors, Spacing, BorderRadius, Typography } from '../constants/theme';
import { useFloorplan } from '../context/FloorplanContext';
import { MIN_CEILING_HEIGHT, MAX_CEILING_HEIGHT } from '../constants/config';

function clamp(val: number, min: number, max: number) {
  return Math.max(min, Math.min(max, val));
}

function StepInput({
  value, onChangeValue, min, max, step, unit, decimals = 1,
}: {
  value: number; onChangeValue: (v: number) => void;
  min: number; max: number; step: number; unit: string; decimals?: number;
}) {
  const fmt = (n: number) => n.toFixed(decimals);
  const [text, setText] = useState(fmt(value));

  const commit = (raw: string) => {
    const n = parseFloat(raw);
    if (!isNaN(n)) onChangeValue(clamp(n, min, max));
    setText(fmt(clamp(isNaN(n) ? value : n, min, max)));
  };

  const decrement = () => {
    const next = clamp(parseFloat((value - step).toFixed(2)), min, max);
    onChangeValue(next); setText(fmt(next)); Haptics.selectionAsync();
  };

  const increment = () => {
    const next = clamp(parseFloat((value + step).toFixed(2)), min, max);
    onChangeValue(next); setText(fmt(next)); Haptics.selectionAsync();
  };

  return (
    <View style={stepStyles.row}>
      <TouchableOpacity style={stepStyles.btn} onPress={decrement}>
        <Ionicons name="remove" size={18} color={Colors.text} />
      </TouchableOpacity>
      <View style={stepStyles.inputWrap}>
        <TextInput
          style={stepStyles.input}
          value={text}
          onChangeText={setText}
          onBlur={() => commit(text)}
          onSubmitEditing={() => commit(text)}
          keyboardType="decimal-pad"
          selectTextOnFocus
        />
        <Text style={stepStyles.unit}>{unit}</Text>
      </View>
      <TouchableOpacity style={stepStyles.btn} onPress={increment}>
        <Ionicons name="add" size={18} color={Colors.text} />
      </TouchableOpacity>
    </View>
  );
}

const stepStyles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm },
  btn: {
    width: 36, height: 36, borderRadius: BorderRadius.sm,
    backgroundColor: Colors.surfaceElevated, borderWidth: 1, borderColor: Colors.border,
    alignItems: 'center', justifyContent: 'center',
  },
  inputWrap: {
    flexDirection: 'row', alignItems: 'center',
    backgroundColor: Colors.surfaceHighlight, borderRadius: BorderRadius.sm,
    borderWidth: 1, borderColor: Colors.border,
    paddingHorizontal: Spacing.sm, minWidth: 80,
  },
  input: { color: Colors.text, fontSize: Typography.md, fontWeight: '600', textAlign: 'center', paddingVertical: 6, flex: 1 },
  unit: { color: Colors.textSecondary, fontSize: Typography.sm },
});

export default function EditorScreen() {
  const { floors, updateFloorCeiling, updateFloorRoomCeiling, updateFloorTotalArea } = useFloorplan();
  const readyFloors = floors.filter(f => f.floorplan != null);

  const handleCombinedAreaChange = useCallback((newTotalFt2: number) => {
    const newTotalM2 = newTotalFt2 / 10.7639;
    const oldTotalM2 = readyFloors.reduce((s, f) => s + (f.floorplan!.totalArea ?? 0), 0);
    readyFloors.forEach(f => {
      const ratio = oldTotalM2 > 0 ? (f.floorplan!.totalArea ?? 0) / oldTotalM2 : 1 / readyFloors.length;
      updateFloorTotalArea(f.id, newTotalM2 * ratio);
    });
  }, [readyFloors, updateFloorTotalArea]);

  const handleReset = () => {
    Alert.alert(
      'Reset all overrides',
      'Remove all per-room ceiling overrides across all floors?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Reset', style: 'destructive',
          onPress: () => {
            readyFloors.forEach(f => {
              f.floorplan!.rooms.forEach(r => {
                if (r.ceilingHeight !== undefined) {
                  updateFloorRoomCeiling(f.id, r.id, f.floorplan!.defaultCeilingHeight);
                }
              });
            });
            Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
          },
        },
      ],
    );
  };

  const handleApply = () => {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    router.back();
  };

  if (readyFloors.length === 0) {
    return (
      <SafeAreaView style={styles.safe}>
        <View style={styles.empty}>
          <Text style={styles.emptyText}>No floor plans loaded</Text>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safe}>
      {/* Top bar */}
      <View style={styles.topBar}>
        <TouchableOpacity onPress={() => router.back()} style={styles.iconBtn}>
          <Ionicons name="close" size={22} color={Colors.text} />
        </TouchableOpacity>
        <Text style={styles.title}>Edit Dimensions</Text>
        <TouchableOpacity onPress={handleReset} style={styles.resetBtn}>
          <Text style={styles.resetBtnText}>Reset</Text>
        </TouchableOpacity>
      </View>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        {/* Combined total — only shown when more than one floor */}
        {readyFloors.length > 1 && (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>All Floors Combined</Text>
            <View style={styles.card}>
              <View style={styles.cardRow}>
                <Text style={styles.cardLabel}>Total Area</Text>
                <StepInput
                  value={Math.round(readyFloors.reduce((s, f) => s + (f.floorplan!.totalArea ?? 0), 0) * 10.7639)}
                  onChangeValue={handleCombinedAreaChange}
                  min={50} max={100000} step={10} unit="ft²" decimals={0}
                />
              </View>
            </View>
          </View>
        )}

        {readyFloors.map((floor, floorIdx) => (
          <View key={floor.id} style={styles.floorSection}>
            {/* Floor header */}
            <View style={styles.floorHeader}>
              <View style={styles.floorBadge}>
                <Text style={styles.floorBadgeText}>{floorIdx}</Text>
              </View>
              <Text style={styles.floorTitle}>{floor.label}</Text>
            </View>

            {/* Ceiling height */}
            <View style={styles.section}>
              <Text style={styles.sectionTitle}>Ceiling Height</Text>
              <View style={styles.card}>
                <View style={styles.cardRow}>
                  <View>
                    <Text style={styles.cardLabel}>Default for this floor</Text>
                    <Text style={styles.cardHint}>
                      Min {(MIN_CEILING_HEIGHT * 3.28084).toFixed(1)} ft · Max {(MAX_CEILING_HEIGHT * 3.28084).toFixed(1)} ft
                    </Text>
                  </View>
                  <StepInput
                    value={parseFloat((floor.floorplan!.defaultCeilingHeight * 3.28084).toFixed(1))}
                    onChangeValue={(v) => updateFloorCeiling(floor.id, v / 3.28084)}
                    min={parseFloat((MIN_CEILING_HEIGHT * 3.28084).toFixed(1))}
                    max={parseFloat((MAX_CEILING_HEIGHT * 3.28084).toFixed(1))}
                    step={0.1} unit="ft"
                  />
                </View>
              </View>
            </View>

            {/* Building overview */}
            {(floor.floorplan!.buildingWidth || floor.floorplan!.buildingLength || floor.floorplan!.totalArea) && (
              <View style={styles.section}>
                <Text style={styles.sectionTitle}>Building Overview</Text>
                <View style={styles.card}>
                  {floor.floorplan!.buildingWidth != null && (
                    <View style={styles.cardRow}>
                      <Text style={styles.cardLabel}>Width</Text>
                      <Text style={styles.cardValue}>{(floor.floorplan!.buildingWidth * 3.28084).toFixed(1)} ft</Text>
                    </View>
                  )}
                  {floor.floorplan!.buildingLength != null && (
                    <View style={[styles.cardRow, styles.cardRowBorder]}>
                      <Text style={styles.cardLabel}>Length</Text>
                      <Text style={styles.cardValue}>{(floor.floorplan!.buildingLength * 3.28084).toFixed(1)} ft</Text>
                    </View>
                  )}
                  {floor.floorplan!.totalArea != null && (
                    <View style={[styles.cardRow, styles.cardRowBorder]}>
                      <Text style={styles.cardLabel}>Total Area</Text>
                      <StepInput
                        value={Math.round(floor.floorplan!.totalArea * 10.7639)}
                        onChangeValue={(v) => updateFloorTotalArea(floor.id, v / 10.7639)}
                        min={50} max={50000} step={10} unit="ft²" decimals={0}
                      />
                    </View>
                  )}
                </View>
              </View>
            )}

            {/* Per-room overrides */}
            <View style={styles.section}>
              <Text style={styles.sectionTitle}>Room Overrides</Text>
              {floor.floorplan!.rooms.map(room => (
                <View key={room.id} style={[styles.card, { marginBottom: Spacing.xs }]}>
                  <View style={styles.cardRow}>
                    <View style={styles.roomLabel}>
                      <View style={[styles.roomDot, { backgroundColor: room.color }]} />
                      <View>
                        <Text style={styles.cardLabel}>{room.name}</Text>
                        {room.area != null && <Text style={styles.cardHint}>{Math.round(room.area * 10.7639)} ft²</Text>}
                      </View>
                    </View>
                    <StepInput
                      value={parseFloat(((room.ceilingHeight ?? floor.floorplan!.defaultCeilingHeight) * 3.28084).toFixed(1))}
                      onChangeValue={(v) => updateFloorRoomCeiling(floor.id, room.id, v / 3.28084)}
                      min={parseFloat((MIN_CEILING_HEIGHT * 3.28084).toFixed(1))}
                      max={parseFloat((MAX_CEILING_HEIGHT * 3.28084).toFixed(1))}
                      step={0.1} unit="ft"
                    />
                  </View>
                  {room.ceilingHeight !== undefined && room.ceilingHeight !== floor.floorplan!.defaultCeilingHeight && (
                    <View style={styles.overrideBadge}>
                      <Ionicons name="alert-circle-outline" size={12} color={Colors.warning} />
                      <Text style={styles.overrideText}>Custom override active</Text>
                    </View>
                  )}
                </View>
              ))}
            </View>
          </View>
        ))}

        <View style={styles.callout}>
          <Ionicons name="information-circle-outline" size={16} color={Colors.secondary} />
          <Text style={styles.calloutText}>
            Changes update the 3D model immediately when you tap "Apply & View".
          </Text>
        </View>
      </ScrollView>

      <View style={styles.footer}>
        <TouchableOpacity style={styles.applyBtn} onPress={handleApply} activeOpacity={0.85}>
          <Ionicons name="checkmark-circle" size={20} color={Colors.textInverse} />
          <Text style={styles.applyBtnText}>Apply & View</Text>
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: Colors.background },

  topBar: {
    flexDirection: 'row', alignItems: 'center',
    paddingHorizontal: Spacing.md, paddingVertical: Spacing.sm, gap: Spacing.sm,
    borderBottomWidth: 1, borderColor: Colors.borderSubtle,
  },
  iconBtn: { padding: 4 },
  title: { flex: 1, color: Colors.text, fontSize: Typography.md, fontWeight: '700' },
  resetBtn: { paddingHorizontal: Spacing.sm, paddingVertical: 4 },
  resetBtnText: { color: Colors.accent, fontSize: Typography.sm, fontWeight: '500' },

  scroll: { flex: 1 },
  scrollContent: { padding: Spacing.md, paddingBottom: 100 },

  floorSection: { marginBottom: Spacing.xl },
  floorHeader: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm, marginBottom: Spacing.sm },
  floorBadge: {
    width: 22, height: 22, borderRadius: 11,
    backgroundColor: Colors.primary, alignItems: 'center', justifyContent: 'center',
  },
  floorBadgeText: { color: Colors.textInverse, fontSize: 11, fontWeight: '700' },
  floorTitle: { color: Colors.text, fontSize: Typography.md, fontWeight: '700' },

  section: { marginBottom: Spacing.md },
  sectionTitle: {
    color: Colors.textSecondary, fontSize: Typography.xs, fontWeight: '700',
    marginBottom: Spacing.xs, textTransform: 'uppercase', letterSpacing: 0.5,
  },

  card: { backgroundColor: Colors.surface, borderRadius: BorderRadius.md, borderWidth: 1, borderColor: Colors.border, overflow: 'hidden' },
  cardRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: Spacing.md },
  cardRowBorder: { borderTopWidth: 1, borderColor: Colors.borderSubtle },
  cardLabel: { color: Colors.text, fontSize: Typography.sm, fontWeight: '500' },
  cardHint: { color: Colors.textTertiary, fontSize: Typography.xs, marginTop: 2 },
  cardValue: { color: Colors.textSecondary, fontSize: Typography.sm },

  roomLabel: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm },
  roomDot: { width: 10, height: 10, borderRadius: 5 },

  overrideBadge: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: Spacing.md, paddingBottom: Spacing.sm },
  overrideText: { color: Colors.warning, fontSize: Typography.xs },

  callout: {
    flexDirection: 'row', alignItems: 'flex-start', gap: Spacing.sm,
    backgroundColor: Colors.secondaryGlow, borderRadius: BorderRadius.md,
    borderWidth: 1, borderColor: Colors.secondary + '30', padding: Spacing.md,
  },
  calloutText: { color: Colors.textSecondary, fontSize: Typography.xs, flex: 1, lineHeight: 18 },

  footer: { padding: Spacing.md, borderTopWidth: 1, borderColor: Colors.borderSubtle, backgroundColor: Colors.background },
  applyBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    gap: Spacing.sm, paddingVertical: Spacing.md, borderRadius: BorderRadius.lg,
    backgroundColor: Colors.primary,
  },
  applyBtnText: { color: Colors.textInverse, fontSize: Typography.md, fontWeight: '700' },

  empty: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  emptyText: { color: Colors.textSecondary },
});
