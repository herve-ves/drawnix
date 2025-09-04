import { useState, useEffect, useRef } from 'react';
import { initializeData } from './initialize-data';
import { Drawnix } from '@drawnix/drawnix';
import { PlaitBoard, PlaitElement, PlaitTheme, Viewport } from '@plait/core';
import localforage from 'localforage';

const MAIN_BOARD_CONTENT_KEY = 'main_board_content';

localforage.config({
  name: 'Drawnix',
  storeName: 'drawnix_store',
  driver: [localforage.INDEXEDDB, localforage.LOCALSTORAGE],
});

export function App() {
  const [value, setValue] = useState<{
    children: PlaitElement[];
    viewport?: Viewport;
    theme?: PlaitTheme;
    // persist plugin layer metadata alongside board value
    layers?: any;
  }>({ children: [] });
  const boardRef = useRef<PlaitBoard | null>(null);
  const savedLayersRef = useRef<any | null>(null);

  useEffect(() => {
    const loadData = async () => {
      const storedData = await localforage.getItem(MAIN_BOARD_CONTENT_KEY);
      if (storedData) {
        const data = storedData as any;
        // keep layers metadata for afterInit to restore into plugin
        if (data.layers) {
          savedLayersRef.current = data.layers;
        }
        setValue(data);
        return;
      }
      setValue({ children: initializeData });
    };

    loadData();
  }, []);

  // When both board and persisted layers are available (either loaded or later), restore them
  useEffect(() => {
    const board = boardRef.current as any;
    const saved = (value as any).layers || savedLayersRef.current;
    if (board && saved && Array.isArray(saved.layers)) {
      board.layers = saved.layers;
      board.activeLayerId = saved.activeLayerId ?? board.activeLayerId;
      board.soloLayerId = saved.soloLayerId ?? null;
      board.onChange();
      // clear once applied to avoid repeated calls
      savedLayersRef.current = null;
    }
  }, [value.layers]);
  return (
    <Drawnix
      value={value.children}
      viewport={value.viewport}
      theme={value.theme}
      onChange={(next) => {
        // augment persisted data with plugin layers
        const board = boardRef.current as any;
        const layersPayload = board && board.layers ? {
          layers: (board.layers || []).map((l: any) => ({
            id: l.id,
            name: l.name,
            visible: l.visible,
            locked: l.locked,
            order: l.order,
            opacity: l.opacity ?? 1,
          })),
          activeLayerId: board.activeLayerId ?? null,
          soloLayerId: board.soloLayerId ?? null,
        } : value.layers;

        const payload = { ...next, layers: layersPayload } as any;
        localforage.setItem(MAIN_BOARD_CONTENT_KEY, payload);
        setValue(payload);
      }}
      afterInit={(board) => {
        boardRef.current = board;
        // restore plugin layer metadata if available
        const saved = savedLayersRef.current;
        if (saved && (board as any).layers) {
          (board as any).layers = saved.layers || (board as any).layers;
          (board as any).activeLayerId = saved.activeLayerId ?? (board as any).activeLayerId;
          (board as any).soloLayerId = saved.soloLayerId ?? null;
          board.onChange();
        }
        /*
        console.log(
          `add __drawnix__web__debug_log to window, so you can call add log anywhere, like: window.__drawnix__web__console('some thing')`
        );
        (window as any)['__drawnix__web__console'] = (value: string) => {
          addDebugLog(board, value);
        };
        */
      }}
    ></Drawnix>
  );
}

const addDebugLog = (board: PlaitBoard, value: string) => {
  const container = PlaitBoard.getBoardContainer(board).closest(
    '.drawnix'
  ) as HTMLElement;
  let consoleContainer = container.querySelector('.drawnix-console');
  if (!consoleContainer) {
    consoleContainer = document.createElement('div');
    consoleContainer.classList.add('drawnix-console');
    container.append(consoleContainer);
  }
  const div = document.createElement('div');
  div.innerHTML = value;
  consoleContainer.append(div);
};

export default App;
