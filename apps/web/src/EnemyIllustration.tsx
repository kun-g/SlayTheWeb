import React from 'react';
import { getMonsterPortrait } from './artwork.js';

interface EnemyIllustrationProps {
  defId: string;
  tier: 'normal' | 'elite' | 'boss';
  isAsleep?: boolean;
  size?: number;
}

export function EnemyIllustration({
  defId,
  tier,
  isAsleep = false,
  size = 72,
}: EnemyIllustrationProps): React.ReactElement {
  const frameBorder =
    tier === 'boss'
      ? '2px solid #fbbf24'
      : tier === 'elite'
        ? '2px solid #fb7185'
        : '1.5px solid #64748b';

  const glowShadow =
    tier === 'boss'
      ? '0 0 14px rgba(251, 191, 36, 0.35), 0 6px 14px rgba(0, 0, 0, 0.5)'
      : tier === 'elite'
        ? '0 0 12px rgba(251, 113, 133, 0.28), 0 5px 12px rgba(0, 0, 0, 0.45)'
        : '0 5px 12px rgba(0, 0, 0, 0.45)';

  return (
    <div
      className="enemy-portrait-frame"
      style={{
        position: 'relative',
        width: size,
        height: size,
        borderRadius: 12,
        overflow: 'hidden',
        border: frameBorder,
        boxShadow: glowShadow,
        flexShrink: 0,
        background: '#0b0f17',
      }}
    >
      <img
        src={getMonsterPortrait(defId)}
        alt={defId}
        style={{
          width: '100%',
          height: '100%',
          objectFit: 'cover',
          display: 'block',
          filter: isAsleep ? 'brightness(0.68) saturate(0.75)' : 'none',
        }}
      />
      {tier !== 'normal' && (
        <span
          style={{
            position: 'absolute',
            bottom: 3,
            right: 3,
            fontSize: 9.5,
            fontWeight: 900,
            padding: '1px 5px',
            borderRadius: 4,
            background: tier === 'boss' ? 'rgba(120, 53, 15, 0.92)' : 'rgba(136, 19, 55, 0.92)',
            color: tier === 'boss' ? '#fef08a' : '#ffe4e6',
            border: `1px solid ${tier === 'boss' ? '#fbbf24' : '#fb7185'}`,
          }}
        >
          {tier === 'boss' ? 'BOSS' : '精英'}
        </span>
      )}
      {isAsleep && (
        <span
          style={{
            position: 'absolute',
            top: 3,
            right: 4,
            fontSize: 10,
            fontWeight: 800,
            color: '#bae6fd',
            textShadow: '0 1px 4px #000',
          }}
        >
          Zzz
        </span>
      )}
    </div>
  );
}

export function PotionBottleSvg({ active }: { active: boolean }): React.ReactElement {
  return (
    <svg width="26" height="26" viewBox="0 0 32 32" aria-hidden="true" style={{ flexShrink: 0 }}>
      <rect x="12" y="3" width="8" height="4" rx="1.5" fill={active ? '#d97706' : '#475569'} />
      <path
        d="M13 7 L19 7 L19 12 L26 21 C27 25, 24 29, 16 29 C8 29, 5 25, 6 21 L13 12 Z"
        fill={active ? '#10b981' : '#1e293b'}
        stroke={active ? '#a7f3d0' : '#64748b'}
        strokeWidth="1.8"
      />
      {active && <circle cx="13" cy="22" r="2.2" fill="#d1fae5" opacity="0.85" />}
    </svg>
  );
}

export function RelicMedallionSvg({ highlight }: { highlight?: boolean }): React.ReactElement {
  return (
    <svg width="24" height="24" viewBox="0 0 32 32" aria-hidden="true" style={{ flexShrink: 0 }}>
      <polygon
        points="16,3 27,9.5 27,22.5 16,29 5,22.5 5,9.5"
        fill={highlight ? '#78350f' : '#1e293b'}
        stroke={highlight ? '#fde047' : '#fbbf24'}
        strokeWidth="2"
      />
      <circle cx="16" cy="16" r="5" fill={highlight ? '#fde047' : '#f59e0b'} />
    </svg>
  );
}
