import { PlaitBoard, PlaitPlugin, PlaitElement, Transforms, Selection, Point, getSelectedElements, PlaitNode } from '@plait/core';
import { Layer, LayerElement } from '../types/layer';

export interface LayerBoard extends PlaitBoard {
  layers: Layer[];
  activeLayerId: string | null;
  soloLayerId: string | null;
  getElementLayer: (element: PlaitElement) => Layer | null;
  moveElementsToLayer: (elements: PlaitElement[], targetLayerId: string) => void;
  setLayerVisibility: (layerId: string, visible: boolean) => void;
  setLayerLock: (layerId: string, locked: boolean) => void;
  setSoloLayer: (layerId: string | null) => void;
  reorderLayers: (orderedLayerIds: string[]) => void;
  addLayer: (name?: string) => Layer;
  deleteLayer: (layerId: string, moveElementsToLayerId?: string | null) => void;
  renameLayer: (layerId: string, name: string) => void;
}

export const withLayers: PlaitPlugin = (board: PlaitBoard) => {
  const layerBoard = board as LayerBoard;
  
  // Initialize with default layer
  layerBoard.layers = [{
    id: 'layer-1',
    name: 'Layer 1',
    visible: true,
    locked: false,
    elements: [],
    order: 0,
    opacity: 1,
  }];
  
  layerBoard.activeLayerId = 'layer-1';
  layerBoard.soloLayerId = null;
  // Remember initial default layer id for elements missing explicit layerId
  (layerBoard as any).__defaultLayerId = layerBoard.activeLayerId;

  // Normalize existing children: ensure each element has an explicit layerId
  try {
    withBypass(layerBoard, () => {
      for (let i = 0; i < layerBoard.children.length; i++) {
        const el = layerBoard.children[i] as LayerElement;
        if (!el.layerId) {
          const path = [i];
          Transforms.setNode(layerBoard, { layerId: (layerBoard as any).__defaultLayerId } as any, path);
        }
      }
    });
  } catch {}

  // Add method to get element's layer
  layerBoard.getElementLayer = (element: PlaitElement) => {
    const layerElement = element as LayerElement;
    const layerId = layerElement.layerId || layerBoard.activeLayerId;
    return layerBoard.layers.find(l => l.id === layerId) || null;
  };

  // Add method to move elements to another layer
  layerBoard.moveElementsToLayer = (elements: PlaitElement[], targetLayerId: string) => {
    elements.forEach(element => {
      const path = PlaitBoard.findPath(layerBoard, element);
      Transforms.setNode(layerBoard, { layerId: targetLayerId } as any, path);
    });
  };

  layerBoard.setLayerVisibility = (layerId: string, visible: boolean) => {
    const layer = layerBoard.layers.find(l => l.id === layerId);
    if (layer) {
      layer.visible = visible;
      // If hiding a layer, clear selection that includes its elements
      if (!visible) {
        const selected = getSelectedElements(layerBoard);
        const hasHiddenSelected = selected.some(el => {
          const lid = (el as LayerElement).layerId || layerBoard.activeLayerId;
          return lid === layerId;
        });
        if (hasHiddenSelected) {
          Transforms.setSelection(layerBoard, null);
        }
      }
      layerBoard.onChange();
    }
  };

  layerBoard.setLayerLock = (layerId: string, locked: boolean) => {
    const layer = layerBoard.layers.find(l => l.id === layerId);
    if (layer) {
      layer.locked = locked;
      if (locked) {
        const selected = getSelectedElements(layerBoard);
        const hasLockedSelected = selected.some(el => {
          const lid = (el as LayerElement).layerId || layerBoard.activeLayerId;
          return lid === layerId;
        });
        if (hasLockedSelected) {
          Transforms.setSelection(layerBoard, null);
        }
      }
      layerBoard.onChange();
    }
  };

  layerBoard.setSoloLayer = (layerId: string | null) => {
    layerBoard.soloLayerId = layerId;
    layerBoard.onChange();
  };

  layerBoard.reorderLayers = (orderedLayerIds: string[]) => {
    const map = new Map(layerBoard.layers.map(l => [l.id, l] as const));
    layerBoard.layers = orderedLayerIds
      .map((id, index) => {
        const layer = map.get(id)!;
        layer.order = index;
        return layer;
      })
      .filter(Boolean);
    withBypass(layerBoard, () => applyZOrderFromLayers(layerBoard));
    layerBoard.onChange();
  };

  layerBoard.addLayer = (name?: string) => {
    const order = layerBoard.layers.length;
    const newLayer: Layer = {
      id: `layer-${Date.now()}`,
      name: name || `Layer ${order + 1}`,
      visible: true,
      locked: false,
      elements: [],
      order,
      opacity: 1,
    };
    layerBoard.layers.push(newLayer);
    layerBoard.activeLayerId = newLayer.id;
    layerBoard.onChange();
    return newLayer;
  };

  layerBoard.deleteLayer = (layerId: string, moveElementsToLayerId?: string | null) => {
    if (layerBoard.layers.length <= 1) {
      return;
    }
    const idx = layerBoard.layers.findIndex(l => l.id === layerId);
    if (idx === -1) return;
    const fallbackId = moveElementsToLayerId ?? layerBoard.layers.find(l => l.id !== layerId)?.id ?? null;
    const removed = layerBoard.layers.splice(idx, 1)[0];
    // Elements currently in this layer
    const elementsInLayer = layerBoard.children.filter(
      (el) => ((el as LayerElement).layerId || layerBoard.activeLayerId) === removed.id
    );
    // Move or delete elements
    if (fallbackId) {
      withBypass(layerBoard, () => {
        elementsInLayer.forEach(el => {
          const path = PlaitBoard.findPath(layerBoard, el);
          Transforms.setNode(layerBoard, { layerId: fallbackId } as any, path);
        });
      });
    } else {
      elementsInLayer.forEach(el => {
        const path = PlaitBoard.findPath(layerBoard, el);
        Transforms.removeNodes(layerBoard, { at: path });
      });
    }
    if (layerBoard.activeLayerId === layerId) {
      layerBoard.activeLayerId = fallbackId;
    }
    if (layerBoard.soloLayerId === layerId) {
      layerBoard.soloLayerId = null;
    }
    // Reindex orders
    layerBoard.layers.forEach((l, i) => (l.order = i));
    applyZOrderFromLayers(layerBoard);
    layerBoard.onChange();
  };

  layerBoard.renameLayer = (layerId: string, name: string) => {
    const layer = layerBoard.layers.find(l => l.id === layerId);
    if (layer) {
      layer.name = name;
      layerBoard.onChange();
    }
  };

  const { onChange, insertNode, removeNode, isHit, isRectangleHit, apply } = layerBoard;

  // Override insertNode to handle layer association
  layerBoard.insertNode = (element: PlaitElement, path: number[]) => {
    const layerElement = element as LayerElement;
    
    // Assign active layer if not specified
    if (!layerElement.layerId) {
      layerElement.layerId = layerBoard.activeLayerId;
    }
    
    // Add to layer's elements
    const layer = layerBoard.layers.find(l => l.id === layerElement.layerId);
    if (layer && !layer.locked) {
      layer.elements.push(element);
    }
    
    insertNode(element, path);
  };

  // Override removeNode to handle layer disassociation
  layerBoard.removeNode = (path: number[]) => {
    const element = layerBoard.children[path[0]] as LayerElement;
    const layerId = element?.layerId || layerBoard.activeLayerId;
    
    // Remove from layer's elements
    const layer = layerBoard.layers.find(l => l.id === layerId);
    if (layer) {
      layer.elements = layer.elements.filter(e => e.id !== element?.id);
    }
    
    removeNode(path);
  };

  layerBoard.onChange = () => {
    // Rebuild layer -> element mapping from node tree
    rebuildLayersFromChildren(layerBoard);
    // Apply DOM visibility and pointer-events per layer
    applyLayerVisibility(layerBoard);
    // Ensure SVG DOM stacking matches layer order so higher layers cover lower
    // We bypass internal guards to avoid blocking moves due to lock checks
    withBypass(layerBoard, () => applyZOrderFromLayers(layerBoard));
    onChange();
  };

  // Guard mutations on locked layers
  layerBoard.apply = ((op: any) => {
    if ((layerBoard as any).__layerInternalGuardBypass > 0) {
      return apply(op);
    }
    const isLockedByPath = (path?: number[]) => {
      if (!path || path.length === 0) return false;
      // Resolve the root element at index 0 in path
      const rootPath = [path[0]] as number[];
      let element: PlaitElement | null = null;
      try {
        element = PlaitNode.get(layerBoard, rootPath);
      } catch {}
      return element ? isElementLocked(layerBoard, element) : false;
    };

    switch (op.type) {
      case 'set_node':
      case 'remove_node':
      case 'merge_node':
      case 'split_node':
      case 'move_node': {
        if (isLockedByPath(op.path)) {
          return; // ignore edits on locked-layer elements
        }
        break;
      }
      case 'insert_node': {
        const node = op.node as PlaitElement;
        const lid = (node as any).layerId || layerBoard.activeLayerId;
        const layer = lid ? layerBoard.layers.find(l => l.id === lid) : null;
        if (layer?.locked) {
          return; // prevent inserts into a locked layer
        }
        break;
      }
      default:
        break;
    }
    apply(op);
  }) as any;

function withBypass(board: PlaitBoard, fn: () => void) {
  const key = '__layerInternalGuardBypass';
  (board as any)[key] = ((board as any)[key] || 0) + 1;
  try {
    fn();
  } finally {
    (board as any)[key] = Math.max(0, ((board as any)[key] || 1) - 1);
  }
}

  // Prevent interactions with hidden/locked layers
  layerBoard.isHit = ((element: PlaitElement, point: Point, isStrict?: boolean) => {
    if (!isElementVisibleInLayers(layerBoard, element) || isElementLocked(layerBoard, element)) {
      return false;
    }
    return isHit.call(layerBoard, element, point, isStrict);
  }) as any;

  layerBoard.isRectangleHit = ((element: PlaitElement, selection: Selection) => {
    if (!isElementVisibleInLayers(layerBoard, element) || isElementLocked(layerBoard, element)) {
      return false;
    }
    return (isRectangleHit as any).call(layerBoard, element, selection);
  }) as any;

  return layerBoard;
};

