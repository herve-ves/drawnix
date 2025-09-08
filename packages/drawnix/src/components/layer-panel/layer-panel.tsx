import React, { useEffect, useState } from 'react';
import { useLayerContext } from '../../hooks/use-layers';
import { LayerItem } from './layer-item';
import classNames from 'classnames';
import './layer-panel.scss';
import { useBoard } from '@plait-board/react-board';
import { getSelectedElements, Transforms, PlaitElement } from '@plait/core';
import { Layer } from '../../types/layer';
import { LayerBoard } from '../../plugins/with-layers';

export const LayerPanel: React.FC = () => {
  const [isPanelOpen, setIsPanelOpen] = useState(true);
  const board = useBoard();
  const layerBoard = board as unknown as LayerBoard;
  const {
    layerState,
    replaceLayerState,
    addLayer,
    deleteLayer,
    toggleLayerVisibility,
    toggleLayerLock,
    setSoloLayer,
    reorderLayers,
    setActiveLayer,
    renameLayer,
  } = useLayerContext();

  // Initialize Provider layers from board on mount/refresh
  useEffect(() => {
    if (!layerBoard) return;
    const nextState = {
      layers: layerBoard.layers.map((l) => ({ ...l })),
      activeLayerId: layerBoard.activeLayerId,
      soloLayerId: layerBoard.soloLayerId,
    };
    replaceLayerState(nextState);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Keep Provider state in sync when plugin layer list changes (e.g., after restore)
  const layersSignature = `${(layerBoard?.layers || [])
    .map((l) => `${l.id}:${l.name}:${l.visible ? 1 : 0}:${l.locked ? 1 : 0}:${l.order}`)
    .join('|')}|${layerBoard?.activeLayerId}|${layerBoard?.soloLayerId}`;

  useEffect(() => {
    if (!layerBoard) return;
    const nextState = {
      layers: layerBoard.layers.map((l) => ({ ...l })),
      activeLayerId: layerBoard.activeLayerId,
      soloLayerId: layerBoard.soloLayerId,
    };
    replaceLayerState(nextState);
    // include signature as dep to re-run when layers change
  }, [layersSignature]);

  const handleDragStart = (e: React.DragEvent, index: number) => {
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', index.toString());
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
  };

  const handleDrop = (e: React.DragEvent, dropIndex: number) => {
    e.preventDefault();
    const dragIndex = parseInt(e.dataTransfer.getData('text/plain'));
    if (dragIndex !== dropIndex) {
      // Compute new order preview and apply to both Provider and board
      const reordered = [...layerState.layers];
      const [removed] = reordered.splice(dragIndex, 1);
      reordered.splice(dropIndex, 0, removed);
      reorderLayers(dragIndex, dropIndex);
      layerBoard.reorderLayers(reordered.map(l => l.id));
    }
  };

  const visibleLayers = layerState.soloLayerId
    ? layerState.layers.map(layer => ({
        ...layer,
        visible: layer.id === layerState.soloLayerId,
      }))
    : layerState.layers;

  return (
    <div className={classNames('layer-panel', { 'layer-panel--collapsed': !isPanelOpen })}>
      <div className="layer-panel__header">
        <button
          className="layer-panel__toggle"
          onClick={() => setIsPanelOpen(!isPanelOpen)}
          aria-label="Toggle layer panel"
        >
          <svg width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden>
            <path
              d={isPanelOpen ? 'M6 8 L 10 12 L 14 8' : 'M6 12 L 10 8 L 14 12'}
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </button>
        {isPanelOpen && (
          <>
            <h3 className="layer-panel__title">Layers</h3>
            <button
              className="layer-panel__add"
              onClick={() => {
                // 1) Update plugin (source of truth) to persist + notify board
                layerBoard.addLayer();
                // 2) Optimistically sync Provider from plugin for instant UI feedback
                const nextState = {
                  layers: layerBoard.layers.map((l) => ({ ...l })),
                  activeLayerId: layerBoard.activeLayerId,
                  soloLayerId: layerBoard.soloLayerId,
                };
                replaceLayerState(nextState as any);
              }}
              aria-label="Add new layer"
            >
              <svg width="20" height="20" viewBox="0 0 20 20" fill="none">
                <path
                  d="M10 5v10M5 10h10"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                />
              </svg>
            </button>
          </>
        )}
      </div>

      {isPanelOpen && (
        <div className="layer-panel__content">
          <div className="layer-panel__list">
            {[...visibleLayers].reverse().map((layer, index) => {
              const actualIndex = visibleLayers.length - 1 - index;
              return (
                <LayerItem
                  key={layer.id}
                  layer={layer}
                  isActive={layer.id === layerState.activeLayerId}
                  isSolo={layer.id === layerState.soloLayerId}
                  onSelect={() => {
                    setActiveLayer(layer.id);
                    layerBoard.activeLayerId = layer.id;
                    layerBoard.onChange();
                  }}
                  onDelete={() => {
                    deleteLayer(layer.id);
                    layerBoard.deleteLayer(layer.id);
                  }}
                  onToggleVisibility={() => {
                    toggleLayerVisibility(layer.id);
                    layerBoard.setLayerVisibility(layer.id, !layer.visible);
                  }}
                  onToggleLock={() => {
                    const willLock = !layer.locked;
                    toggleLayerLock(layer.id);
                    layerBoard.setLayerLock(layer.id, willLock);
                    // If locking, clear selection to avoid editing already-selected items
                    if (willLock) {
                      const selected = getSelectedElements(board);
                      const hasLockedSelected = selected.some((el: PlaitElement) => {
                        const lid = (el as any).layerId || layerBoard.activeLayerId;
                        return lid === layer.id;
                      });
                      if (hasLockedSelected) {
                        Transforms.setSelection(board, null);
                      }
                    }
                  }}
                  onToggleSolo={() => {
                    const nextSolo = layer.id === layerState.soloLayerId ? null : layer.id;
                    setSoloLayer(nextSolo);
                    layerBoard.setSoloLayer(nextSolo);
                  }}
                  onRename={(name) => {
                    renameLayer(layer.id, name);
                    layerBoard.renameLayer(layer.id, name);
                  }}
                  onDragStart={(e) => handleDragStart(e, actualIndex)}
                  onDragOver={handleDragOver}
                  onDrop={(e) => handleDrop(e, actualIndex)}
                  canDelete={layerState.layers.length > 1}
                />
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
