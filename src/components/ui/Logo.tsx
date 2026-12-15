export function Logo({ size = 20 }: { size?: number }) {
  // orbit mark: theme core + one satellite
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden>
      <circle cx="12" cy="12" r="9" stroke="#E8E8E8" strokeWidth="1.6" />
      <circle cx="12" cy="12" r="3.2" stroke="#E8E8E8" strokeWidth="1.6" />
      <circle cx="18.4" cy="5.6" r="2.4" fill="#1D1D1D" stroke="#E8E8E8" strokeWidth="1.6" />
    </svg>
  );
}
