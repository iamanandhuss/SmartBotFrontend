interface SpeechBubbleIconProps {
  size?: number;
  className?: string;
}

/** Smooth oval outline speech bubble matching the custom remark icon. */
export function SpeechBubbleIcon({ size = 18, className = '' }: SpeechBubbleIconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <path d="M12 3.5c5.25 0 9.5 3.35 9.5 7.5 0 4.15-4.25 7.5-9.5 7.5-.92 0-1.8-.1-2.64-.3L4.2 20.5c-.35.15-.7-.18-.52-.52l1.68-3.43C3.58 15.17 2.5 13.19 2.5 11c0-4.15 4.25-7.5 9.5-7.5z" />
    </svg>
  );
}
