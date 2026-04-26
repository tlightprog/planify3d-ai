'use client';
import React, { useCallback, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Image,
  ScrollView,
  Alert,
  Platform,
  TextInput,
} from 'react-native';
import { router } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import * as Haptics from 'expo-haptics';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Colors, Spacing, BorderRadius, Typography } from '../constants/theme';
import { useFloorplan } from '../context/FloorplanContext';
import { analyzeFloorplan } from '../lib/api';
import { FloorEntry } from '../types';

async function requestGalleryPermission() {
  if (Platform.OS === 'web') return true;
  const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (status !== 'granted') {
    Alert.alert('Permission needed', 'Please allow access to your photo library to import floor plans.');
    return false;
  }
  return true;
}

export default function HomeScreen() {
  const {
    floors, addFloor, removeFloor, setFloorImage, setFloorLabel, reset,
    setFloorProcessing, setFloorStep, setFloorFloorplan, setFloorError,
  } = useFloorplan();
  const [editingLabelId, setEditingLabelId] = useState<string | null>(null);

  const pickFromGallery = useCallback(async (floorId: string) => {
    const ok = await requestGalleryPermission();
    if (!ok) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      quality: 0.85,
      allowsEditing: false,
    });
    if (!result.canceled && result.assets[0]) {
      setFloorImage(floorId, result.assets[0].uri);
    }
  }, [setFloorImage]);

  const pickFromCamera = useCallback(async (floorId: string) => {
    const { status } = await ImagePicker.requestCameraPermissionsAsync();
    if (status !== 'granted') {
      Alert.alert('Permission needed', 'Please allow camera access to capture floor plans.');
      return;
    }
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    const result = await ImagePicker.launchCameraAsync({ quality: 0.85, allowsEditing: false });
    if (!result.canceled && result.assets[0]) {
      setFloorImage(floorId, result.assets[0].uri);
    }
  }, [setFloorImage]);

  const handleGenerate = useCallback(async () => {
    const ready = floors.filter(f => f.imageUri);
    if (ready.length === 0) {
      Alert.alert('No images', 'Add at least one floor plan image to continue.');
      return;
    }
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    ready.forEach(f => setFloorProcessing(f.id, true));
    router.push('/processing');

    let successCount = 0;
    const firstError: { label: string; msg: string }[] = [];

    await Promise.allSettled(
      ready.map(async (f) => {
        setFloorStep(f.id, 'Validating image…');
        try {
          const floorplan = await analyzeFloorplan(f.imageUri!);
          setFloorFloorplan(f.id, floorplan);
          successCount++;
        } catch (err) {
          const msg = err instanceof Error ? err.message : 'Analysis failed';
          setFloorError(f.id, msg);
          firstError.push({ label: f.label, msg });
        }
      })
    );

    if (successCount === 0) {
      router.back();
      const detail = firstError[0]?.msg ?? 'Unknown error';
      const isNetwork = detail.toLowerCase().includes('network') || detail.toLowerCase().includes('connect');
      const isNotFloorplan = detail.toLowerCase().includes('does not appear to be a floor plan');
      Alert.alert(
        isNotFloorplan ? 'Not a Floor Plan' : 'Analysis Failed',
        isNetwork
          ? `Could not reach the server.\n\nMake sure:\n• The backend is running (npm start in /backend)\n• Your phone and Mac are on the same Wi-Fi\n\nError: ${detail}`
          : detail,
      );
    } else {
      router.replace('/viewer');
    }
  }, [floors, setFloorProcessing, setFloorStep, setFloorFloorplan, setFloorError]);

  const handleReset = useCallback(() => {
    Alert.alert('Start over', 'Remove all floors and images?', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Reset', style: 'destructive', onPress: reset },
    ]);
  }, [reset]);

  const readyCount = floors.filter(f => f.imageUri).length;
  const hasAny = readyCount > 0;

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView
        contentContainerStyle={styles.scroll}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        {/* Header */}
        <View style={styles.header}>
          <View style={styles.logoRow}>
            <LinearGradient
              colors={[Colors.primary, Colors.secondary]}
              start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}
              style={styles.logoGradient}
            >
              <Ionicons name="cube" size={22} color={Colors.textInverse} />
            </LinearGradient>
            <View>
              <Text style={styles.appName}>Planify3D</Text>
              <Text style={styles.appTagline}>AI Floor Plan to 3D</Text>
            </View>
          </View>
          {hasAny && (
            <TouchableOpacity onPress={handleReset} style={styles.resetLink}>
              <Text style={styles.resetLinkText}>Reset</Text>
            </TouchableOpacity>
          )}
        </View>

        {/* Section header */}
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>Floor Plans</Text>
          <Text style={styles.sectionDesc}>
            Add one image per floor — they'll be stacked into a single 3D model.
          </Text>
        </View>

        {/* Floor cards */}
        {floors.map((floor, index) => (
          <FloorCard
            key={floor.id}
            floor={floor}
            index={index}
            isOnly={floors.length === 1}
            editingLabelId={editingLabelId}
            setEditingLabelId={setEditingLabelId}
            onPickGallery={() => pickFromGallery(floor.id)}
            onPickCamera={() => pickFromCamera(floor.id)}
            onRemove={() => removeFloor(floor.id)}
            onLabelChange={(label) => setFloorLabel(floor.id, label)}
          />
        ))}

        {/* Add floor */}
        <TouchableOpacity
          style={styles.addFloorBtn}
          onPress={() => { addFloor(); Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); }}
          activeOpacity={0.7}
        >
          <Ionicons name="add-circle-outline" size={18} color={Colors.primary} />
          <Text style={styles.addFloorText}>Add Another Floor</Text>
        </TouchableOpacity>

        {/* Generate button */}
        {hasAny && (
          <TouchableOpacity onPress={handleGenerate} activeOpacity={0.85} style={styles.generateWrap}>
            <LinearGradient
              colors={[Colors.primary, Colors.primaryDark]}
              start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }}
              style={styles.generateBtn}
            >
              <Ionicons name="scan" size={20} color={Colors.textInverse} />
              <Text style={styles.generateBtnText}>
                Generate 3D Model{readyCount > 1 ? ` (${readyCount} floors)` : ''}
              </Text>
            </LinearGradient>
          </TouchableOpacity>
        )}

        {/* How it works */}
        <View style={styles.steps}>
          <Text style={styles.stepsTitle}>How it works</Text>
          {[
            { icon: 'images-outline', label: 'Upload Floors', desc: "Add a photo of each floor's plan" },
            { icon: 'sparkles-outline', label: 'AI Analysis', desc: 'Claude AI detects rooms, walls & dimensions' },
            { icon: 'cube-outline', label: '3D Model', desc: 'All floors stacked into one interactive model' },
          ].map((step, i) => (
            <View key={i} style={styles.step}>
              <View style={styles.stepIcon}>
                <Ionicons name={step.icon as any} size={18} color={Colors.primary} />
              </View>
              <View style={styles.stepTextWrap}>
                <Text style={styles.stepLabel}>{step.label}</Text>
                <Text style={styles.stepDesc}>{step.desc}</Text>
              </View>
            </View>
          ))}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

