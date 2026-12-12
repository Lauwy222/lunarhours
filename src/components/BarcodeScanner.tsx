import { useEffect, useRef, useState } from "react";
import { Notice } from "./ui";
import { normalizeBarcode } from "../../supabase/functions/_shared/food";

export function BarcodeScanner({ onScan, onClose }: { onScan: (code: string) => void; onClose: () => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    let disposed = false, delivered = false;
    let stream: MediaStream | undefined;
    let controls: { stop: () => void } | undefined;
    const stop = () => { controls?.stop(); stream?.getTracks().forEach((track) => track.stop()); };
    const hide = () => { if (document.hidden) { disposed = true; stop(); onClose(); } };
    document.addEventListener("visibilitychange", hide);
    void (async () => {
      try {
        if (!navigator.mediaDevices?.getUserMedia) throw new Error("unsupported");
        const [{ BrowserMultiFormatReader }, { BarcodeFormat, DecodeHintType }] = await Promise.all([import("@zxing/browser"), import("@zxing/library")]);
        if (disposed) return;
        stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: "environment" }, width: { ideal: 1280 }, height: { ideal: 720 } } });
        if (disposed || !video.current) { stop(); return; }
        const hints = new Map([[DecodeHintType.POSSIBLE_FORMATS, [BarcodeFormat.EAN_13, BarcodeFormat.EAN_8, BarcodeFormat.UPC_A, BarcodeFormat.ITF]]]);
        const reader = new BrowserMultiFormatReader(hints, { delayBetweenScanAttempts: 200 });
        controls = await reader.decodeFromStream(stream, video.current, (result, _error, scanner) => {
          if (disposed || delivered || !result) return;
          const code = normalizeBarcode(result.getText());
          if (!code) return;
          delivered = true;
          scanner.stop(); stop(); onScan(code);
        });
        if (disposed || delivered) stop();
      } catch (e) {
        stop();
        if (disposed) return;
        const name = (e as Error).name;
        setError(name === "NotAllowedError" ? "Geef toestemming voor de camera in je browser. Je kunt de barcode ook intypen." : name === "NotFoundError" ? "Geen camera gevonden. Typ de barcode in." : "Camera starten is niet gelukt. Sluit andere camera-apps of typ de barcode in.");
      }
    })();
    return () => { disposed = true; stop(); document.removeEventListener("visibilitychange", hide); };
  }, [onScan, onClose]);
  return <section className="panel scanner" aria-label="Barcode scannen">
    <div className="panel-heading"><h2>Scan een garageartikel</h2><button type="button" onClick={onClose}>Camera sluiten</button></div>
    <video ref={video} muted playsInline autoPlay aria-label="Live camerabeeld" />
    <p>Houd de hele streepjescode scherp in beeld, met voldoende licht.</p>
    <p className="fine">Het camerabeeld blijft op je toestel. Alleen de gelezen barcode wordt opgezocht.</p>
    <Notice error>{error}</Notice>
  </section>;
}
