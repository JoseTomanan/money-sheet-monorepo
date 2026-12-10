import type { CategoryMap } from './types';

export interface CategoryStyle {
  color: string;
  soft: string;
  pastel: string;
  dot: string;
  darkColor: string;
  darkDot: string;
  darkSoft: string;
  label: string;
  subcategories: string[];
}

/** The fixed top-level budget Categories, in their spreadsheet/display order. */
export const CATEGORY_ORDER = ['HOUSING', 'FOOD', 'TRANSIT', 'HEALTH', 'FINANCE', 'LIFESTYLE', 'MISC'] as const;

type Category = typeof CATEGORY_ORDER[number];

// Balanced (#422): keep the hue of each original dark sRGB color.
// The precomputed chromas are capped at 0.17 after scaling by 1.5 (ink)
// and 1.6 (marker). Lifestyle uses zero chroma for a neutral gray.
function darkCategoryColors(hue: number, inkChroma: number, markerChroma: number) {
  return {
    darkColor: `oklch(0.79 ${inkChroma} ${hue})`,
    darkDot: `oklch(0.76 ${markerChroma} ${hue})`,
    darkSoft: `oklch(0.79 ${inkChroma} ${hue} / 0.06)`,
  };
}

export const CATEGORIES: Record<Category, CategoryStyle> = {
  HOUSING:   { color: '#2a5899', soft: 'rgba(58, 123, 200, 0.14)',  pastel: '#dce8f8', dot: '#2f78bc', ...darkCategoryColors(255.16, 0.0977574, 0.104275), label: 'Housing',
               subcategories: ['Rent', 'Utilities', 'Maintenance'] },
  FOOD:      { color: '#186e34', soft: 'rgba(26, 138, 63, 0.14)',   pastel: '#cdebd6', dot: '#258a46', ...darkCategoryColors(151.567, 0.0916822, 0.0977943), label: 'Food',
               subcategories: ['Groceries', 'Dining'] },
  TRANSIT:   { color: '#9a2e1c', soft: 'rgba(193, 74, 50, 0.14)',   pastel: '#f8ddd9', dot: '#b03636', ...darkCategoryColors(27.3327, 0.111282, 0.118701), label: 'Transit',
               subcategories: ['Commute Fare', 'Auto Maintenance', 'Fuel', 'Parking'] },
  HEALTH:    { color: '#9a5c0a', soft: 'rgba(196, 120, 24, 0.14)',  pastel: '#fdecd0', dot: '#ae5206', ...darkCategoryColors(65.6784, 0.110565, 0.117936), label: 'Health',
               subcategories: ['Consultation Fee', 'Pharmacy', 'Fitness', 'Insurance'] },
  FINANCE:   { color: '#636b0e', soft: 'rgba(138, 150, 24, 0.14)',  pastel: '#eef0c8', dot: '#9e8200', ...darkCategoryColors(98.8007, 0.169319, 0.17), label: 'Finance',
               subcategories: ['Tax', 'Debt', 'Investment', 'Savings'] },
  LIFESTYLE: { color: '#4a4a4a', soft: 'rgba(120, 120, 120, 0.14)', pastel: '#e8e8e8', dot: '#5e5e5e', ...darkCategoryColors(281.196, 0, 0), label: 'Lifestyle',
               subcategories: ['Leisure', 'Entertainment', 'Subscription', 'Grooming', 'Clothing', 'Gifts'] },
  MISC:      { color: '#4e3aab', soft: 'rgba(102, 80, 196, 0.14)',  pastel: '#e4dff8', dot: '#6040b0', ...darkCategoryColors(300.978, 0.105078, 0.112083), label: 'Misc',
               subcategories: ['Career', 'Uniform', 'Tools'] },
};

const FALLBACK_STYLE: CategoryStyle = {
  color: 'var(--muted-foreground)',
  soft: 'var(--muted)',
  pastel: 'var(--muted)',
  dot: 'var(--muted-foreground)',
  darkColor: 'var(--muted-foreground)',
  darkDot: 'var(--muted-foreground)',
  darkSoft: 'var(--muted)',
  label: '',
  subcategories: [],
};

export function resolveCategoryStyle(key: string): CategoryStyle {
  return CATEGORIES[key] ?? { ...FALLBACK_STYLE, label: key };
}

export const CATEGORY_MAP: CategoryMap = Object.fromEntries(
  Object.entries(CATEGORIES).map(([k, v]) => [k, v.subcategories])
);
