'use client';
import React, {
  createContext,
  useContext,
  useReducer,
  useCallback,
  type ReactNode,
} from 'react';
import { FloorplanData, FloorEntry, ViewerFloor } from '../types';
import { DEFAULT_CEILING_HEIGHT } from '../constants/config';

// ── Helpers ───────────────────────────────────────────────────────────────────

let _idCounter = 0;
function newId() { return `floor_${Date.now()}_${_idCounter++}`; }

function makeFloor(label: string): FloorEntry {
  return { id: newId(), label, imageUri: null, floorplan: null, isProcessing: false, processingStep: '', error: null };
}

function defaultLabels(index: number) {
  const ordinals = ['First', 'Second', 'Third', 'Fourth', 'Fifth', 'Sixth'];
  return `${ordinals[index] ?? `${index + 1}th`} Floor`;
}

// ── State ─────────────────────────────────────────────────────────────────────

interface FloorplanState {
  floors: FloorEntry[];
  showCeiling: boolean;
  showWireframe: boolean;
  selectedRoomId: string | null;
}

const initialState: FloorplanState = {
  floors: [makeFloor(defaultLabels(0))],
  showCeiling: false,
  showWireframe: false,
  selectedRoomId: null,
};

// ── Actions ───────────────────────────────────────────────────────────────────

type Action =
  | { type: 'ADD_FLOOR' }
  | { type: 'REMOVE_FLOOR'; id: string }
  | { type: 'SET_FLOOR_IMAGE'; id: string; imageUri: string }
  | { type: 'SET_FLOOR_LABEL'; id: string; label: string }
  | { type: 'SET_FLOOR_PROCESSING'; id: string; value: boolean }
  | { type: 'SET_FLOOR_STEP'; id: string; step: string }
  | { type: 'SET_FLOOR_FLOORPLAN'; id: string; floorplan: FloorplanData }
  | { type: 'SET_FLOOR_ERROR'; id: string; error: string | null }
  | { type: 'SET_SHOW_CEILING'; payload: boolean }
  | { type: 'SET_SHOW_WIREFRAME'; payload: boolean }
  | { type: 'SET_SELECTED_ROOM'; payload: string | null }
  | { type: 'UPDATE_FLOOR_CEILING'; id: string; height: number }
  | { type: 'UPDATE_FLOOR_ROOM_CEILING'; id: string; roomId: string; height: number }
  | { type: 'UPDATE_FLOOR_TOTAL_AREA'; id: string; area: number }
  | { type: 'RESET' };

function patchFloor(floors: FloorEntry[], id: string, patch: Partial<FloorEntry>): FloorEntry[] {
  return floors.map(f => f.id === id ? { ...f, ...patch } : f);
}

function reducer(state: FloorplanState, action: Action): FloorplanState {
  switch (action.type) {
    case 'ADD_FLOOR': {
      const label = defaultLabels(state.floors.length);
      return { ...state, floors: [...state.floors, makeFloor(label)] };
    }
    case 'REMOVE_FLOOR':
      if (state.floors.length <= 1) return state;
      return { ...state, floors: state.floors.filter(f => f.id !== action.id) };
    case 'SET_FLOOR_IMAGE':
      return { ...state, floors: patchFloor(state.floors, action.id, { imageUri: action.imageUri, error: null }) };
    case 'SET_FLOOR_LABEL':
      return { ...state, floors: patchFloor(state.floors, action.id, { label: action.label }) };
    case 'SET_FLOOR_PROCESSING':
      return { ...state, floors: patchFloor(state.floors, action.id, { isProcessing: action.value }) };
    case 'SET_FLOOR_STEP':
      return { ...state, floors: patchFloor(state.floors, action.id, { processingStep: action.step }) };
    case 'SET_FLOOR_FLOORPLAN':
      return { ...state, floors: patchFloor(state.floors, action.id, { floorplan: action.floorplan, isProcessing: false, error: null }) };
    case 'SET_FLOOR_ERROR':
      return { ...state, floors: patchFloor(state.floors, action.id, { error: action.error, isProcessing: false }) };
    case 'SET_SHOW_CEILING':
      return { ...state, showCeiling: action.payload };
    case 'SET_SHOW_WIREFRAME':
      return { ...state, showWireframe: action.payload };
    case 'SET_SELECTED_ROOM':
      return { ...state, selectedRoomId: action.payload };
    case 'UPDATE_FLOOR_CEILING':
      return {
        ...state,
        floors: state.floors.map(f =>
          f.id === action.id && f.floorplan
            ? { ...f, floorplan: { ...f.floorplan, defaultCeilingHeight: action.height } }
            : f
        ),
      };
    case 'UPDATE_FLOOR_ROOM_CEILING':
      return {
        ...state,
        floors: state.floors.map(f =>
          f.id === action.id && f.floorplan
            ? {
                ...f,
                floorplan: {
                  ...f.floorplan,
                  rooms: f.floorplan.rooms.map(r =>
                    r.id === action.roomId ? { ...r, ceilingHeight: action.height } : r
                  ),
                },
              }
            : f
        ),
      };
    case 'UPDATE_FLOOR_TOTAL_AREA':
      return {
        ...state,
        floors: state.floors.map(f =>
          f.id === action.id && f.floorplan
            ? { ...f, floorplan: { ...f.floorplan, totalArea: action.area } }
            : f
        ),
      };
    case 'RESET':
      return { ...initialState, floors: [makeFloor(defaultLabels(0))] };
    default:
      return state;
  }
}

