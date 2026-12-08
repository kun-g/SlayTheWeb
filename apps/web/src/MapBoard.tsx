import React, { useMemo, useState } from 'react';
import type { MapNodeVM } from '@slaytheweb/application';
import type { RoomType } from '@slaytheweb/domain';

interface MapBoardProps {
  actTitle: string;
  bossName: string;
  nodes: MapNodeVM[];
  theme: 'dark' | 'light';
  onSelectNode: (nodeId: string) => void;
}

const ROOM_NAME: Record<RoomType, string> = {
  monster: '普通怪物',
  elite: '精英强敌',
  rest: '营火休整',
  shop: '神秘商人',
  event: '未知奇遇',
  treasure: '古老宝箱',
  boss: '守关首领',
};

interface RoomPalette {
  fill: string;
  stroke: string;
  icon: string;
}

const DARK_ROOM_PALETTE: Record<RoomType, RoomPalette> = {
  monster: { fill: '#232b3a', stroke: '#94a3b8', icon: '#f8fafc' },
  elite: { fill: '#3f1a28', stroke: '#fb7185', icon: '#ffe4e6' },
  rest: { fill: '#3d2213', stroke: '#fb923c', icon: '#ffedd5' },
  shop: { fill: '#382e10', stroke: '#facc15', icon: '#fef9c3' },
  event: { fill: '#143147', stroke: '#38bdf8', icon: '#e0f2fe' },
  treasure: { fill: '#3b2a10', stroke: '#f59e0b', icon: '#fef3c7' },
  boss: { fill: '#451a23', stroke: '#fbbf24', icon: '#fef08a' },
};

const LIGHT_ROOM_PALETTE: Record<RoomType, RoomPalette> = {
  monster: { fill: '#eef2f6', stroke: '#334155', icon: '#0f172a' },
  elite: { fill: '#ffe4e6', stroke: '#be123c', icon: '#881337' },
  rest: { fill: '#ffedd5', stroke: '#c2410c', icon: '#7c2d12' },
  shop: { fill: '#fef9c3', stroke: '#a16207', icon: '#713f12' },
  event: { fill: '#e0f2fe', stroke: '#0369a1', icon: '#0c4a6e' },
  treasure: { fill: '#fef3c7', stroke: '#b45309', icon: '#78350f' },
  boss: { fill: '#fee2e2', stroke: '#b91c1c', icon: '#991b1b' },
};

