import React, { useEffect, useState } from 'react';
import { Check, RefreshCw, X } from 'lucide-react';
import { AssetManifest, AssetManifestItem } from '../engine/types';

export type AssetCategory = keyof AssetManifest['categories'];

interface AssetGalleryModalProps {
  open: boolean;
  initialCategory?: AssetCategory;
  selectedAssetId?: string | null;
  actionLabel?: string;
  onSelectAsset: (item: AssetManifestItem) => void;
  onAddAsNewLayer?: (item: AssetManifestItem) => void;
  onClose: () => void;
}

const TABS: ReadonlyArray<{ id: AssetCategory; label: string }> = [
  { id: 'textures', label: 'PBR Materials' },
  { id: 'brush-masks', label: 'Brush Stamps' },
  { id: 'brush-tiles', label: 'Brush Tiles' },
  { id: 'height-maps', label: 'Height Maps' },
];

export const AssetGalleryModal: React.FC<AssetGalleryModalProps> = ({
  open,
  initialCategory = 'brush-masks',
  selectedAssetId = null,
  actionLabel = 'Assign to Layer',
  onSelectAsset,
  onAddAsNewLayer,
  onClose,
}) => {
  const [category, setCategory] = useState<AssetCategory>(initialCategory);
  const [manifest, setManifest] = useState<AssetManifest | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [picked, setPicked] = useState<AssetManifestItem | null>(null);

  useEffect(() => {
    setCategory(initialCategory);
  }, [initialCategory, open]);

  const loadManifest = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/assets/asset-manifest.json', { cache: 'no-store' });
      if (!res.ok) {
        throw new Error(`HTTP ${res.status} loading asset manifest`);
      }
      const data = (await res.json()) as AssetManifest;
      setManifest(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to fetch asset manifest');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (open && !manifest && !loading) {
      loadManifest();
    }
  }, [open, manifest, loading]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const items = manifest?.categories?.[category] ?? [];
  const activeItem =
    picked && picked.category === category
      ? picked
      : items.find((i) => i.id === selectedAssetId) ?? null;

  return (
    <div
      className="asset-gallery-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="asset-gallery-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="asset-gallery">
        <div className="asset-gallery-header">
          <div>
            <div className="asset-gallery-kicker">SHARED ASSET REPOSITORY · MANIFEST V{manifest?.version ?? 2}</div>
            <h2 id="asset-gallery-title">Asset & Texture Library</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Asset Gallery"
            className="asset-gallery-close cursor-pointer hover:bg-[#1e252e]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="asset-gallery-tabs" role="tablist">
          {TABS.map((t) => {
            const count = manifest?.categories?.[t.id]?.length ?? 0;
            const active = category === t.id;
            return (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => {
                  setCategory(t.id);
                  setPicked(null);
                }}
                className={`cursor-pointer ${active ? 'active' : ''}`}
              >
                {t.label} ({count})
              </button>
            );
          })}
        </div>

        {loading ? (
          <div className="asset-gallery-state">
            <span>Loading asset manifest from /assets/asset-manifest.json...</span>
          </div>
        ) : error ? (
          <div className="asset-gallery-state error">
            <span>{error}</span>
            <button
              type="button"
              onClick={loadManifest}
              className="asset-gallery-secondary flex items-center gap-1.5 cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Retry</span>
            </button>
          </div>
        ) : items.length === 0 ? (
          <div className="asset-gallery-state">
            <span>No assets indexed in {category}.</span>
          </div>
        ) : (
          <div className="asset-gallery-grid">
            {items.map((item) => {
              const isSelected = activeItem?.id === item.id;
              const mapCount = item.maps ? Object.keys(item.maps).length : 0;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setPicked(item)}
                  onDoubleClick={() => {
                    onSelectAsset(item);
                    onClose();
                  }}
                  className={`asset-gallery-item cursor-pointer ${isSelected ? 'selected' : ''}`}
                >
                  <div className="asset-gallery-preview">
                    <img src={item.url} alt={item.name} loading="lazy" />
                  </div>
                  <div className="flex items-center justify-between gap-1">
                    <span className="asset-gallery-name capitalize" title={item.name}>
                      {item.name}
                    </span>
                    <span
                      className={`text-[9px] px-1.5 py-0.5 rounded shrink-0 ${
                        item.origin === 'ai-generated'
                          ? 'bg-[#19333f] text-[#75cce5]'
                          : 'bg-[#252c35] text-[#9aa6b4]'
                      }`}
                    >
                      {item.origin === 'ai-generated' ? 'AI' : 'Starter'}
                    </span>
                  </div>
                  {item.category === 'textures' && (
                    <div className="text-[10px] text-[#8d9aa8] tabular-nums">
                      {mapCount}/5 PBR maps · {item.dimensions ?? '1024²'}
                    </div>
                  )}
                  {isSelected && (
                    <span className="asset-gallery-check" aria-hidden="true">
                      <Check className="w-3.5 h-3.5" />
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        )}

        <div className="asset-gallery-footer">
          <div className="flex-1 min-w-0 truncate">
            {activeItem ? (
              <span className="text-[#dce3eb]">
                Selected: <strong className="capitalize">{activeItem.name}</strong> ({activeItem.id})
              </span>
            ) : (
              <span>Click an asset to preview or double-click to apply immediately.</span>
            )}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="asset-gallery-secondary cursor-pointer hover:bg-[#232b34]"
            >
              Cancel
            </button>
            {category === 'textures' && onAddAsNewLayer && (
              <button
                type="button"
                disabled={!activeItem}
                onClick={() => {
                  if (activeItem) {
                    onAddAsNewLayer(activeItem);
                    onClose();
                  }
                }}
                className="asset-gallery-secondary cursor-pointer hover:bg-[#232b34] text-[#34d399]"
              >
                Add as New Layer
              </button>
            )}
            <button
              type="button"
              disabled={!activeItem}
              onClick={() => {
                if (activeItem) {
                  onSelectAsset(activeItem);
                  onClose();
                }
              }}
              className="asset-gallery-primary cursor-pointer"
            >
              {actionLabel}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
