'use client';

import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import type { MenuPhoto } from '@/lib/scrapers/types';

export function PhotoModal({
  name,
  photo,
  onClose,
}: {
  name: string;
  photo: MenuPhoto;
  onClose: () => void;
}) {
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = overflow;
    };
  }, [onClose]);

  // Portal out of the card: its backdrop-filter would trap position: fixed.
  return createPortal(
    <div className="photo-backdrop" onMouseDown={onClose}>
      <div
        className="photo-modal"
        role="dialog"
        aria-modal="true"
        aria-label={`Fotka menu ${name}`}
        onMouseDown={(e) => e.stopPropagation()}
      >
        <span className="pwd-corner pwd-corner--tl" aria-hidden="true" />
        <span className="pwd-corner pwd-corner--tr" aria-hidden="true" />
        <span className="pwd-corner pwd-corner--bl" aria-hidden="true" />
        <span className="pwd-corner pwd-corner--br" aria-hidden="true" />
        <div className="pwd-term-line">
          <span>$ open {name}.jpg</span>
          <span className="pwd-term-status">[FOTO]</span>
        </div>
        {/* eslint-disable-next-line @next/next/no-img-element -- Blob image at its own size, no optimizer needed */}
        <img className="photo-img" src={photo.src} alt={`Polední menu ${name} z Facebooku`} />
        <div className="photo-actions">
          <a className="pwd-btn" href={photo.postUrl} target="_blank" rel="noopener noreferrer">
            [ FB příspěvek ↗ ]
          </a>
          <button ref={closeRef} type="button" className="pwd-btn pwd-btn--primary" onClick={onClose}>
            [ esc ]
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
