'use client';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { FloorplanProvider } from '../context/FloorplanContext';

export default function RootLayout() {
  return (
    <FloorplanProvider>
      <StatusBar style="light" />
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: '#0A0A0F' },
          animation: 'slide_from_right',
        }}
      />
    </FloorplanProvider>
  );
}