function getVisibleElements(board: LayerBoard): PlaitElement[] {
  if (board.soloLayerId) {
    const soloLayer = board.layers.find(l => l.id === board.soloLayerId);
    return soloLayer ? soloLayer.elements : [];
  }
  
  return board.layers
    .filter(layer => layer.visible)
    .flatMap(layer => layer.elements);
}

function shouldRenderLayer(board: LayerBoard, layer: Layer): boolean {
  if (board.soloLayerId) {
    return layer.id === board.soloLayerId;
  }
  return layer.visible;
}

function filterElementsByLayer(elements: PlaitElement[], layer: Layer): PlaitElement[] {
  return layer.elements;
}

function rebuildLayersFromChildren(board: LayerBoard) {
  const byId = new Map<string, Layer>();
  board.layers.forEach(l => byId.set(l.id, l));

  // Clear existing elements
  board.layers.forEach(l => { l.elements = []; });

  // Assign each child to a layer by its layerId, default to activeLayerId
  const fallback = (board as any).__defaultLayerId || board.activeLayerId;
  for (const child of board.children) {
    const layerId = (child as LayerElement).layerId || fallback;
    let layer = layerId ? byId.get(layerId) : undefined;
    if (layerId && !layer) {
      // Create missing layer derived from element data
      const nextOrder = board.layers.length;
      const inferredName = inferLayerName(layerId, nextOrder);
      layer = {
        id: layerId,
        name: inferredName,
        visible: true,
        locked: false,
        elements: [],
        order: nextOrder,
        opacity: 1,
      };
      board.layers.push(layer);
      byId.set(layerId, layer);
    }
    if (layer) {
      layer.elements.push(child);
    }
  }
}