// ── Derived helpers ───────────────────────────────────────────────────────────

export function computeViewerFloors(floors: FloorEntry[]): ViewerFloor[] {
  const result: ViewerFloor[] = [];
  let yOffset = 0;
  for (const f of floors) {
    if (!f.floorplan) continue;
    result.push({ floorplan: f.floorplan, yOffset, label: f.label });
    yOffset += f.floorplan.defaultCeilingHeight ?? DEFAULT_CEILING_HEIGHT;
  }
  return result;
}

// ── Context ───────────────────────────────────────────────────────────────────

interface FloorplanContextValue extends FloorplanState {
  addFloor: () => void;
  removeFloor: (id: string) => void;
  setFloorImage: (id: string, uri: string) => void;
  setFloorLabel: (id: string, label: string) => void;
  setFloorProcessing: (id: string, value: boolean) => void;
  setFloorStep: (id: string, step: string) => void;
  setFloorFloorplan: (id: string, fp: FloorplanData) => void;
  setFloorError: (id: string, error: string | null) => void;
  setShowCeiling: (value: boolean) => void;
  setShowWireframe: (value: boolean) => void;
  setSelectedRoomId: (id: string | null) => void;
  updateFloorCeiling: (id: string, height: number) => void;
  updateFloorRoomCeiling: (id: string, roomId: string, height: number) => void;
  updateFloorTotalArea: (id: string, area: number) => void;
  reset: () => void;
}

const FloorplanContext = createContext<FloorplanContextValue | null>(null);

// ── Provider ──────────────────────────────────────────────────────────────────

export function FloorplanProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(reducer, initialState);

  const addFloor = useCallback(() => dispatch({ type: 'ADD_FLOOR' }), []);
  const removeFloor = useCallback((id: string) => dispatch({ type: 'REMOVE_FLOOR', id }), []);
  const setFloorImage = useCallback((id: string, imageUri: string) => dispatch({ type: 'SET_FLOOR_IMAGE', id, imageUri }), []);
  const setFloorLabel = useCallback((id: string, label: string) => dispatch({ type: 'SET_FLOOR_LABEL', id, label }), []);
  const setFloorProcessing = useCallback((id: string, value: boolean) => dispatch({ type: 'SET_FLOOR_PROCESSING', id, value }), []);
  const setFloorStep = useCallback((id: string, step: string) => dispatch({ type: 'SET_FLOOR_STEP', id, step }), []);
  const setFloorFloorplan = useCallback((id: string, floorplan: FloorplanData) => dispatch({ type: 'SET_FLOOR_FLOORPLAN', id, floorplan }), []);
  const setFloorError = useCallback((id: string, error: string | null) => dispatch({ type: 'SET_FLOOR_ERROR', id, error }), []);
  const setShowCeiling = useCallback((payload: boolean) => dispatch({ type: 'SET_SHOW_CEILING', payload }), []);
  const setShowWireframe = useCallback((payload: boolean) => dispatch({ type: 'SET_SHOW_WIREFRAME', payload }), []);
  const setSelectedRoomId = useCallback((payload: string | null) => dispatch({ type: 'SET_SELECTED_ROOM', payload }), []);
  const updateFloorCeiling = useCallback((id: string, height: number) => dispatch({ type: 'UPDATE_FLOOR_CEILING', id, height }), []);
  const updateFloorRoomCeiling = useCallback((id: string, roomId: string, height: number) => dispatch({ type: 'UPDATE_FLOOR_ROOM_CEILING', id, roomId, height }), []);
  const updateFloorTotalArea = useCallback((id: string, area: number) => dispatch({ type: 'UPDATE_FLOOR_TOTAL_AREA', id, area }), []);
  const reset = useCallback(() => dispatch({ type: 'RESET' }), []);

  const value: FloorplanContextValue = {
    ...state,
    addFloor, removeFloor, setFloorImage, setFloorLabel,
    setFloorProcessing, setFloorStep, setFloorFloorplan, setFloorError,
    setShowCeiling, setShowWireframe, setSelectedRoomId,
    updateFloorCeiling, updateFloorRoomCeiling, updateFloorTotalArea, reset,
  };

  return <FloorplanContext.Provider value={value}>{children}</FloorplanContext.Provider>;
}

// ── Hook ──────────────────────────────────────────────────────────────────────

export function useFloorplan(): FloorplanContextValue {
  const ctx = useContext(FloorplanContext);
  if (!ctx) throw new Error('useFloorplan must be used inside <FloorplanProvider>');
  return ctx;
}
