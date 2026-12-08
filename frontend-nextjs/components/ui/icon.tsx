import type { LucideIcon } from "lucide-react";

const iconSizes = { inline: 12, control: 16, prominent: 20 } as const;

export function Icon({
  glyph: Glyph,
  size = "control",
}: {
  glyph: LucideIcon;
  size?: keyof typeof iconSizes;
}) {
  return (
    <Glyph
      className="ui-icon"
      size={iconSizes[size]}
      strokeWidth={2}
      aria-hidden="true"
    />
  );
}
