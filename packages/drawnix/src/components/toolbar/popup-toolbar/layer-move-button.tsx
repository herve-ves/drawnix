import React, { useState, useCallback } from 'react';
import { PlaitBoard, PlaitElement, getSelectedElements, Transforms } from '@plait/core';
import { useLayerContext } from '../../../hooks/use-layers';
import { Popover, PopoverTrigger, PopoverContent } from '../../popover/popover';
import Stack from '../../stack';
import classNames from 'classnames';
import { LayerElement } from '../../../types/layer';
import { LayerBoard } from '../../../plugins/with-layers';
import { ToolButton } from '../../tool-button';

interface LayerMoveButtonProps {
  board: PlaitBoard;
  title: string;
}

export const LayerMoveButton: React.FC<LayerMoveButtonProps> = ({ board, title }) => {
  const [isOpen, setIsOpen] = useState(false);
  const container = PlaitBoard.getBoardContainer(board);
  
  // Try to use context, but handle case where it's not available
  let layerState: any = { 
    layers: [
      { id: 'layer-1', name: 'Layer 1', visible: true, locked: false },
      { id: 'layer-2', name: 'Layer 2', visible: true, locked: false },
      { id: 'layer-3', name: 'Layer 3', visible: true, locked: false }
    ], 
    activeLayerId: 'layer-1' 
  };
  let setActiveLayer: any = () => {};
  let updateLayerElements: any = () => {};
  
  try {
    const context = useLayerContext();
    if (context) {
      layerState = context.layerState;
      setActiveLayer = context.setActiveLayer;
      updateLayerElements = context.updateLayerElements;
    }
  } catch (error) {
    console.warn('LayerContext not available, using fallback data');
  }
  
  const selectedElements = getSelectedElements(board) as LayerElement[];
  const currentLayerId = selectedElements[0]?.layerId || layerState.activeLayerId || 'layer-1';

  const handleMoveToLayer = useCallback((targetLayerId: string) => {
    if (targetLayerId === currentLayerId) {
      setIsOpen(false);
      return;
    }

    // Get selected elements
    const elementsToMove = getSelectedElements(board);
    
    if (elementsToMove.length === 0) {
      setIsOpen(false);
      return;
    }

    // Use the board's built-in method to move elements
    const layerBoard = board as LayerBoard;
    // Always update element nodes so history/observers react
    elementsToMove.forEach((element) => {
      const path = PlaitBoard.findPath(board, element);
      Transforms.setNode(board, { layerId: targetLayerId } as any, path);
    });

    // Keep layer context in sync so the Layer Panel reflects membership
    try {
      if (updateLayerElements && layerState?.layers) {
        const selected = elementsToMove as PlaitElement[];
        const selectedIds = new Set(selected.map((e) => e.id));
        layerState.layers.forEach((layer: any) => {
          const next = (layer.elements || []).filter(
            (e: PlaitElement) => !selectedIds.has(e.id)
          );
          if (layer.id === targetLayerId) {
            updateLayerElements(layer.id, [...next, ...selected]);
          } else {
            updateLayerElements(layer.id, next);
          }
        });
      }
    } catch (e) {
      // no-op if context not available
    }
    
    // Do not change the active layer globally when moving an element.
    
    // Trigger board update to refresh views
    board.onChange();

    setIsOpen(false);
  }, [board, currentLayerId, setActiveLayer]);

  return (
    <Popover
      open={isOpen}
      onOpenChange={setIsOpen}
      placement="bottom-start"
    >
      <PopoverTrigger asChild>
        <ToolButton
          className={classNames('property-button', 'layer-move-button')}
          visible={true}
          type="button"
          title={title}
          aria-label={title}
          onPointerUp={() => setIsOpen(!isOpen)}
        >
          <div className="tool-icon__icon">
            <svg width="20" height="20" viewBox="0 0 20 20" fill="none" xmlns="http://www.w3.org/2000/svg">
              <g opacity="0.4">
                <rect x="4" y="5" width="12" height="8" rx="1" stroke="currentColor" strokeWidth="1.2" />
                <circle cx="7" cy="9" r="1.5" fill="currentColor" />
                <path d="M10 9h4" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
              </g>
              <rect x="4" y="8" width="12" height="8" rx="1" stroke="currentColor" strokeWidth="1.2" fill="white" />
              <circle cx="7" cy="12" r="1.5" fill="currentColor" />
              <path d="M10 12h4" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
            </svg>
          </div>
        </ToolButton>
      </PopoverTrigger>

      <PopoverContent container={container}>
        <div className="layer-move-panel">
          <div className="layer-move-panel__header">
            <span className="layer-move-panel__title">Move to Layer</span>
          </div>
          <Stack.Col gap={4} className="layer-move-panel__list">
            {[...layerState.layers].reverse().map((layer) => (
              <button
                key={layer.id}
                className={classNames('layer-move-panel__item', {
                  'layer-move-panel__item--current': layer.id === currentLayerId,
                  'layer-move-panel__item--locked': layer.locked,
                })}
                onClick={() => !layer.locked && handleMoveToLayer(layer.id)}
                disabled={layer.locked}
              >
                <span className="layer-move-panel__item-name">{layer.name}</span>
                {layer.id === currentLayerId && (
                  <span className="layer-move-panel__item-badge">Current</span>
                )}
                {layer.locked && (
                  <svg width="14" height="14" viewBox="0 0 16 16" fill="none">
                    <rect
                      x="4"
                      y="7"
                      width="8"
                      height="6"
                      rx="1"
                      stroke="currentColor"
                      strokeWidth="1.5"
                      fill="currentColor"
                      fillOpacity="0.2"
                    />
                    <path
                      d="M6 7V5a2 2 0 014 0v2"
                      stroke="currentColor"
                      strokeWidth="1.5"
                      strokeLinecap="round"
                    />
                  </svg>
                )}
              </button>
            ))}
          </Stack.Col>
        </div>
      </PopoverContent>
    </Popover>
  );
};