// ── Floor Card ────────────────────────────────────────────────────────────────

interface FloorCardProps {
  floor: FloorEntry;
  index: number;
  isOnly: boolean;
  editingLabelId: string | null;
  setEditingLabelId: (id: string | null) => void;
  onPickGallery: () => void;
  onPickCamera: () => void;
  onRemove: () => void;
  onLabelChange: (label: string) => void;
}

function FloorCard({
  floor, index, isOnly, editingLabelId, setEditingLabelId,
  onPickGallery, onPickCamera, onRemove, onLabelChange,
}: FloorCardProps) {
  const isEditing = editingLabelId === floor.id;

  return (
    <View style={cardStyles.card}>
      {/* Thumbnail */}
      <TouchableOpacity style={cardStyles.thumb} onPress={onPickGallery} activeOpacity={0.8}>
        {floor.imageUri ? (
          <>
            <Image source={{ uri: floor.imageUri }} style={cardStyles.thumbImg} resizeMode="cover" />
            <View style={cardStyles.thumbBadge}>
              <Ionicons name="checkmark-circle" size={14} color={Colors.primary} />
            </View>
          </>
        ) : (
          <View style={cardStyles.thumbEmpty}>
            <Ionicons name="add" size={28} color={Colors.primary} />
            <Text style={cardStyles.thumbEmptyText}>Add Image</Text>
          </View>
        )}
      </TouchableOpacity>

      {/* Info */}
      <View style={cardStyles.info}>
        {/* Label row */}
        <View style={cardStyles.labelRow}>
          {isEditing ? (
            <TextInput
              style={cardStyles.labelInput}
              value={floor.label}
              onChangeText={onLabelChange}
              onBlur={() => setEditingLabelId(null)}
              onSubmitEditing={() => setEditingLabelId(null)}
              autoFocus
              selectTextOnFocus
            />
          ) : (
            <TouchableOpacity onPress={() => setEditingLabelId(floor.id)} hitSlop={{ top: 8, bottom: 8, left: 4, right: 4 }}>
              <Text style={cardStyles.labelText}>{floor.label}</Text>
            </TouchableOpacity>
          )}
          {!isOnly && (
            <TouchableOpacity onPress={onRemove} style={cardStyles.removeBtn} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
              <Ionicons name="close" size={16} color={Colors.textTertiary} />
            </TouchableOpacity>
          )}
        </View>

        {/* Status */}
        <Text style={cardStyles.status}>
          {floor.imageUri ? 'Image ready' : 'No image selected'}
        </Text>

        {/* Action buttons */}
        <View style={cardStyles.btns}>
          <TouchableOpacity style={cardStyles.btn} onPress={onPickGallery}>
            <Ionicons name="images-outline" size={13} color={Colors.primary} />
            <Text style={[cardStyles.btnText, { color: Colors.primary }]}>Gallery</Text>
          </TouchableOpacity>
          <TouchableOpacity style={cardStyles.btn} onPress={onPickCamera}>
            <Ionicons name="camera-outline" size={13} color={Colors.secondary} />
            <Text style={[cardStyles.btnText, { color: Colors.secondary }]}>Camera</Text>
          </TouchableOpacity>
        </View>
      </View>
    </View>
  );
}

