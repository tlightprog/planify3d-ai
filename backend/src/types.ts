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
