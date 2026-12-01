/**
 * Generates an SVG path for a horizontal serrated ticket edge.
 * When `edge === 'top'`, teeth point upward from `y = height` to `y = 0`.
 * When `edge === 'bottom'`, teeth point downward from `y = 0` to `y = height`.
 */
export function buildSerratedEdgePath(
  width: number,
  height: number,
  edge: 'top' | 'bottom',
  idealPitch = 10
): string {
  const safeWidth = Math.max(40, Math.round(width));
  const count = Math.max(8, Math.round(safeWidth / idealPitch));
  const step = safeWidth / count;

  if (edge === 'top') {
    const parts: string[] = [`M 0 ${height}`];
    for (let index = 0; index < count; index += 1) {
      const startX = index * step;
      const midX = startX + step * 0.5;
      const endX = (index + 1) * step;
      parts.push(`L ${midX.toFixed(2)} 0 L ${endX.toFixed(2)} ${height}`);
    }
    parts.push('Z');
    return parts.join(' ');
  }

  const parts: string[] = [`M 0 0`];
  for (let index = 0; index < count; index += 1) {
    const startX = index * step;
    const midX = startX + step * 0.5;
    const endX = (index + 1) * step;
    parts.push(`L ${midX.toFixed(2)} ${height} L ${endX.toFixed(2)} 0`);
  }
  parts.push('Z');
  return parts.join(' ');
}

/**
 * Generates an SVG path for a full-width paper band with semicircular left and right
 * tear notches cut out of the edges (transparent outside the paper silhouette).
 */
export function buildPerforationBandPath(
  width: number,
  height: number,
  notchRadius: number
): string {
  const safeWidth = Math.max(40, width);
  const midY = height / 2;
  const r = Math.min(notchRadius, midY - 0.5);
  const topY = midY - r;
  const bottomY = midY + r;

  return [
    `M 0 0`,
    `L ${safeWidth} 0`,
    `L ${safeWidth} ${topY.toFixed(2)}`,
    `A ${r} ${r} 0 0 0 ${safeWidth} ${bottomY.toFixed(2)}`,
    `L ${safeWidth} ${height}`,
    `L 0 ${height}`,
    `L 0 ${bottomY.toFixed(2)}`,
    `A ${r} ${r} 0 0 0 0 ${topY.toFixed(2)}`,
    'Z',
  ].join(' ');
}
