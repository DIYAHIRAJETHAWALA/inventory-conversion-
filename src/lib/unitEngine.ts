export type UnitFamily = 'weight' | 'volume' | 'count';

export type StandardUnit = 'KG' | 'G' | 'Quintal' | 'L' | 'ML' | 'Piece' | 'Unit';

export type ConsumptionUnit = 'KG' | 'G' | 'L' | 'ML' | 'Piece' | 'Unit';

export type DisplayFormatMode =
  | 'PACK_AND_TOTAL'   // e.g. "10 Goon (250 KG)"
  | 'PACK_PLUS_REM'    // e.g. "9 Goon + 49.5 KG equivalent"
  | 'PACK_ONLY'        // e.g. "10 Goon"
  | 'BASE_ONLY'        // e.g. "250 KG"
  | 'QUINTAL'          // e.g. "2.5 Quintal"
  | 'CONSUMPTION_UNIT'; // e.g. "250000 G"

export class UnitConversionError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'UnitConversionError';
  }
}

interface UnitMeta {
  code: StandardUnit;
  label: string;
  family: UnitFamily;
  baseUnit: 'KG' | 'L' | 'Piece';
  /** Multiply value in this unit by `toBaseFactor` to get baseUnit */
  toBaseFactor: number;
}

export const UNIT_REGISTRY: Record<StandardUnit, UnitMeta> = {
  KG: { code: 'KG', label: 'Kilogram (KG)', family: 'weight', baseUnit: 'KG', toBaseFactor: 1 },
  G: { code: 'G', label: 'Gram (G)', family: 'weight', baseUnit: 'KG', toBaseFactor: 0.001 },
  Quintal: { code: 'Quintal', label: 'Quintal', family: 'weight', baseUnit: 'KG', toBaseFactor: 100 },
  L: { code: 'L', label: 'Litre (L)', family: 'volume', baseUnit: 'L', toBaseFactor: 1 },
  ML: { code: 'ML', label: 'Millilitre (ML)', family: 'volume', baseUnit: 'L', toBaseFactor: 0.001 },
  Piece: { code: 'Piece', label: 'Piece', family: 'count', baseUnit: 'Piece', toBaseFactor: 1 },
  Unit: { code: 'Unit', label: 'Unit', family: 'count', baseUnit: 'Piece', toBaseFactor: 1 },
};

export function roundPrecision(value: number, decimals = 6): number {
  if (!Number.isFinite(value)) return 0;
  const factor = Math.pow(10, decimals);
  return Math.round((value + Number.EPSILON) * factor) / factor;
}

export function formatNumber(value: number, maxDecimals = 3): string {
  const rounded = roundPrecision(value, maxDecimals);
  return rounded.toLocaleString('en-US', {
    minimumFractionDigits: 0,
    maximumFractionDigits: maxDecimals,
  });
}

export function normalizeUnitCode(unit: string): StandardUnit {
  const trimmed = unit.trim();
  const upper = trimmed.toUpperCase();
  if (upper === 'KG' || upper === 'KILOGRAM' || upper === 'KGS') return 'KG';
  if (upper === 'G' || upper === 'GM' || upper === 'GRAM' || upper === 'GRAMS') return 'G';
  if (upper === 'QUINTAL' || upper === 'QTL') return 'Quintal';
  if (upper === 'L' || upper === 'LTR' || upper === 'LITRE' || upper === 'LITER' || upper === 'LITRES') return 'L';
  if (upper === 'ML' || upper === 'MILLILITRE' || upper === 'MILLILITER') return 'ML';
  if (upper === 'PIECE' || upper === 'PCS' || upper === 'PC' || upper === 'PIECES') return 'Piece';
  if (upper === 'UNIT' || upper === 'UNITS') return 'Unit';
  throw new UnitConversionError(`Unsupported standard unit: "${unit}"`);
}

export function getUnitMeta(unit: string): UnitMeta {
  const code = normalizeUnitCode(unit);
  return UNIT_REGISTRY[code];
}

export function areUnitsCompatible(unitA: string, unitB: string, densityGPerMl?: number | null): boolean {
  const metaA = getUnitMeta(unitA);
  const metaB = getUnitMeta(unitB);
  if (metaA.family === metaB.family) return true;
  if (
    densityGPerMl &&
    densityGPerMl > 0 &&
    ((metaA.family === 'weight' && metaB.family === 'volume') ||
      (metaA.family === 'volume' && metaB.family === 'weight'))
  ) {
    return true;
  }
  return false;
}

/**
 * Converts a quantity from `fromUnit` to `toUnit`.
 * Throws UnitConversionError if families are incompatible (unless explicit density is provided for weight <-> volume).
 */
