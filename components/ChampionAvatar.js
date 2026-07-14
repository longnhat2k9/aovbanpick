export default function ChampionAvatar({ name, imageUrl, size = 64, dimmed = false, className = "" }) {
  return (
    <div
      className={`relative flex items-center justify-center overflow-hidden bg-arena-panel2 border border-arena-line ${className}`}
      style={{ width: size, height: size, filter: dimmed ? "grayscale(1) brightness(0.4)" : "none" }}
    >
      {imageUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={imageUrl} alt={name} className="w-full h-full object-cover" />
      ) : (
        <span
          className="font-display text-center leading-tight px-1 text-arena-gold/80"
          style={{ fontSize: Math.max(9, size / 6) }}
        >
          {name || "?"}
        </span>
      )}
    </div>
  );
}
