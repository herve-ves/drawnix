import { PlaitElement } from '@plait/core';

export interface LayerElement extends PlaitElement {
  layerId?: string;
}

export interface Layer {
  id: string;
  name: string;
  visible: boolean;
  locked: boolean;
  elements: PlaitElement[];
  order: number;
  opacity?: number;
}

export interface LayerState {
  layers: Layer[];
  activeLayerId: string | null;
  soloLayerId: string | null;
}

export interface LayerContextValue {
  layerState: LayerState;
  replaceLayerState: (state: LayerState) => void;
  addLayer: () => void;
  deleteLayer: (layerId: string) => void;
  toggleLayerVisibility: (layerId: string) => void;
  toggleLayerLock: (layerId: string) => void;
  setSoloLayer: (layerId: string | null) => void;
  reorderLayers: (sourceIndex: number, destinationIndex: number) => void;
  setActiveLayer: (layerId: string) => void;
  renameLayer: (layerId: string, name: string) => void;
  updateLayerElements: (layerId: string, elements: PlaitElement[]) => void;
}
