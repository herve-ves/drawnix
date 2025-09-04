import React, { useState, useRef, useEffect } from 'react';
import { Layer } from '../../types/layer';
import classNames from 'classnames';

interface LayerItemProps {
  layer: Layer;
  isActive: boolean;
  isSolo: boolean;
  onSelect: () => void;
  onDelete: () => void;
  onToggleVisibility: () => void;
  onToggleLock: () => void;
  onToggleSolo: () => void;
  onRename: (name: string) => void;
  onDragStart: (e: React.DragEvent) => void;
  onDragOver: (e: React.DragEvent) => void;
  onDrop: (e: React.DragEvent) => void;
  canDelete: boolean;
}

export const LayerItem: React.FC<LayerItemProps> = ({
  layer,
  isActive,
  isSolo,
  onSelect,
  onDelete,
  onToggleVisibility,
  onToggleLock,
  onToggleSolo,
  onRename,
  onDragStart,
  onDragOver,
  onDrop,
  canDelete,
}) => {
  const [isEditing, setIsEditing] = useState(false);
  const [editName, setEditName] = useState(layer.name);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (isEditing && inputRef.current) {
      inputRef.current.focus();
      inputRef.current.select();
    }
  }, [isEditing]);

  const handleDoubleClick = () => {
    if (!layer.locked) {
      setIsEditing(true);
      setEditName(layer.name);
    }
  };

  const handleRename = () => {
    if (editName.trim()) {
      onRename(editName.trim());
    } else {
      setEditName(layer.name);
    }
    setIsEditing(false);
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') {
      handleRename();
    } else if (e.key === 'Escape') {
      setEditName(layer.name);
      setIsEditing(false);
    }
  };

  return (
    <div
      className={classNames('layer-item', {
        'layer-item--active': isActive,
        'layer-item--locked': layer.locked,
        'layer-item--hidden': !layer.visible && !isSolo,
      })}
      onClick={onSelect}
      draggable={!layer.locked}
      onDragStart={onDragStart}
      onDragOver={onDragOver}
      onDrop={onDrop}
    >
      <div className="layer-item__drag-handle">
        <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
          <path
            d="M5 4h6M5 8h6M5 12h6"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinecap="round"
          />
        </svg>
      </div>

      <div className="layer-item__content">
        {isEditing ? (
          <input
            ref={inputRef}
            type="text"
            className="layer-item__name-input"
            value={editName}
            onChange={(e) => setEditName(e.target.value)}
            onBlur={handleRename}
            onKeyDown={handleKeyDown}
            onClick={(e) => e.stopPropagation()}
          />
        ) : (
          <span
            className="layer-item__name"
            onDoubleClick={handleDoubleClick}
          >
            {layer.name}
          </span>
        )}
      </div>

      <div className="layer-item__actions">
        <button
          className={classNames('layer-item__action', {
            'layer-item__action--active': isSolo,
          })}
          onClick={(e) => {
            e.stopPropagation();
            onToggleSolo();
          }}
          title="Solo layer (show only this layer)"
        >
          <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
            <circle
              cx="8"
              cy="8"
              r="6"
              stroke="currentColor"
              strokeWidth="1.5"
              fill={isSolo ? 'currentColor' : 'none'}
            />
          </svg>
        </button>

        <button
          className={classNames('layer-item__action', {
            'layer-item__action--active': layer.visible,
          })}
          onClick={(e) => {
            e.stopPropagation();
            onToggleVisibility();
          }}
          title={layer.visible ? 'Hide layer' : 'Show layer'}
        >
          {layer.visible ? (
            <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
              <path
                d="M8 3c-3.5 0-6 3-6 5s2.5 5 6 5 6-3 6-5-2.5-5-6-5z"
                stroke="currentColor"
                strokeWidth="1.5"
              />
              <circle cx="8" cy="8" r="2" fill="currentColor" />
            </svg>
          ) : (
            <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
              <path
                d="M8 3c-3.5 0-6 3-6 5s2.5 5 6 5 6-3 6-5-2.5-5-6-5z"
                stroke="currentColor"
                strokeWidth="1.5"
              />
              <path
                d="M3 3l10 10"
                stroke="currentColor"
                strokeWidth="1.5"
                strokeLinecap="round"
              />
            </svg>
          )}
        </button>

        <button
          className={classNames('layer-item__action', {
            'layer-item__action--active': layer.locked,
          })}
          onClick={(e) => {
            e.stopPropagation();
            onToggleLock();
          }}
          title={layer.locked ? 'Unlock layer' : 'Lock layer'}
        >
          {layer.locked ? (
            <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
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
          ) : (
            <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
              <rect
                x="4"
                y="7"
                width="8"
                height="6"
                rx="1"
                stroke="currentColor"
                strokeWidth="1.5"
              />
              <path
                d="M6 7V5a2 2 0 014 0"
                stroke="currentColor"
                strokeWidth="1.5"
                strokeLinecap="round"
              />
            </svg>
          )}
        </button>

        {canDelete && (
          <button
            className="layer-item__action layer-item__action--delete"
            onClick={(e) => {
              e.stopPropagation();
              onDelete();
            }}
            title="Delete layer"
          >
            <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
              <path
                d="M4 4l8 8M12 4l-8 8"
                stroke="currentColor"
                strokeWidth="1.5"
                strokeLinecap="round"
              />
            </svg>
          </button>
        )}
      </div>
    </div>
  );
};
