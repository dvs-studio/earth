import React, { useEffect, useMemo, useState } from 'react';
import { Check, Image, Loader2, X } from 'lucide-react';
import { fetchAssetManifest } from '../engine/assetLibrary';
import type { LibraryAsset, LibraryAssetKind } from '../engine/assetLibrary';

interface AssetGalleryProps {
  open: boolean;
  initialKind: LibraryAssetKind;
  onClose: () => void;
  onSelect: (asset: LibraryAsset) => void;
}

const kinds: { id: LibraryAssetKind; label: string }[] = [
  { id: 'brush-mask', label: 'Alpha Masks' },
  { id: 'brush-tile', label: 'Brush Tiles' },
  { id: 'texture', label: 'Surface Textures' },
  { id: 'height', label: 'Height Maps' },
];

export const AssetGallery: React.FC<AssetGalleryProps> = ({ open, initialKind, onClose, onSelect }) => {
  const [activeKind, setActiveKind] = useState<LibraryAssetKind>(initialKind);
  const [assets, setAssets] = useState<LibraryAsset[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  useEffect(() => {
    if (!open) return;
    setActiveKind(initialKind);
    setLoading(true);
    setError(null);
    fetchAssetManifest()
      .then((manifest) => setAssets(manifest.assets))
      .catch((reason: unknown) => setError(reason instanceof Error ? reason.message : 'Asset index could not be loaded'))
      .finally(() => setLoading(false));
  }, [open, initialKind]);

  const visibleAssets = useMemo(() => assets.filter((asset) => asset.kind === activeKind), [assets, activeKind]);
  if (!open) return null;

  return (
    <div className="asset-gallery-backdrop" role="presentation" onMouseDown={(event) => {
      if (event.target === event.currentTarget) onClose();
    }}>
      <section className="asset-gallery" role="dialog" aria-modal="true" aria-labelledby="asset-gallery-title" tabIndex={-1}>
        <header className="asset-gallery-header">
          <div>
            <div className="asset-gallery-kicker">LANDSCAPER LIBRARY</div>
            <h2 id="asset-gallery-title">Texture & Brush Assets</h2>
          </div>
          <button type="button" className="asset-gallery-close" onClick={onClose} aria-label="Close asset gallery"><X size={18} /></button>
        </header>
        <nav className="asset-gallery-tabs" aria-label="Asset categories">
          {kinds.map((kind) => (
            <button key={kind.id} type="button" aria-pressed={activeKind === kind.id}
              className={activeKind === kind.id ? 'active' : ''} onClick={() => setActiveKind(kind.id)}>
              {kind.label}
            </button>
          ))}
        </nav>
        {loading ? (
          <div className="asset-gallery-state"><Loader2 className="animate-spin" size={22} /> Reading asset folder index…</div>
        ) : error ? (
          <div className="asset-gallery-state error">{error}<span>Run the asset index generator or check that /assets/asset-manifest.json is served.</span></div>
        ) : visibleAssets.length === 0 ? (
          <div className="asset-gallery-state"><Image size={22} /> No assets found in this category.</div>
        ) : (
          <div className="asset-gallery-grid">
            {visibleAssets.map((asset) => (
              <button key={asset.id} type="button" className={`asset-gallery-item ${selectedId === asset.id ? 'selected' : ''}`}
                onClick={() => setSelectedId(asset.id)} onDoubleClick={() => onSelect(asset)}
                onKeyDown={(event) => { if (event.key === 'Enter') onSelect(asset); }}>
                <span className="asset-gallery-preview"><img src={asset.url} alt="" loading="lazy" /></span>
                <span className="asset-gallery-name">{asset.name}</span>
                {selectedId === asset.id && <span className="asset-gallery-check"><Check size={14} /></span>}
              </button>
            ))}
          </div>
        )}
        <footer className="asset-gallery-footer">
          <span>{visibleAssets.length} assets · double-click to apply</span>
          <div>
            <button type="button" className="asset-gallery-secondary" onClick={onClose}>Cancel</button>
            <button type="button" className="asset-gallery-primary" disabled={!selectedId || !visibleAssets.some((asset) => asset.id === selectedId)}
              onClick={() => { const asset = visibleAssets.find((item) => item.id === selectedId); if (asset) onSelect(asset); }}>
              Use Selected Asset
            </button>
          </div>
        </footer>
      </section>
    </div>
  );
};
