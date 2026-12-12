// Original decorative drawings: a toran (door garland) and a rangoli ring.
const PETALS = Array.from({ length: 24 }, (_, index) => index * 15);
const PENNANTS = Array.from({ length: 15 }, (_, index) => index * 40 + 20);

export function Toran({ className }) {
  return (
    <svg className={className} viewBox="0 0 600 44" aria-hidden="true">
      <path d="M0 4H600" stroke="var(--color-sand)" strokeOpacity="0.5" strokeWidth="1.5" />
      {PENNANTS.map((x, index) => (
        <g key={x} transform={`translate(${x} 4)`}>
          <path
            d="M-15 0H15L0 26Z"
            fill={index % 2 ? 'var(--color-forest)' : 'var(--color-terracotta)'}
            stroke="var(--color-sand)"
            strokeOpacity="0.6"
          />
          <circle cy="8" r="3" fill="var(--color-cream)" />
          <circle cy="34" r="3.5" fill="var(--color-sand)" />
        </g>
      ))}
    </svg>
  );
}

export function Rangoli({ className }) {
  return (
    <svg className={className} viewBox="-200 -200 400 400" fill="none" aria-hidden="true">
      <circle r="196" stroke="var(--color-sand)" strokeOpacity="0.25" />
      <circle r="164" stroke="var(--color-terracotta)" strokeOpacity="0.6" strokeDasharray="2 9" strokeWidth="3" />
      {PETALS.map((angle) => (
        <g key={angle} transform={`rotate(${angle})`}>
          <path d="M0 -194C13 -183 13 -171 0 -164C-13 -171 -13 -183 0 -194Z" stroke="var(--color-sand)" strokeOpacity="0.45" />
          <circle cy="-178" r="2.5" fill="var(--color-terracotta)" />
        </g>
      ))}
    </svg>
  );
}