export function convertUnit(
  quantity: number,
  fromUnit: string,
  toUnit: string,
  densityGPerMl?: number | null
): number {
  if (!Number.isFinite(quantity)) {
    throw new UnitConversionError('Quantity must be a finite number.');
  }
  const fromMeta = getUnitMeta(fromUnit);
  const toMeta = getUnitMeta(toUnit);

  if (fromMeta.code === toMeta.code) {
    return roundPrecision(quantity, 6);
  }

  if (fromMeta.family === toMeta.family) {
    // Convert via family base unit using exact decimal scaling
    const inBase = quantity * fromMeta.toBaseFactor;
    return roundPrecision(inBase / toMeta.toBaseFactor, 6);
  }

  // Weight <-> Volume only allowed with explicit density (g/mL == kg/L)
  if (densityGPerMl && densityGPerMl > 0) {
    if (fromMeta.family === 'weight' && toMeta.family === 'volume') {
      const kg = quantity * fromMeta.toBaseFactor;
      const litres = kg / densityGPerMl;
      return roundPrecision(litres / toMeta.toBaseFactor, 6);
    }
    if (fromMeta.family === 'volume' && toMeta.family === 'weight') {
      const litres = quantity * fromMeta.toBaseFactor;
      const kg = litres * densityGPerMl;
      return roundPrecision(kg / toMeta.toBaseFactor, 6);
    }
  }

  throw new UnitConversionError(
    `Incompatible unit conversion: cannot convert "${fromMeta.code}" (${fromMeta.family}) to "${toMeta.code}" (${toMeta.family}) without an explicit conversion/density.`
  );
}

export interface MaterialUnitConfig {
  purchaseUnitName: string;     // e.g. "Goon", "Bag", "Drum"
  conversionQty: number;        // e.g. 25 (1 Goon = 25 KG)
  conversionUnit: StandardUnit; // e.g. "KG"
  consumptionUnit: ConsumptionUnit; // e.g. "G"
  displayMode: DisplayFormatMode;
  displayUnit?: StandardUnit | null;
  displayPackName?: string | null;
  displayPackQty?: number | null;
  densityGPerMl?: number | null;
}

/**
 * Validates that a material's purchase conversion unit and consumption unit are compatible.
 */
export function validateMaterialUnitConfig(config: MaterialUnitConfig): void {
  if (!config.purchaseUnitName || !config.purchaseUnitName.trim()) {
    throw new UnitConversionError('Purchase unit name is required.');
  }
  if (!Number.isFinite(config.conversionQty) || config.conversionQty <= 0) {
    throw new UnitConversionError('Conversion quantity must be greater than 0.');
  }
  const convMeta = getUnitMeta(config.conversionUnit);
  const consMeta = getUnitMeta(config.consumptionUnit);

  if (!areUnitsCompatible(convMeta.code, consMeta.code, config.densityGPerMl)) {
    throw new UnitConversionError(
      `Incompatible units: Purchase conversion unit "${convMeta.code}" (${convMeta.family}) cannot be used with consumption unit "${consMeta.code}" (${consMeta.family}).`
    );
  }

  if (config.displayMode === 'QUINTAL' && convMeta.family !== 'weight') {
    throw new UnitConversionError('Quintal display format is only valid for weight-based materials.');
  }
}

/**
 * Returns the canonical base unit for a material based on its conversionUnit ('KG' | 'L' | 'Piece').
 */
export function getMaterialBaseUnit(conversionUnit: string): 'KG' | 'L' | 'Piece' {
  return getUnitMeta(conversionUnit).baseUnit;
}

/**
 * Converts a purchase quantity (in Purchase Units, e.g. 10 Goon) into:
 * - conversionUnitQty (e.g. 250 KG)
 * - baseUnitQty (e.g. 250 KG or 0.25 KG if conversionUnit was G)
 * - consumptionUnitQty (e.g. 250000 G)
 */
export function calculatePurchaseEquivalent(
  purchaseQty: number,
  config: MaterialUnitConfig
): {
  purchaseQty: number;
  purchaseUnitName: string;
  conversionUnitQty: number;
  conversionUnit: StandardUnit;
  baseUnitQty: number;
  baseUnit: 'KG' | 'L' | 'Piece';
  consumptionUnitQty: number;
  consumptionUnit: ConsumptionUnit;
} {
  validateMaterialUnitConfig(config);
  const conversionUnitQty = roundPrecision(purchaseQty * config.conversionQty, 6);
  const baseUnit = getMaterialBaseUnit(config.conversionUnit);
  const baseUnitQty = convertUnit(conversionUnitQty, config.conversionUnit, baseUnit, config.densityGPerMl);
  const consumptionUnitQty = convertUnit(
    baseUnitQty,
    baseUnit,
    config.consumptionUnit,
    config.densityGPerMl
  );

  return {
    purchaseQty: roundPrecision(purchaseQty, 6),
    purchaseUnitName: config.purchaseUnitName.trim(),
    conversionUnitQty,
    conversionUnit: getUnitMeta(config.conversionUnit).code,
    baseUnitQty,
    baseUnit,
    consumptionUnitQty,
    consumptionUnit: config.consumptionUnit,
  };
}

