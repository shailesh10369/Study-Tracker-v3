export function Waves() {
  return (
    <svg className="lab-waves" viewBox="0 0 560 155" preserveAspectRatio="none" aria-hidden="true">
      {Array.from({ length: 22 }, (_, i) => (
        <path
          key={i}
          d={
            'M -20 ' +
            (130 + i * 2) +
            ' C 180 ' +
            (120 - i * 6) +
            ' 195 ' +
            (265 - i * 8) +
            ' 330 ' +
            (65 + i * 3) +
            ' S 480 ' +
            (20 + i * 7) +
            ' 590 ' +
            (80 - i * 5)
          }
          stroke="currentColor"
          opacity={0.22 + i * 0.024}
          fill="none"
          strokeWidth="1.2"
        />
      ))}
    </svg>
  );
}
