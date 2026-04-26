'use client';
import React, { forwardRef, useImperativeHandle, useRef, useCallback } from 'react';
import { StyleSheet, View, Text } from 'react-native';
import { WebView, WebViewMessageEvent } from 'react-native-webview';
import { VIEWER_HTML } from '../assets/viewer/viewerHtml';
import { FloorplanData, ViewerFloor, ViewerMessage, ViewerEvent } from '../types';
import { Colors, Typography } from '../constants/theme';

export interface ModelViewer3DRef {
  sendMessage: (msg: ViewerMessage) => void;
  loadFloorplan: (data: FloorplanData) => void;
}

interface Props {
  onReady?: () => void;
  onRoomSelected?: (roomId: string) => void;
  style?: object;
}

const ModelViewer3D = forwardRef<ModelViewer3DRef, Props>(
  ({ onReady, onRoomSelected, style }, ref) => {
    const webviewRef = useRef<WebView>(null);

    const sendMessage = useCallback((msg: ViewerMessage) => {
      const json = JSON.stringify(msg);
      webviewRef.current?.injectJavaScript(
        `window.dispatchEvent(new MessageEvent('message', { data: ${JSON.stringify(json)} })); true;`
      );
    }, []);

    const loadFloorplan = useCallback((data: FloorplanData) => {
      const floor: ViewerFloor = { floorplan: data, yOffset: 0, label: 'Ground Floor' };
      sendMessage({ type: 'UPDATE_MODEL', floors: [floor] });
    }, [sendMessage]);

    useImperativeHandle(ref, () => ({ sendMessage, loadFloorplan }), [sendMessage, loadFloorplan]);

    const onMessage = useCallback((event: WebViewMessageEvent) => {
      let msg: ViewerEvent;
      try { msg = JSON.parse(event.nativeEvent.data); } catch { return; }
      if (msg.type === 'READY') onReady?.();
      else if (msg.type === 'ROOM_SELECTED') onRoomSelected?.(msg.roomId);
    }, [onReady, onRoomSelected]);

    return (
      <View style={[styles.container, style]}>
        <WebView
          ref={webviewRef}
          source={{ html: VIEWER_HTML }}
          style={styles.webview}
          onMessage={onMessage}
          javaScriptEnabled
          domStorageEnabled
          scrollEnabled={false}
          bounces={false}
          overScrollMode="never"
          showsHorizontalScrollIndicator={false}
          showsVerticalScrollIndicator={false}
          originWhitelist={['*']}
          mixedContentMode="always"
          allowsInlineMediaPlayback
          mediaPlaybackRequiresUserAction={false}
        />
      </View>
    );
  }
);

ModelViewer3D.displayName = 'ModelViewer3D';
export default ModelViewer3D;

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.background },
  webview: { flex: 1, backgroundColor: 'transparent' },
});
