import { qrMatrix } from "../../lib/qrCode";

export default function QrCodeSvg({ value, size = 176 }) {
  const matrix = qrMatrix(value || "SMIU-ID-PENDING");
  const quiet = 4; const width = matrix.length + quiet * 2;
  const path = matrix.flatMap((row, y) => row.flatMap((dark, x) => dark ? [`M${x + quiet},${y + quiet}h1v1h-1z`] : [])).join("");
  return <svg role="img" aria-label="Scannable SMIU identity QR code" viewBox={`0 0 ${width} ${width}`} width={size} height={size} shapeRendering="crispEdges" className="bg-white p-2"><rect width={width} height={width} fill="white" /><path d={path} fill="black" /></svg>;
}
