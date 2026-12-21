import type { CategoryMap } from "../domain/category";
import { columnIndexWithinRange, rangeWidth, SHEET_LAYOUT } from "./sheetLayout";
import { getCategoriesSheet } from "./sheets";

// Physical B:C order. Merged Category cells are blank below the first row.
export type CategoryRow = [category: string, subcategory: string];

export function readCategoryRows(): CategoryRow[] {
  const sh = getCategoriesSheet();
  const lastRow = sh.getLastRow();
  const firstRow = SHEET_LAYOUT.categories.rows.dataFirst;
  const { category, subcategory } = SHEET_LAYOUT.categories.columns;
  if (lastRow < firstRow) return [];

  return sh.getRange(
    firstRow,
    category,
    lastRow - firstRow + 1,
    rangeWidth(category, subcategory),
  ).getValues() as CategoryRow[];
}

export function getCategories(): CategoryMap {
  const firstColumn = SHEET_LAYOUT.categories.columns.category;
  const map: CategoryMap = {};
  let currentCategory = "";

  for (const row of readCategoryRows()) {
    const subcategory = String(row[
      columnIndexWithinRange(SHEET_LAYOUT.categories.columns.subcategory, firstColumn)
    ]).trim();
    const categoryCell = String(row[
      columnIndexWithinRange(SHEET_LAYOUT.categories.columns.category, firstColumn)
    ]).trim();
    if (categoryCell !== "") currentCategory = categoryCell;
    if (subcategory === "" || currentCategory === "") continue;
    if (!map[currentCategory]) map[currentCategory] = [];
    map[currentCategory].push(subcategory);
  }

  return map;
}
