'use client';
import React, { useCallback, useRef, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  Dimensions,
} from 'react-native';
import { WebView, WebViewMessageEvent } from 'react-native-webview';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';
import { Colors, Spacing, BorderRadius, Typography } from '../constants/theme';
import { useFloorplan, computeViewerFloors } from '../context/FloorplanContext';
import { VIEWER_HTML } from '../assets/viewer/viewerHtml';
import { ViewerMessage, ViewerEvent } from '../types';

const { height: SCREEN_H } = Dimensions.get('window');
const VIEWER_HEIGHT = SCREEN_H * 0.58;

export default function ViewerScreen() {
  const {
    floors,
    showCeiling, setShowCeiling,
    showWireframe, setShowWireframe,
    selectedRoomId, setSelectedRoomId,
  } = useFloorplan();

  const webviewRef = useRef<WebView>(null);
  const [viewerReady, setViewerReady] = useState(false);
  const [panelOpen, setPanelOpen] = useState(false);
  const [viewMode, setViewMode] = useState<'all' | number>('all');

  const readyFloors = floors.filter(f => f.floorplan != null);
  const viewerFloors = computeViewerFloors(floors);

  const sendToViewer = useCallback((msg: ViewerMessage) => {
    webviewRef.current?.injectJavaScript(
      `window.dispatchEvent(new MessageEvent('message', { data: ${JSON.stringify(JSON.stringify(msg))} })); true;`
    );
  }, []);

  const onViewerMessage = useCallback((event: WebViewMessageEvent) => {
    let msg: ViewerEvent;
    try { msg = JSON.parse(event.nativeEvent.data); } catch { return; }
    if (msg.type === 'READY') {
      setViewerReady(true);
      if (viewerFloors.length > 0) {
        sendToViewer({ type: 'UPDATE_MODEL', floors: viewerFloors });
        sendToViewer({ type: 'SET_ACTIVE_FLOORS', indices: viewerFloors.map((_, i) => i) });
      }
    } else if (msg.type === 'ROOM_SELECTED') {
      setSelectedRoomId(msg.roomId);
    }
  }, [viewerFloors, sendToViewer, setSelectedRoomId]);

  const toggleCeiling = useCallback(() => {
    const next = !showCeiling;
    setShowCeiling(next);
    sendToViewer({ type: 'SET_CEILING', visible: next });
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
  }, [showCeiling, setShowCeiling, sendToViewer]);

  const toggleWireframe = useCallback(() => {
    const next = !showWireframe;
    setShowWireframe(next);
    sendToViewer({ type: 'SET_WIREFRAME', enabled: next });
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
  }, [showWireframe, setShowWireframe, sendToViewer]);

  const resetCamera = useCallback(() => {
    sendToViewer({ type: 'RESET_CAMERA' });
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
  }, [sendToViewer]);

  if (readyFloors.length === 0) {
    return (
      <SafeAreaView style={styles.safe}>
        <View style={styles.empty}>
          <Ionicons name="cube-outline" size={48} color={Colors.textTertiary} />
          <Text style={styles.emptyText}>No floor plans loaded</Text>
          <TouchableOpacity style={styles.backBtn} onPress={() => router.replace('/')}>
            <Text style={styles.backBtnText}>Go back</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  const totalRooms = readyFloors.reduce((s, f) => s + f.floorplan!.rooms.length, 0);
  const totalArea = readyFloors.reduce((s, f) => s + (f.floorplan!.totalArea ?? 0), 0);
  const activeFloorIdx = viewMode === 'all' ? 0 : viewMode;
  const activeFloor = readyFloors[activeFloorIdx] ?? readyFloors[0];

  const switchView = useCallback((mode: 'all' | number) => {
    setViewMode(mode);
    const indices = mode === 'all'
      ? readyFloors.map((_, i) => i)
      : [mode as number];
    sendToViewer({ type: 'SET_ACTIVE_FLOORS', indices });
    Haptics.selectionAsync();
  }, [readyFloors, sendToViewer]);

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      {/* Top bar */}
      <View style={styles.topBar}>
        <TouchableOpacity onPress={() => router.replace('/')} style={styles.iconBtn}>
          <Ionicons name="arrow-back" size={22} color={Colors.text} />
        </TouchableOpacity>
        <Text style={styles.title} numberOfLines={1}>3D Model</Text>
        <TouchableOpacity
          style={styles.editBadge}
          onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); router.push('/editor'); }}
        >
          <Ionicons name="options-outline" size={16} color={Colors.primary} />
          <Text style={styles.editBadgeText}>Edit</Text>
        </TouchableOpacity>
      </View>

      {/* 3D Viewer */}
      <View style={[styles.viewerWrap, { height: VIEWER_HEIGHT }]}>
        <WebView
          ref={webviewRef}
          source={{ html: VIEWER_HTML }}
          style={styles.webview}
          onMessage={onViewerMessage}
          javaScriptEnabled
          domStorageEnabled
          allowsInlineMediaPlayback
          mediaPlaybackRequiresUserAction={false}
          scrollEnabled={false}
          bounces={false}
          overScrollMode="never"
          showsHorizontalScrollIndicator={false}
          showsVerticalScrollIndicator={false}
          originWhitelist={['*']}
          mixedContentMode="always"
        />
        {!viewerReady && (
          <View style={styles.viewerOverlay}>
            <Text style={styles.viewerOverlayText}>Loading 3D engine…</Text>
          </View>
        )}
        <View style={styles.viewerControls}>
          <TouchableOpacity style={[styles.viewerCtrlBtn, showCeiling && styles.viewerCtrlBtnActive]} onPress={toggleCeiling}>
            <Ionicons name={showCeiling ? 'home' : 'home-outline'} size={16} color={showCeiling ? Colors.primary : Colors.textSecondary} />
          </TouchableOpacity>
          <TouchableOpacity style={[styles.viewerCtrlBtn, showWireframe && styles.viewerCtrlBtnActive]} onPress={toggleWireframe}>
            <Ionicons name="grid-outline" size={16} color={showWireframe ? Colors.primary : Colors.textSecondary} />
          </TouchableOpacity>
          <TouchableOpacity style={styles.viewerCtrlBtn} onPress={resetCamera}>
            <Ionicons name="locate-outline" size={16} color={Colors.textSecondary} />
          </TouchableOpacity>
        </View>
      </View>

      {/* Info panel */}
      <View style={styles.panel}>
        {/* Stats row */}
        <View style={styles.statsRow}>
          {[
            { label: 'Floors', value: readyFloors.length.toString() },
            { label: 'Rooms', value: totalRooms.toString() },
            { label: 'Total Area', value: totalArea > 0 ? `${Math.round(totalArea * 10.7639)} ft²` : '—' },
          ].map((s, i) => (
            <View key={i} style={styles.stat}>
              <Text style={styles.statValue}>{s.value}</Text>
              <Text style={styles.statLabel}>{s.label}</Text>
            </View>
          ))}
        </View>

        {/* Floor tabs (only shown when > 1 floor) */}
        {readyFloors.length > 1 && (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.floorTabs} contentContainerStyle={{ gap: Spacing.xs }}>
            <TouchableOpacity
              style={[styles.floorTab, viewMode === 'all' && styles.floorTabActive]}
              onPress={() => switchView('all')}
            >
              <Text style={[styles.floorTabText, viewMode === 'all' && styles.floorTabTextActive]}>
                All Floors
              </Text>
            </TouchableOpacity>
            {readyFloors.map((f, i) => (
              <TouchableOpacity
                key={f.id}
                style={[styles.floorTab, viewMode === i && styles.floorTabActive]}
                onPress={() => switchView(i)}
              >
                <Text style={[styles.floorTabText, viewMode === i && styles.floorTabTextActive]}>
                  {f.label}
                </Text>
              </TouchableOpacity>
            ))}
          </ScrollView>
        )}

        {/* Room list toggle */}
        <TouchableOpacity
          style={styles.panelToggle}
          onPress={() => { setPanelOpen(v => !v); Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); }}
        >
          <Text style={styles.panelToggleText}>
            Rooms{readyFloors.length > 1 ? ` — ${viewMode === 'all' ? 'All Floors' : activeFloor.label}` : ''}
          </Text>
          <Ionicons name={panelOpen ? 'chevron-up' : 'chevron-down'} size={16} color={Colors.textSecondary} />
        </TouchableOpacity>

        {panelOpen && (
          <ScrollView style={styles.roomList} showsVerticalScrollIndicator={false} nestedScrollEnabled>
            {(viewMode === 'all' ? readyFloors : [activeFloor]).map((floor) =>
              floor.floorplan!.rooms.map(room => (
                <TouchableOpacity
                  key={room.id}
                  style={[styles.roomRow, selectedRoomId === room.id && styles.roomRowActive]}
                  onPress={() => {
                    setSelectedRoomId(room.id === selectedRoomId ? null : room.id);
                    Haptics.selectionAsync();
                  }}
                >
                  <View style={[styles.roomDot, { backgroundColor: room.color }]} />
                  <View style={styles.roomInfo}>
                    <Text style={styles.roomName}>{room.name}</Text>
                    {room.area != null && <Text style={styles.roomArea}>{Math.round(room.area * 10.7639)} ft²</Text>}
                  </View>
                  <Text style={styles.roomCeil}>
                    ↕ {((room.ceilingHeight ?? floor.floorplan!.defaultCeilingHeight) * 3.28084).toFixed(1)} ft
                  </Text>
                </TouchableOpacity>
              ))
            )}
          </ScrollView>
        )}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: Colors.background },

  topBar: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: Spacing.md, paddingVertical: Spacing.sm, gap: Spacing.sm },
  iconBtn: { padding: 4 },
  title: { flex: 1, color: Colors.text, fontSize: Typography.md, fontWeight: '700' },
  editBadge: {
    flexDirection: 'row', alignItems: 'center', gap: 4,
    paddingHorizontal: Spacing.sm, paddingVertical: 5,
    borderRadius: BorderRadius.sm, backgroundColor: Colors.primaryGlow,
    borderWidth: 1, borderColor: Colors.primary + '40',
  },
  editBadgeText: { color: Colors.primary, fontSize: Typography.xs, fontWeight: '600' },

  viewerWrap: { position: 'relative', backgroundColor: Colors.background },
  webview: { flex: 1, backgroundColor: 'transparent' },
  viewerOverlay: { ...StyleSheet.absoluteFillObject, alignItems: 'center', justifyContent: 'center', backgroundColor: Colors.background },
  viewerOverlayText: { color: Colors.textSecondary, fontSize: Typography.sm },
  viewerControls: { position: 'absolute', right: 12, top: 12, gap: 6 },
  viewerCtrlBtn: {
    width: 36, height: 36, borderRadius: BorderRadius.sm,
    backgroundColor: 'rgba(10,10,15,0.75)', borderWidth: 1, borderColor: Colors.border,
    alignItems: 'center', justifyContent: 'center',
  },
  viewerCtrlBtnActive: { backgroundColor: Colors.primaryGlow, borderColor: Colors.primary + '60' },

  panel: { flex: 1, backgroundColor: Colors.surface, borderTopWidth: 1, borderColor: Colors.border, paddingHorizontal: Spacing.md, paddingTop: Spacing.sm },
  statsRow: { flexDirection: 'row', marginBottom: Spacing.xs },
  stat: { flex: 1, alignItems: 'center' },
  statValue: { color: Colors.text, fontSize: Typography.lg, fontWeight: '700' },
  statLabel: { color: Colors.textSecondary, fontSize: Typography.xs },

  floorTabs: { marginBottom: Spacing.xs },
  floorTab: {
    paddingHorizontal: Spacing.sm, paddingVertical: 4,
    borderRadius: BorderRadius.sm, borderWidth: 1, borderColor: Colors.border,
    backgroundColor: Colors.surfaceElevated,
  },
  floorTabActive: { backgroundColor: Colors.primaryGlow, borderColor: Colors.primary + '60' },
  floorTabText: { color: Colors.textSecondary, fontSize: Typography.xs, fontWeight: '500' },
  floorTabTextActive: { color: Colors.primary, fontWeight: '700' },

  panelToggle: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingVertical: Spacing.sm, borderTopWidth: 1, borderColor: Colors.borderSubtle,
  },
  panelToggleText: { color: Colors.text, fontSize: Typography.sm, fontWeight: '600' },

  roomList: { maxHeight: 160 },
  roomRow: {
    flexDirection: 'row', alignItems: 'center', gap: Spacing.sm,
    paddingVertical: Spacing.xs + 2, borderRadius: BorderRadius.sm, paddingHorizontal: Spacing.xs,
  },
  roomRowActive: { backgroundColor: Colors.primaryGlow },
  roomDot: { width: 10, height: 10, borderRadius: 5 },
  roomInfo: { flex: 1 },
  roomName: { color: Colors.text, fontSize: Typography.sm, fontWeight: '500' },
  roomArea: { color: Colors.textSecondary, fontSize: Typography.xs },
  roomCeil: { color: Colors.textTertiary, fontSize: Typography.xs },

  empty: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: Spacing.md },
  emptyText: { color: Colors.textSecondary, fontSize: Typography.md },
  backBtn: { paddingHorizontal: Spacing.lg, paddingVertical: Spacing.sm, backgroundColor: Colors.surfaceElevated, borderRadius: BorderRadius.md },
  backBtnText: { color: Colors.text, fontWeight: '600' },
});
