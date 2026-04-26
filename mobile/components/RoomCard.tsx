'use client';
import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Colors, Spacing, BorderRadius, Typography } from '../constants/theme';
import { Room, FloorplanData } from '../types';

interface Props {
  room: Room;
  floorplan: FloorplanData;
  isSelected: boolean;
  onPress: () => void;
}

export default function RoomCard({ room, floorplan, isSelected, onPress }: Props) {
  const ceilH = room.ceilingHeight ?? floorplan.defaultCeilingHeight;
  const isOverride = room.ceilingHeight !== undefined && room.ceilingHeight !== floorplan.defaultCeilingHeight;

  return (
    <TouchableOpacity
      onPress={onPress}
      activeOpacity={0.75}
      style={[styles.card, isSelected && styles.cardSelected, { borderLeftColor: room.color }]}
    >
      <View style={[styles.colorStripe, { backgroundColor: room.color }]} />
      <View style={styles.content}>
        <Text style={styles.name} numberOfLines={1}>{room.name}</Text>
        <View style={styles.meta}>
          {room.area != null && (
            <View style={styles.metaItem}>
              <Ionicons name="square-outline" size={11} color={Colors.textTertiary} />
              <Text style={styles.metaText}>{room.area.toFixed(1)} m²</Text>
            </View>
          )}
          <View style={styles.metaItem}>
            <Ionicons name="arrow-up-outline" size={11} color={isOverride ? Colors.warning : Colors.textTertiary} />
            <Text style={[styles.metaText, isOverride && { color: Colors.warning }]}>
              {ceilH.toFixed(1)} m
            </Text>
          </View>
          {isOverride && (
            <View style={styles.overridePill}>
              <Text style={styles.overridePillText}>custom</Text>
            </View>
          )}
        </View>
      </View>
      {isSelected && (
        <Ionicons name="checkmark-circle" size={16} color={Colors.primary} style={styles.check} />
      )}
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.surface,
    borderRadius: BorderRadius.sm,
    borderWidth: 1,
    borderColor: Colors.border,
    borderLeftWidth: 3,
    overflow: 'hidden',
    marginBottom: Spacing.xs,
  },
  cardSelected: {
    backgroundColor: Colors.primaryGlow,
    borderColor: Colors.primary + '50',
  },
  colorStripe: { width: 3, alignSelf: 'stretch' },
  content: { flex: 1, paddingHorizontal: Spacing.sm, paddingVertical: Spacing.xs + 2 },
  name: { color: Colors.text, fontSize: Typography.sm, fontWeight: '600', marginBottom: 2 },
  meta: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm, flexWrap: 'wrap' },
  metaItem: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  metaText: { color: Colors.textSecondary, fontSize: Typography.xs },
  overridePill: {
    backgroundColor: Colors.warning + '20',
    borderRadius: BorderRadius.full,
    paddingHorizontal: 5, paddingVertical: 1,
  },
  overridePillText: { color: Colors.warning, fontSize: 9, fontWeight: '600' },
  check: { marginRight: Spacing.sm },
});
