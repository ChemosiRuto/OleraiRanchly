'use client';

import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Ban,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Flag,
  MapPin,
  Package,
  Phone,
  RotateCcw,
  Store,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { sanitizeImageUrl } from '@/lib/security';

export type MarketplaceLightboxItem = {
  id: string;
  kind: 'agro' | 'community';
  title: string;
  category: string;
  imageUrl?: string;
  emoji?: string;
  priceLabel: string;
  unitLabel?: string;
  sellerName: string;
  sellerIdentifier?: string;
  county: string;
  stockLabel?: string;
  outOfStock?: boolean;
  description?: string;
  phone?: string;
  phoneHref?: string;
};

type MarketplaceImageLightboxProps = {
  items: MarketplaceLightboxItem[];
  activeIndex: number;
  onSelectIndex: (index: number) => void;
  onClose: () => void;
  onViewCommunityListing?: (listingId: string) => void;
  onReportItem?: (item: MarketplaceLightboxItem) => Promise<void> | void;
  onBlockSeller?: (identifier: string, label?: string) => Promise<void> | void;
};

const MIN_ZOOM = 1;
const MAX_ZOOM = 3;
const ZOOM_STEP = 0.5;

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export default function MarketplaceImageLightbox({
  items,
  activeIndex,
  onSelectIndex,
  onClose,
  onViewCommunityListing,
  onReportItem,
  onBlockSeller,
}: MarketplaceImageLightboxProps) {
  const safeIndex = clamp(activeIndex, 0, Math.max(0, items.length - 1));
  const item = items[safeIndex];

  // Track zoom & pan scoped to the currently viewed item id so switching items resets cleanly without setState-in-effect
  const [viewState, setViewState] = useState<{
    itemId: string;
    zoom: number;
    offsetX: number;
    offsetY: number;
  }>(() => ({
    itemId: item?.id ?? '',
    zoom: 1,
    offsetX: 0,
    offsetY: 0,
  }));

  const currentZoom = viewState.itemId === item?.id ? viewState.zoom : 1;
  const currentOffsetX = viewState.itemId === item?.id ? viewState.offsetX : 0;
  const currentOffsetY = viewState.itemId === item?.id ? viewState.offsetY : 0;

  const dragRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    originX: number;
    originY: number;
    moved: boolean;
  } | null>(null);
  const pinchRef = useRef<{
    distance: number;
    startZoom: number;
  } | null>(null);
  const pointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const stageRef = useRef<HTMLDivElement>(null);

  const hasPrev = items.length > 1;
  const hasNext = items.length > 1;

  const goPrev = () => {
    if (!hasPrev) return;
    const nextIdx = (safeIndex - 1 + items.length) % items.length;
    onSelectIndex(nextIdx);
  };

  const goNext = () => {
    if (!hasNext) return;
    const nextIdx = (safeIndex + 1) % items.length;
    onSelectIndex(nextIdx);
  };

  const updateZoom = (nextZoomRaw: number) => {
    if (!item) return;
    const nextZoom = Number(clamp(nextZoomRaw, MIN_ZOOM, MAX_ZOOM).toFixed(2));
    setViewState((prev) => {
      const same = prev.itemId === item.id;
      const ox = same ? prev.offsetX : 0;
      const oy = same ? prev.offsetY : 0;
      return {
        itemId: item.id,
        zoom: nextZoom,
        offsetX: nextZoom <= 1 ? 0 : ox,
        offsetY: nextZoom <= 1 ? 0 : oy,
      };
    });
  };

  const resetZoom = () => {
    if (!item) return;
    setViewState({ itemId: item.id, zoom: 1, offsetX: 0, offsetY: 0 });
  };

  const toggleTapZoom = () => {
    if (!item?.imageUrl) return;
    if (currentZoom > 1.05) {
      resetZoom();
    } else {
      updateZoom(2.25);
    }
  };

  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    const previousPaddingRight = document.body.style.paddingRight;
    const scrollbarWidth = window.innerWidth - document.documentElement.clientWidth;

    document.body.style.overflow = 'hidden';
    if (scrollbarWidth > 0) {
      document.body.style.paddingRight = `${scrollbarWidth}px`;
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
      } else if (event.key === 'ArrowLeft' && items.length > 1) {
        event.preventDefault();
        onSelectIndex((safeIndex - 1 + items.length) % items.length);
      } else if (event.key === 'ArrowRight' && items.length > 1) {
        event.preventDefault();
        onSelectIndex((safeIndex + 1) % items.length);
      } else if (event.key === '+' || event.key === '=') {
        event.preventDefault();
        if (item) {
          setViewState((prev) => {
            const baseZoom = prev.itemId === item.id ? prev.zoom : 1;
            const nextZoom = Number(clamp(baseZoom + ZOOM_STEP, MIN_ZOOM, MAX_ZOOM).toFixed(2));
            return {
              itemId: item.id,
              zoom: nextZoom,
              offsetX: prev.itemId === item.id ? prev.offsetX : 0,
              offsetY: prev.itemId === item.id ? prev.offsetY : 0,
            };
          });
        }
      } else if (event.key === '-') {
        event.preventDefault();
        if (item) {
          setViewState((prev) => {
            const baseZoom = prev.itemId === item.id ? prev.zoom : 1;
            const nextZoom = Number(clamp(baseZoom - ZOOM_STEP, MIN_ZOOM, MAX_ZOOM).toFixed(2));
            return {
              itemId: item.id,
              zoom: nextZoom,
              offsetX: nextZoom <= 1 ? 0 : prev.itemId === item.id ? prev.offsetX : 0,
              offsetY: nextZoom <= 1 ? 0 : prev.itemId === item.id ? prev.offsetY : 0,
            };
          });
        }
      } else if (event.key === '0' && item) {
        event.preventDefault();
        setViewState({ itemId: item.id, zoom: 1, offsetX: 0, offsetY: 0 });
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.body.style.paddingRight = previousPaddingRight;
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [item, items.length, onClose, onSelectIndex, safeIndex]);

  if (!item || typeof document === 'undefined') return null;

  const handlePointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    if (!item.imageUrl) return;
    stageRef.current?.setPointerCapture(event.pointerId);
    pointersRef.current.set(event.pointerId, { x: event.clientX, y: event.clientY });

    if (pointersRef.current.size === 2) {
      const [a, b] = Array.from(pointersRef.current.values());
      const dist = Math.hypot(a.x - b.x, a.y - b.y);
      pinchRef.current = { distance: Math.max(dist, 1), startZoom: currentZoom };
      dragRef.current = null;
      return;
    }

    if (pointersRef.current.size === 1) {
      dragRef.current = {
        pointerId: event.pointerId,
        startX: event.clientX,
        startY: event.clientY,
        originX: currentOffsetX,
        originY: currentOffsetY,
        moved: false,
      };
    }
  };

  const handlePointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    if (!pointersRef.current.has(event.pointerId)) return;
    pointersRef.current.set(event.pointerId, { x: event.clientX, y: event.clientY });

    if (pointersRef.current.size === 2 && pinchRef.current) {
      const [a, b] = Array.from(pointersRef.current.values());
      const dist = Math.hypot(a.x - b.x, a.y - b.y);
      const scaleFactor = dist / pinchRef.current.distance;
      updateZoom(pinchRef.current.startZoom * scaleFactor);
      return;
    }

    if (dragRef.current && dragRef.current.pointerId === event.pointerId && currentZoom > 1.02) {
      const dx = event.clientX - dragRef.current.startX;
      const dy = event.clientY - dragRef.current.startY;
      if (Math.hypot(dx, dy) > 4) {
        dragRef.current.moved = true;
      }
      const maxPan = 180 * (currentZoom - 1);
      setViewState({
        itemId: item.id,
        zoom: currentZoom,
        offsetX: clamp(dragRef.current.originX + dx, -maxPan, maxPan),
        offsetY: clamp(dragRef.current.originY + dy, -maxPan, maxPan),
      });
    }
  };

  const handlePointerUpOrCancel = (event: React.PointerEvent<HTMLDivElement>) => {
    pointersRef.current.delete(event.pointerId);
    if (pointersRef.current.size < 2) {
      pinchRef.current = null;
    }
    if (dragRef.current && dragRef.current.pointerId === event.pointerId) {
      const wasTap = !dragRef.current.moved;
      dragRef.current = null;
      if (wasTap && event.type === 'pointerup') {
        toggleTapZoom();
      }
    }
  };

  const handleWheel = (event: React.WheelEvent<HTMLDivElement>) => {
    if (!item.imageUrl) return;
    event.preventDefault();
    const delta = event.deltaY < 0 ? 0.25 : -0.25;
    updateZoom(currentZoom + delta);
  };

  const zoomPercent = Math.round(currentZoom * 100);

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Product preview: ${item.title}`}
      className="fixed inset-0 z-[120] flex flex-col bg-[#040D09]/95 text-[#E7EFEA] backdrop-blur-md"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      {/* Top Bar */}
      <div className="flex shrink-0 items-center justify-between gap-2 border-b border-[#24372D] bg-[#091510]/90 px-3 py-2.5 sm:px-5">
        <div className="flex min-w-0 items-center gap-2">
          <span className="inline-flex shrink-0 items-center rounded border border-[#34D399]/35 bg-[#34D399]/10 px-2 py-0.5 text-[10px] font-bold text-[#6EE7B7]">
            {item.category}
          </span>
          {items.length > 1 && (
            <span className="shrink-0 font-mono text-[11px] font-semibold text-[#829189]">
              {safeIndex + 1} / {items.length}
            </span>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          {item.imageUrl && (
            <div className="flex items-center rounded-md border border-[#24372D] bg-[#111D18] p-0.5">
              <button
                type="button"
                onClick={() => updateZoom(currentZoom - ZOOM_STEP)}
                disabled={currentZoom <= MIN_ZOOM}
                aria-label="Zoom out"
                className="flex size-8 items-center justify-center rounded text-[#C4D0C9] transition-colors hover:bg-[#1A2D24] hover:text-white disabled:opacity-35"
              >
                <ZoomOut aria-hidden="true" className="size-4" />
              </button>
              <button
                type="button"
                onClick={resetZoom}
                aria-label="Reset zoom to 100%"
                className="min-w-12 px-1.5 font-mono text-[11px] font-bold text-[#6EE7B7] hover:text-white"
              >
                {zoomPercent}%
              </button>
              <button
                type="button"
                onClick={() => updateZoom(currentZoom + ZOOM_STEP)}
                disabled={currentZoom >= MAX_ZOOM}
                aria-label="Zoom in"
                className="flex size-8 items-center justify-center rounded text-[#C4D0C9] transition-colors hover:bg-[#1A2D24] hover:text-white disabled:opacity-35"
              >
                <ZoomIn aria-hidden="true" className="size-4" />
              </button>
              {currentZoom > 1.02 && (
                <button
                  type="button"
                  onClick={resetZoom}
                  aria-label="Fit image to screen"
                  className="ml-0.5 flex size-8 items-center justify-center rounded border-l border-[#24372D] text-[#9AA9A0] hover:bg-[#1A2D24] hover:text-white"
                >
                  <RotateCcw aria-hidden="true" className="size-3.5" />
                </button>
              )}
            </div>
          )}

          <button
            type="button"
            onClick={onClose}
            aria-label="Close product preview"
            className="flex size-9 items-center justify-center rounded-md border border-[#2A4033] bg-[#111D18] text-[#E7EFEA] transition-colors hover:border-[#34D399]/60 hover:bg-[#1A2D24]"
          >
            <X aria-hidden="true" className="size-4" />
          </button>
        </div>
      </div>

      {/* Main Interactive Zoom Stage */}
      <div className="relative flex min-h-0 flex-1 items-center justify-center overflow-hidden px-3 py-4 sm:px-14">
        {hasPrev && (
          <button
            type="button"
            onClick={goPrev}
            aria-label="Previous product"
            className="absolute left-2 top-1/2 z-20 flex size-10 -translate-y-1/2 items-center justify-center rounded-full border border-[#2A4033] bg-[#0B1511]/85 text-[#E7EFEA] shadow-lg backdrop-blur-sm transition-colors hover:border-[#34D399] hover:text-[#6EE7B7] sm:left-4 sm:size-11"
          >
            <ChevronLeft aria-hidden="true" className="size-5" />
          </button>
        )}

        <div
          ref={stageRef}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUpOrCancel}
          onPointerCancel={handlePointerUpOrCancel}
          onWheel={handleWheel}
          className={`relative flex size-full max-w-4xl select-none items-center justify-center overflow-hidden rounded-xl border border-[#24372D] bg-[#0A1410] ${
            item.imageUrl
              ? currentZoom > 1.02
                ? 'cursor-grab touch-none active:cursor-grabbing'
                : 'cursor-zoom-in touch-none'
              : ''
          }`}
        >
          {sanitizeImageUrl(item.imageUrl) ? (
            <>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={sanitizeImageUrl(item.imageUrl) ?? ''}
                alt={item.title}
                draggable={false}
                style={{
                  transform: `translate3d(${currentOffsetX}px, ${currentOffsetY}px, 0) scale(${currentZoom})`,
                }}
                className="max-h-full max-w-full object-contain p-3 transition-transform duration-150 ease-out will-change-transform sm:p-6"
              />
              <span className="pointer-events-none absolute bottom-3 left-1/2 -translate-x-1/2 rounded-full border border-white/10 bg-black/65 px-3 py-1 text-[10px] font-semibold text-[#D6E2DC] backdrop-blur-sm">
                {currentZoom > 1.02
                  ? 'Drag to pan · Tap to reset'
                  : 'Tap or pinch to zoom in'}
              </span>
            </>
          ) : (
            <div className="flex flex-col items-center justify-center p-8 text-center">
              <span className="text-6xl">{item.emoji || '🧪'}</span>
              <p className="mt-3 text-sm font-semibold text-[#9AA9A0]">No product photo uploaded</p>
            </div>
          )}
        </div>

        {hasNext && (
          <button
            type="button"
            onClick={goNext}
            aria-label="Next product"
            className="absolute right-2 top-1/2 z-20 flex size-10 -translate-y-1/2 items-center justify-center rounded-full border border-[#2A4033] bg-[#0B1511]/85 text-[#E7EFEA] shadow-lg backdrop-blur-sm transition-colors hover:border-[#34D399] hover:text-[#6EE7B7] sm:right-4 sm:size-11"
          >
            <ChevronRight aria-hidden="true" className="size-5" />
          </button>
        )}
      </div>

      {/* Bottom Product Details & Action Dock */}
      <div className="shrink-0 border-t border-[#24372D] bg-[#0B1712] px-4 py-3.5 sm:px-6 sm:py-4">
        <div className="mx-auto flex max-w-4xl flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0 flex-1">
            <h2 className="line-clamp-2 text-sm font-extrabold text-[#F0F5F2] sm:text-base">
              {item.title}
            </h2>
            <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-[#9AA9A0]">
              <span className="inline-flex items-center gap-1 font-medium text-[#C4D0C9]">
                <Store aria-hidden="true" className="size-3 text-[#34D399]" />
                {item.sellerName}
              </span>
              <span className="inline-flex items-center gap-1">
                <MapPin aria-hidden="true" className="size-3 text-[#67E8F9]" />
                {item.county}
              </span>
              {item.stockLabel && (
                <span
                  className={`inline-flex items-center gap-1 font-semibold ${
                    item.outOfStock ? 'text-[#FDA4AF]' : 'text-[#6EE7B7]'
                  }`}
                >
                  <Package aria-hidden="true" className="size-3" />
                  {item.stockLabel}
                </span>
              )}
            </div>
            {item.description && (
              <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-[#829189]">
                {item.description}
              </p>
            )}
          </div>

          <div className="flex shrink-0 items-center justify-between gap-3 border-t border-[#1F3429] pt-2.5 sm:border-t-0 sm:pt-0">
            <div className="text-left sm:text-right">
              <p className="font-mono text-base font-black text-[#6EE7B7] sm:text-lg">
                {item.priceLabel}
              </p>
              {item.unitLabel && (
                <p className="text-[10px] text-[#829189]">per {item.unitLabel}</p>
              )}
            </div>

            {item.kind === 'agro' ? (
              <div className="flex flex-wrap items-center gap-2">
                {item.phoneHref ? (
                  <a
                    href={`tel:${item.phoneHref}`}
                    className="inline-flex min-h-10 items-center gap-1.5 rounded-lg bg-[#34D399] px-4 py-2 text-xs font-extrabold text-[#07150F] transition-colors hover:bg-[#6EE7B7]"
                  >
                    <Phone aria-hidden="true" className="size-3.5" />
                    <span>Call {item.phone}</span>
                  </a>
                ) : (
                  <span className="inline-flex min-h-10 items-center rounded-lg border border-[#2A4033] px-3 py-2 text-xs font-semibold text-[#829189]">
                    Phone unavailable
                  </span>
                )}
                {onReportItem && (
                  <button
                    type="button"
                    onClick={() => void onReportItem(item)}
                    aria-label={`Report ${item.title}`}
                    title="Report listing"
                    className="inline-flex min-h-10 items-center gap-1 rounded-lg border border-[#2A4033] bg-[#0B1511] px-2.5 py-2 text-[11px] font-semibold text-[#9AA9A0] hover:border-[#FBBF24]/50 hover:text-[#FCD34D]"
                  >
                    <Flag aria-hidden="true" className="size-3.5" />
                    <span>Report</span>
                  </button>
                )}
                {onBlockSeller && (item.sellerIdentifier || item.sellerName) && (
                  <button
                    type="button"
                    onClick={() => {
                      void onBlockSeller(item.sellerIdentifier || item.sellerName, item.sellerName);
                      onClose();
                    }}
                    aria-label={`Block ${item.sellerName}`}
                    title={`Block ${item.sellerName}`}
                    className="inline-flex min-h-10 items-center gap-1 rounded-lg border border-[#2A4033] bg-[#0B1511] px-2.5 py-2 text-[11px] font-semibold text-[#9AA9A0] hover:border-[#FB7185]/50 hover:text-[#FDA4AF]"
                  >
                    <Ban aria-hidden="true" className="size-3.5" />
                    <span>Block</span>
                  </button>
                )}
              </div>
            ) : (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onViewCommunityListing?.(item.id);
                }}
                className="inline-flex min-h-10 items-center gap-1.5 rounded-lg bg-[#34D399] px-4 py-2 text-xs font-extrabold text-[#07150F] transition-colors hover:bg-[#6EE7B7]"
              >
                <span>Full listing</span>
                <ExternalLink aria-hidden="true" className="size-3.5" />
              </button>
            )}
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}
