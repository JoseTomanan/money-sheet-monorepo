import {
  Bus, HeartPulse, House, Landmark, Shapes, ShoppingBag, Utensils,
  type LucideIcon,
} from "lucide-react";
import type { CATEGORY_ORDER } from "../lib/theme";
import { Icon } from "./ui/icon";

const glyphs: Record<(typeof CATEGORY_ORDER)[number], LucideIcon> = {
  HOUSING: House,
  FOOD: Utensils,
  TRANSIT: Bus,
  HEALTH: HeartPulse,
  FINANCE: Landmark,
  LIFESTYLE: ShoppingBag,
  MISC: Shapes,
};

export function CategoryIcon({ category }: { category: keyof typeof glyphs }) {
  return (
    <span className="category-icon">
      <Icon glyph={glyphs[category]} />
    </span>
  );
}
