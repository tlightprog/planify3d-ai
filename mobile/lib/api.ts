import * as FileSystem from 'expo-file-system/legacy';
import { API_URL } from '../constants/config';
import { FloorplanData } from '../types';

export async function analyzeFloorplan(imageUri: string): Promise<FloorplanData> {
  const base64 = await FileSystem.readAsStringAsync(imageUri, {
    encoding: FileSystem.EncodingType.Base64,
  });

  const response = await fetch(`${API_URL}/api/analyze`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ image: base64 }),
  });

  if (!response.ok) {
    let message = `Server error ${response.status}`;
    try {
      const err = await response.json();
      message = err.error ?? message;
    } catch {}
    throw new Error(message);
  }

  const data = await response.json();

  if (!data.floorplan) {
    throw new Error('No floorplan data returned from server');
  }

  return data.floorplan as FloorplanData;
}
