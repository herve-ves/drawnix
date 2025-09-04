import React, { createContext, useContext, useState, useCallback, useEffect } from 'react';
import { Layer, LayerState, LayerContextValue } from '../types/layer';
import { PlaitElement } from '@plait/core';

const LayerContext = createContext<LayerContextValue | undefined>(undefined);

export const useLayerContext = () => {
  const context = useContext(LayerContext);
  if (!context) {
    throw new Error('useLayerContext must be used within LayerProvider');
  }
  return context;
};

interface LayerProviderProps {
  children: React.ReactNode;
  initialElements?: PlaitElement[];
}

export const LayerProvider: React.FC<LayerProviderProps> = ({ children, initialElements = [] }) => {
  const [layerState, setLayerState] = useState<LayerState>(() => {
    const defaultLayer: Layer = {
      id: 'layer-1',
      name: 'Layer 1',
      visible: true,
      locked: false,
      elements: initialElements,
      order: 0,
      opacity: 1,
    };
    
    return {
      layers: [defaultLayer],
      activeLayerId: defaultLayer.id,
      soloLayerId: null,
    };
  });

  const addLayer = useCallback(() => {
    setLayerState((prev) => {
      const newLayerNumber = prev.layers.length + 1;
      const newLayer: Layer = {
        id: `layer-${Date.now()}`,
        name: `Layer ${newLayerNumber}`,
        visible: true,
        locked: false,
        elements: [],
        order: prev.layers.length,
        opacity: 1,
      };
      
      return {
        ...prev,
        layers: [...prev.layers, newLayer],
        activeLayerId: newLayer.id,
      };
    });
  }, []);

  const deleteLayer = useCallback((layerId: string) => {
    setLayerState((prev) => {
      if (prev.layers.length <= 1) {
        return prev;
      }
      
      const newLayers = prev.layers.filter((layer) => layer.id !== layerId);
      const newActiveLayerId = prev.activeLayerId === layerId 
        ? newLayers[0]?.id || null 
        : prev.activeLayerId;
      
      return {
        ...prev,
        layers: newLayers,
        activeLayerId: newActiveLayerId,
        soloLayerId: prev.soloLayerId === layerId ? null : prev.soloLayerId,
      };
    });
  }, []);

  const toggleLayerVisibility = useCallback((layerId: string) => {
    setLayerState((prev) => ({
      ...prev,
      layers: prev.layers.map((layer) =>
        layer.id === layerId ? { ...layer, visible: !layer.visible } : layer
      ),
      soloLayerId: null,
    }));
  }, []);

  const toggleLayerLock = useCallback((layerId: string) => {
    setLayerState((prev) => ({
      ...prev,
      layers: prev.layers.map((layer) =>
        layer.id === layerId ? { ...layer, locked: !layer.locked } : layer
      ),
    }));
  }, []);

  const setSoloLayer = useCallback((layerId: string | null) => {
    setLayerState((prev) => ({
      ...prev,
      soloLayerId: layerId,
    }));
  }, []);

  const reorderLayers = useCallback((sourceIndex: number, destinationIndex: number) => {
    setLayerState((prev) => {
      const newLayers = [...prev.layers];
      const [removed] = newLayers.splice(sourceIndex, 1);
      newLayers.splice(destinationIndex, 0, removed);
      
      return {
        ...prev,
        layers: newLayers.map((layer, index) => ({ ...layer, order: index })),
      };
    });
  }, []);

  const setActiveLayer = useCallback((layerId: string) => {
    setLayerState((prev) => ({
      ...prev,
      activeLayerId: layerId,
    }));
  }, []);

  const renameLayer = useCallback((layerId: string, name: string) => {
    setLayerState((prev) => ({
      ...prev,
      layers: prev.layers.map((layer) =>
        layer.id === layerId ? { ...layer, name } : layer
      ),
    }));
  }, []);

  const updateLayerElements = useCallback((layerId: string, elements: PlaitElement[]) => {
    setLayerState((prev) => ({
      ...prev,
      layers: prev.layers.map((layer) =>
        layer.id === layerId ? { ...layer, elements } : layer
      ),
    }));
  }, []);

  const value: LayerContextValue = {
    layerState,
    replaceLayerState: (state: LayerState) => setLayerState(state),
    addLayer,
    deleteLayer,
    toggleLayerVisibility,
    toggleLayerLock,
    setSoloLayer,
    reorderLayers,
    setActiveLayer,
    renameLayer,
    updateLayerElements,
  };

  return <LayerContext.Provider value={value}>{children}</LayerContext.Provider>;
};
