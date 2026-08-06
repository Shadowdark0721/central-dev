export function LiquidBackground() {
  return (
    <div aria-hidden className="liquid-bg">
      <video
        className="liquid-bg-video"
        src="/media/hypnotic-eyes.mp4"
        autoPlay
        muted
        loop
        preload="auto"
        playsInline
      />
      <div className="liquid-bg-base" />
      <div className="liquid-aurora liquid-aurora-1" />
      <div className="liquid-aurora liquid-aurora-2" />
      <div className="liquid-aurora liquid-aurora-3" />
      <div className="liquid-mesh" />
      <div className="liquid-rays" />
      <div className="liquid-orb liquid-orb-1" />
      <div className="liquid-orb liquid-orb-2" />
      <div className="liquid-orb liquid-orb-3" />
    </div>
  );
}
