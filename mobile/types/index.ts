export interface Point2D {
  x: number;
  y: number;
}

export interface Room {
  id: string;
  name: string;
  polygon: Point2D[];
  area?: number;
  color: string;
  ceilingHeight?: number;
}

export interface Wall {
  id: string;
  start: Point2D;
  end: Point2D;
  thickness: number;
  isExterior?: boolean;
  height?: number;
}

export interface Door {
  id: string;
  position: Point2D;
  width: number;
  rotation: number;
}

export interface FloorplanWindow {
  id: string;
  position: Point2D;
  width: number;
  rotation: number;
  sillHeight: number;
}

export interface FloorplanData {
  defaultCeilingHeight: number;
  scale: number;
  rooms: Room[];
  walls: Wall[];
  doors: Door[];
  windows: FloorplanWindow[];
  totalArea?: number;
  buildingWidth?: number;
  buildingLength?: number;
}

export interface FloorEntry {
  id: string;
  label: string;
  imageUri: string | null;
  floorplan: FloorplanData | null;
  isProcessing: boolean;
  processingStep: string;
  error: string | null;
}

export type ViewerFloor = {
  floorplan: FloorplanData;
  yOffset: number;
  label: string;
};

export type ViewerMessage =
  | { type: 'UPDATE_MODEL'; floors: ViewerFloor[] }
  | { type: 'SET_CEILING'; visible: boolean }
  | { type: 'SET_WIREFRAME'; enabled: boolean }
  | { type: 'RESET_CAMERA' }
  | { type: 'SET_FLOOR_OPACITY'; value: number }
  | { type: 'SET_ACTIVE_FLOORS'; indices: number[] };

export type ViewerEvent =
  | { type: 'ROOM_SELECTED'; roomId: string }
  | { type: 'READY' };
