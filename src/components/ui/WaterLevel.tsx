// Slosh Gauge (React Bits) adapted to a read-only liquid scale for seven simultaneous gauges.
// CSS keeps the surface moving without starting a WebGL context per day.
import './water.css';
export function WaterLevel({ level }: { level: number }) {
  return (
    <div aria-hidden className="water-meter">
      <div className="water-fill" style={{ height: Math.min(100, Math.max(0, level)) + '%' }} />
    </div>
  );
}