function renderVectorRoomGlyph(type: RoomType, cx: number, cy: number, color: string): React.ReactElement {
  switch (type) {
    case 'monster':
      return (
        <g stroke={color} strokeWidth={2.2} strokeLinecap="round" fill="none">
          <line x1={cx - 6} y1={cy - 6} x2={cx + 6} y2={cy + 6} />
          <line x1={cx + 6} y1={cy - 6} x2={cx - 6} y2={cy + 6} />
          <line x1={cx - 7} y1={cy + 2} x2={cx - 2} y2={cy + 7} />
          <line x1={cx + 7} y1={cy + 2} x2={cx + 2} y2={cy + 7} />
        </g>
      );
    case 'elite':
      return (
        <g stroke={color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" fill="none">
          <path d={`M ${cx - 7} ${cy - 6} L ${cx - 4} ${cy - 1} L ${cx + 4} ${cy - 1} L ${cx + 7} ${cy - 6}`} />
          <circle cx={cx} cy={cy + 2} r={5} />
          <circle cx={cx - 2} cy={cy + 1.5} r={0.9} fill={color} />
          <circle cx={cx + 2} cy={cy + 1.5} r={0.9} fill={color} />
        </g>
      );
    case 'rest':
      return (
        <path
          d={`M ${cx} ${cy - 7} C ${cx + 5} ${cy - 2}, ${cx + 6} ${cy + 3}, ${cx} ${cy + 7} C ${cx - 6} ${cy + 3}, ${cx - 5} ${cy - 2}, ${cx} ${cy - 7} Z`}
          fill="none"
          stroke={color}
          strokeWidth={2.1}
          strokeLinejoin="round"
        />
      );
    case 'shop':
      return (
        <text
          x={cx}
          y={cy + 4.5}
          textAnchor="middle"
          fill={color}
          fontSize="13.5"
          fontWeight="800"
          fontFamily="monospace"
        >
          $
        </text>
      );
    case 'event':
      return (
        <text
          x={cx}
          y={cy + 5}
          textAnchor="middle"
          fill={color}
          fontSize="15"
          fontWeight="900"
          fontFamily="sans-serif"
        >
          ?
        </text>
      );
    case 'treasure':
      return (
        <g stroke={color} strokeWidth={2} fill="none" strokeLinejoin="round">
          <rect x={cx - 6.5} y={cy - 4.5} width={13} height={9.5} rx={1.5} />
          <line x1={cx - 6.5} y1={cy - 0.5} x2={cx + 6.5} y2={cy - 0.5} />
          <line x1={cx} y1={cy - 1.5} x2={cx} y2={cy + 2} />
        </g>
      );
    case 'boss':
      return (
        <path
          d={`M ${cx - 9} ${cy + 5} L ${cx - 9} ${cy - 4} L ${cx - 4} ${cy + 1} L ${cx} ${cy - 6} L ${cx + 4} ${cy + 1} L ${cx + 9} ${cy - 4} L ${cx + 9} ${cy + 5} Z`}
          fill="none"
          stroke={color}
          strokeWidth={2.3}
          strokeLinejoin="round"
        />
      );
  }
}

export function MapBoard({
  actTitle,
  bossName,
  nodes,
  theme,
  onSelectNode,
}: MapBoardProps): React.ReactElement {
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const isLight = theme === 'light';
  const palettes = isLight ? LIGHT_ROOM_PALETTE : DARK_ROOM_PALETTE;

  const nodeById = useMemo(() => new Map(nodes.map((n) => [n.id, n])), [nodes]);
  const maxLocalFloor = useMemo(
    () => Math.max(4, ...nodes.map((n) => n.floor)),
    [nodes]
  );
  const isShortAct = maxLocalFloor <= 5;
  const hasBurningElite = useMemo(
    () => nodes.some((n) => Boolean(n.isBurningElite)),
    [nodes]
  );

  const hoveredSubgraph = useMemo(() => {
    const set = new Set<string>();
    if (!hoveredId) return set;
    const queue = [hoveredId];
    while (queue.length > 0) {
      const id = queue.shift()!;
      if (set.has(id)) continue;
      set.add(id);
      const n = nodeById.get(id);
      if (n) {
        for (const nxt of n.nextIds) {
          if (!set.has(nxt)) queue.push(nxt);
        }
      }
    }
    return set;
  }, [hoveredId, nodeById]);

  const svgHeight = isShortAct ? 360 : 618;
  const colX = (col: number) => 68 + col * 86;
  const floorY = (floor: number) =>
    isShortAct ? 298 - (floor - 1) * 74 : 568 - (floor - 1) * 36.5;

  const hoveredNode = hoveredId ? nodeById.get(hoveredId) : undefined;
  const actBaseFloor = nodes[0] ? nodes[0].globalFloor - nodes[0].floor : 0;

  return (
    <div className="map-board">
      <div className="map-header-bar">
        <div>
          <div style={{ fontSize: 18, fontWeight: 800 }}>{actTitle}</div>
          <div style={{ fontSize: 13, color: 'var(--text-muted)', marginTop: 2 }}>
            守关首领：<strong style={{ color: 'var(--gold)' }}>{bossName}</strong>
            {hoveredNode
              ? ` · 预览节点：第 ${hoveredNode.globalFloor} 层【${hoveredNode.isBurningElite ? '烈焰精英（绿宝石钥匙）' : ROOM_NAME[hoveredNode.type]}】${hoveredNode.reachable ? '（点击立刻前往）' : hoveredNode.forwardReachable ? '（后续可达路线）' : '（非当前分支）'}`
              : ' · 悬停任意节点可高亮后续可达路线，点击金色光环节点前进'}
          </div>
        </div>

        <div className="map-legend">
          {(['monster', 'elite', 'rest', 'shop', 'event', 'treasure'] as RoomType[]).map((rt) => (
            <span
              key={rt}
              className="legend-pill"
              style={{
                borderColor: palettes[rt].stroke,
                background: palettes[rt].fill,
                color: palettes[rt].icon,
              }}
            >
              {ROOM_NAME[rt]}
            </span>
          ))}
          {hasBurningElite && (
            <span
              className="legend-pill"
              style={{
                borderColor: isLight ? '#c2410c' : '#fb923c',
                background: isLight ? '#ffedd5' : '#431407',
                color: isLight ? '#9a3412' : '#fed7aa',
              }}
            >
              烈焰精英·绿钥
            </span>
          )}
        </div>
      </div>

      <svg
        viewBox={`0 0 650 ${svgHeight}`}
        className="spire-map-svg"
        role="img"
        aria-label="高塔拓扑路线图"
      >
        {Array.from({ length: maxLocalFloor }, (_, idx) => idx + 1).map((fl) => {
          const y = floorY(fl);
          const globalFl = actBaseFloor + fl;
          return (
            <g key={`guide_${fl}`}>
              <line
                x1={46}
                y1={y}
                x2={620}
                y2={y}
                stroke={isLight ? '#e2ddd2' : '#1f2633'}
                strokeWidth={1}
              />
              <text
                x={14}
                y={y + 4}
                fill={isLight ? '#334155' : '#cbd5e1'}
                fontSize="11.5"
                fontWeight="700"
                fontFamily="monospace"
              >
                {globalFl}F
              </text>
            </g>
          );
        })}

        {nodes.map((n) =>
          n.nextIds.map((nid) => {
            const target = nodeById.get(nid);
            if (!target) return null;
            const isImmediateEdge = n.isCurrent && target.reachable;
            const isVisitedEdge = n.visited && target.visited;
            const isHoveredRoute = hoveredSubgraph.has(n.id) && hoveredSubgraph.has(target.id);
            const isForwardValid = n.forwardReachable && target.forwardReachable;

            let stroke = isLight ? '#94a3b8' : '#5c6b82';
            let width = 1.75;
            let dash: string | undefined = '3 5';

            if (isImmediateEdge) {
              stroke = isLight ? '#d97706' : '#fbbf24';
              width = 3.5;
              dash = undefined;
            } else if (isHoveredRoute) {
              stroke = isLight ? '#0284c7' : '#38bdf8';
              width = 3.0;
              dash = undefined;
            } else if (isVisitedEdge) {
              stroke = isLight ? '#059669' : '#34d399';
              width = 2.8;
              dash = undefined;
            } else if (isForwardValid) {
              stroke = isLight ? '#334155' : '#cbd5e1';
              width = 2.35;
              dash = undefined;
            }

            return (
              <line
                key={`${n.id}->${nid}`}
                x1={colX(n.col)}
                y1={floorY(n.floor)}
                x2={colX(target.col)}
                y2={floorY(target.floor)}
                stroke={stroke}
                strokeWidth={width}
                strokeDasharray={dash}
                strokeLinecap="round"
              />
            );
          })
        )}

        {nodes.map((n) => {
          const cx = colX(n.col);
          const cy = floorY(n.floor);
          const r = n.type === 'boss' ? 23 : 16.5;
          const pal = palettes[n.type];
          const mutedBranch = !n.forwardReachable && !n.visited && !n.isCurrent;

          const circleFill = n.isCurrent
            ? '#e05d26'
            : n.visited
              ? isLight
                ? '#d1fae5'
                : '#14382c'
              : n.isBurningElite
                ? isLight
                  ? '#ffedd5'
                  : '#4a180d'
                : pal.fill;

          const circleStroke = n.reachable
            ? isLight
              ? '#d97706'
              : '#fde047'
            : n.isCurrent
              ? '#ffffff'
              : hoveredSubgraph.has(n.id)
                ? isLight
                  ? '#0284c7'
                  : '#38bdf8'
                : n.visited
                  ? isLight
                    ? '#059669'
                    : '#34d399'
                  : n.isBurningElite
                    ? isLight
                      ? '#ea580c'
                      : '#fb923c'
                    : pal.stroke;

          const iconColor = n.isCurrent
            ? '#ffffff'
            : n.visited
              ? isLight
                ? '#065f46'
                : '#a7f3d0'
              : n.isBurningElite
                ? isLight
                  ? '#9a3412'
                  : '#fed7aa'
                : pal.icon;

          return (
            <g
              key={n.id}
              onMouseEnter={() => setHoveredId(n.id)}
              onMouseLeave={() => setHoveredId((cur) => (cur === n.id ? null : cur))}
              onClick={() => {
                if (n.reachable) onSelectNode(n.id);
              }}
              style={{
                cursor: n.reachable ? 'pointer' : 'default',
                opacity: mutedBranch && !hoveredSubgraph.has(n.id) ? 0.82 : 1,
              }}
            >
              {n.isBurningElite && !n.visited && (
                <circle
                  cx={cx}
                  cy={cy}
                  r={r + 4.2}
                  fill="none"
                  stroke={isLight ? '#ea580c' : '#fb923c'}
                  strokeWidth={2}
                  strokeDasharray="2.5 2.5"
                />
              )}
              {n.reachable && (
                <circle
                  cx={cx}
                  cy={cy}
                  r={r + (n.isBurningElite ? 7.5 : 5)}
                  fill="none"
                  stroke={isLight ? '#f59e0b' : '#fde047'}
                  strokeWidth={2.3}
                  strokeDasharray="4 3"
                />
              )}
              <circle
                cx={cx}
                cy={cy}
                r={r}
                fill={circleFill}
                stroke={circleStroke}
                strokeWidth={n.reachable || n.isCurrent || n.isBurningElite ? 2.8 : 2}
              />
              {renderVectorRoomGlyph(n.type, cx, cy, iconColor)}
            </g>
          );
        })}
      </svg>
    </div>
  );
}