// ── Styles ────────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: Colors.background },
  scroll: { padding: Spacing.md, paddingBottom: Spacing.xxl },

  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: Spacing.lg },
  logoRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm },
  logoGradient: { width: 42, height: 42, borderRadius: BorderRadius.md, alignItems: 'center', justifyContent: 'center' },
  appName: { color: Colors.text, fontSize: Typography.lg, fontWeight: '700', letterSpacing: -0.3 },
  appTagline: { color: Colors.textSecondary, fontSize: Typography.xs },
  resetLink: { paddingHorizontal: Spacing.sm, paddingVertical: 4 },
  resetLinkText: { color: Colors.textTertiary, fontSize: Typography.sm },

  sectionHeader: { marginBottom: Spacing.sm },
  sectionTitle: { color: Colors.text, fontSize: Typography.sm, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: 2 },
  sectionDesc: { color: Colors.textSecondary, fontSize: Typography.xs, lineHeight: 17 },

  addFloorBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    gap: Spacing.xs, paddingVertical: Spacing.sm + 2,
    borderRadius: BorderRadius.md, borderWidth: 1,
    borderColor: Colors.primary + '40', borderStyle: 'dashed',
    backgroundColor: Colors.primaryGlow,
    marginBottom: Spacing.md,
  },
  addFloorText: { color: Colors.primary, fontSize: Typography.sm, fontWeight: '600' },

  generateWrap: { marginBottom: Spacing.xl },
  generateBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    gap: Spacing.sm, paddingVertical: Spacing.md,
    borderRadius: BorderRadius.lg,
  },
  generateBtnText: { color: Colors.textInverse, fontSize: Typography.md, fontWeight: '700' },

  steps: { gap: Spacing.sm },
  stepsTitle: { color: Colors.textSecondary, fontSize: Typography.xs, fontWeight: '600', textTransform: 'uppercase', letterSpacing: 1, marginBottom: 4 },
  step: { flexDirection: 'row', alignItems: 'flex-start', gap: Spacing.sm },
  stepIcon: { width: 36, height: 36, borderRadius: BorderRadius.sm, backgroundColor: Colors.primaryGlow, alignItems: 'center', justifyContent: 'center' },
  stepTextWrap: { flex: 1, paddingTop: 2 },
  stepLabel: { color: Colors.text, fontSize: Typography.sm, fontWeight: '600' },
  stepDesc: { color: Colors.textSecondary, fontSize: Typography.xs, marginTop: 1 },
});

const cardStyles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    backgroundColor: Colors.surface,
    borderRadius: BorderRadius.md,
    borderWidth: 1, borderColor: Colors.border,
    marginBottom: Spacing.sm,
    overflow: 'hidden',
  },
  thumb: {
    width: 96, height: 96,
    backgroundColor: Colors.surfaceElevated,
    alignItems: 'center', justifyContent: 'center',
  },
  thumbImg: { width: '100%', height: '100%' },
  thumbBadge: {
    position: 'absolute', bottom: 6, right: 6,
    backgroundColor: Colors.background,
    borderRadius: 7, width: 14, height: 14,
    alignItems: 'center', justifyContent: 'center',
  },
  thumbEmpty: { alignItems: 'center', gap: 2 },
  thumbEmptyText: { color: Colors.primary, fontSize: 10, fontWeight: '600' },

  info: { flex: 1, padding: Spacing.sm, justifyContent: 'space-between' },
  labelRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  labelText: { color: Colors.text, fontSize: Typography.sm, fontWeight: '700' },
  labelInput: {
    flex: 1, color: Colors.text, fontSize: Typography.sm, fontWeight: '700',
    borderBottomWidth: 1, borderColor: Colors.primary, paddingVertical: 0,
  },
  removeBtn: { padding: 2 },

  status: { color: Colors.textTertiary, fontSize: Typography.xs, marginTop: 2 },

  btns: { flexDirection: 'row', gap: Spacing.xs, marginTop: Spacing.xs },
  btn: {
    flexDirection: 'row', alignItems: 'center', gap: 4,
    paddingHorizontal: Spacing.sm, paddingVertical: 4,
    borderRadius: BorderRadius.sm,
    backgroundColor: Colors.surfaceElevated,
    borderWidth: 1, borderColor: Colors.border,
  },
  btnText: { fontSize: Typography.xs, fontWeight: '600' },
});
