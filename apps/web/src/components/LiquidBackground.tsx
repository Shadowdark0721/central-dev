export function LiquidBackground() {
  return (
    <div className="bg-stage" aria-hidden>
      <video
        className="liquid-bg-video"
        src="/media/hypnotic-eyes.mp4"
        autoPlay
        muted
        loop
        preload="auto"
        playsInline
      />
      <div className="lg-aurora" />
    </div>
  );
}
