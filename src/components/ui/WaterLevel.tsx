// Liquid scale inspired by React Bits Slosh Gauge. Each surface tiles exactly at its endpoints.
import './water.css';
export function WaterLevel({ level }: { level: number }) {
  const fill = Math.min(100, Math.max(0, level));
  return (
    <div className="water-meter" aria-hidden="true">
      {fill > 0 && (
        <div className="water-fill" style={{ height: fill + '%' }}>
          {fill < 100 && (
            <>
              {['back', 'front'].map((side) => (
                <svg
                  key={side}
                  viewBox="0 0 120 18"
                  preserveAspectRatio="none"
                  className={'water-wave ' + side}
                >
                  <path d="M0 8 Q15 0 30 8 T60 8 T90 8 T120 8 V18H0Z" strokeWidth=".8" />
                </svg>
              ))}
            </>
          )}
        </div>
      )}
      <svg className="water-scale" viewBox="0 0 44 100" preserveAspectRatio="none">
        {Array.from({ length: 21 }, (_, i) => (
          <path
            key={i}
            stroke="currentColor"
            strokeWidth={i % 5 ? 0.55 : 1.15}
            opacity={i % 5 ? 0.42 : 0.8}
            d={'M' + (i % 5 ? 37 : 33) + ' ' + (9 + i * 4.1) + ' H41'}
          />
        ))}
      </svg>
    </div>
  );
}