/**
 * Calculates the unit cost per consumption unit given average price per Purchase Unit.
 * Example: 1 Goon = 50 KG, avgPurchasePrice = 2500 per Goon -> 50 per KG -> 0.05 per G.
 */
export function getCostPerConsumptionUnit(
  avgPurchasePricePerPurchaseUnit: number,
  config: MaterialUnitConfig
): number {
  if (!Number.isFinite(avgPurchasePricePerPurchaseUnit) || avgPurchasePricePerPurchaseUnit <= 0) {
    return 0;
  }
  const onePack = calculatePurchaseEquivalent(1, config);
  if (onePack.consumptionUnitQty <= 0) return 0;
  return roundPrecision(avgPurchasePricePerPurchaseUnit / onePack.consumptionUnitQty, 6);
}

/**
 * Formats a base-unit stock quantity according to the material's Display Unit configuration.
 */
export function formatStockDisplay(
  baseQty: number,
  config: MaterialUnitConfig
): {
  primaryText: string;
  secondaryText: string;
  packagesCount: number;
  wholePackages: number;
  remainderInConversionUnit: number;
} {
  const baseUnit = getMaterialBaseUnit(config.conversionUnit);
  let targetDisplayUnit: StandardUnit = getUnitMeta(config.conversionUnit).code;
  let customDisplayUnitLabel = '';
  if (config.displayUnit) {
    try {
      targetDisplayUnit = getUnitMeta(config.displayUnit).code;
    } catch {
      customDisplayUnitLabel = String(config.displayUnit).trim();
    }
  }
  const qtyInConvUnit = convertUnit(baseQty, baseUnit, config.conversionUnit, config.densityGPerMl);
  const qtyInDisplayUnit = customDisplayUnitLabel
    ? qtyInConvUnit
    : convertUnit(baseQty, baseUnit, targetDisplayUnit, config.densityGPerMl);
  const qtyInConsUnit = convertUnit(baseQty, baseUnit, config.consumptionUnit, config.densityGPerMl);

  const packSize =
    config.displayPackQty && config.displayPackQty > 0
      ? config.displayPackQty
      : config.conversionQty > 0
      ? config.conversionQty
      : 1;
  const packagesCount = roundPrecision(qtyInDisplayUnit / packSize, 4);
  const wholePackages = Math.floor(qtyInDisplayUnit / packSize + 1e-9);
  const remainderInDisplayUnit = roundPrecision(qtyInDisplayUnit - wholePackages * packSize, 4);

  const packLabel = (config.displayPackName || config.purchaseUnitName).trim() || 'Unit';
  const convUnitCode = customDisplayUnitLabel || targetDisplayUnit;

  let primaryText = '';
  let secondaryText = `${formatNumber(qtyInConsUnit, 2)} ${config.consumptionUnit}`;

  switch (config.displayMode) {
    case 'PACK_ONLY': {
      primaryText = `${formatNumber(packagesCount, 2)} ${packLabel}`;
      break;
    }
    case 'PACK_PLUS_REM': {
      if (Math.abs(remainderInDisplayUnit) < 1e-6) {
        primaryText = `${formatNumber(wholePackages, 0)} ${packLabel} (${formatNumber(qtyInDisplayUnit, 3)} ${convUnitCode})`;
      } else if (wholePackages === 0) {
        primaryText = `${formatNumber(remainderInDisplayUnit, 3)} ${convUnitCode}`;
      } else {
        primaryText = `${formatNumber(wholePackages, 0)} ${packLabel} + ${formatNumber(remainderInDisplayUnit, 3)} ${convUnitCode} equivalent`;
      }
      break;
    }
    case 'PACK_AND_TOTAL': {
      primaryText = `${formatNumber(packagesCount, 2)} ${packLabel} (${formatNumber(qtyInDisplayUnit, 3)} ${convUnitCode})`;
      break;
    }
    case 'QUINTAL': {
      const quintals = convertUnit(baseQty, baseUnit, 'Quintal', config.densityGPerMl);
      primaryText = `${formatNumber(quintals, 3)} Quintal`;
      secondaryText = `${formatNumber(qtyInDisplayUnit, 2)} ${convUnitCode}`;
      break;
    }
    case 'CONSUMPTION_UNIT': {
      primaryText = `${formatNumber(qtyInConsUnit, 2)} ${config.consumptionUnit}`;
      secondaryText = `${formatNumber(packagesCount, 2)} ${packLabel}`;
      break;
    }
    case 'BASE_ONLY':
    default: {
      primaryText = `${formatNumber(qtyInDisplayUnit, 3)} ${convUnitCode}`;
      break;
    }
  }

  return {
    primaryText,
    secondaryText,
    packagesCount,
    wholePackages,
    remainderInConversionUnit: remainderInDisplayUnit,
  };
}
