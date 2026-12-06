import { useEffect, useState } from "react";

export default function UserAvatar({ name = "User", avatarUrl = "", size = "md" }) {
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [avatarUrl]);

  const initial = String(name || "U").trim().charAt(0).toUpperCase() || "U";

  const sizeClass =
    size === "sm"
      ? "h-8 w-8 text-xs"
      : size === "lg"
      ? "h-11 w-11 text-base"
      : "h-9 w-9 text-sm";

  if (avatarUrl && !imgFailed) {
    return (
      <img
        src={avatarUrl}
        alt={name}
        onError={() => setImgFailed(true)}
        className={`${sizeClass} shrink-0 rounded-full border border-[var(--color-border)] object-cover`}
      />
    );
  }

  return (
    <div
      aria-label={name}
      className={`${sizeClass} flex shrink-0 items-center justify-center rounded-full bg-[var(--color-primary)] font-bold text-white select-none`}
    >
      {initial}
    </div>
  );
}