function inferLayerName(layerId: string, order: number) {
  const m = layerId.match(/layer[-_ ]?(\d+)/i);
  if (m && m[1]) {
    return `Layer ${m[1]}`;
  }
  return `Layer ${order + 1}`;
}

function isElementVisibleInLayers(board: LayerBoard, element: PlaitElement) {
  const layerElement = element as LayerElement;
  const layerId = layerElement.layerId || board.activeLayerId;
  if (board.soloLayerId && layerId !== board.soloLayerId) {
    return false;
  }
  const layer = layerId ? board.layers.find(l => l.id === layerId) : null;
  return layer ? layer.visible : true;
}

function applyLayerVisibility(board: LayerBoard) {
  for (const child of board.children) {
    try {
      const g = (PlaitElement as any).getContainerG(child, { suppressThrow: true });
      if (!g) continue;
      const visible = isElementVisibleInLayers(board, child);
      g.style.display = visible ? '' : 'none';
      // For locked but visible, disable pointer events to avoid native hits on DOM
      const locked = isElementLocked(board, child);
      g.style.pointerEvents = locked ? 'none' : '';
    } catch {}
  }
}

function applyZOrderFromLayers(board: LayerBoard) {
  const elements = [...board.children];
  const getLayerOrder = (el: PlaitElement) => {
    const lid = (el as LayerElement).layerId || board.activeLayerId;
    const layer = lid ? board.layers.find(l => l.id === lid) : null;
    return layer ? layer.order : 0;
  };
  const desired = elements
    .map((el, idx) => ({ el, idx }))
    .sort((a, b) => getLayerOrder(a.el) - getLayerOrder(b.el) || a.idx - b.idx)
    .map(x => x.el);
  // Reorder nodes to match desired sequence
  for (let i = 0; i < desired.length; i++) {
    const currentIndex = board.children.findIndex(c => c === desired[i]);
    if (currentIndex !== i) {
      Transforms.moveNode(board, [currentIndex], [i]);
    }
  }
}

export function getActiveLayer(board: PlaitBoard): Layer | null {
  const layerBoard = board as LayerBoard;
  return layerBoard.layers.find(l => l.id === layerBoard.activeLayerId) || null;
}

export function isElementLocked(board: PlaitBoard, element: PlaitElement): boolean {
  const layerBoard = board as LayerBoard;
  const elementLayer = layerBoard.layers.find(layer => 
    layer.elements.some(e => e.id === element.id)
  );
  
  return elementLayer ? elementLayer.locked : false;
}
