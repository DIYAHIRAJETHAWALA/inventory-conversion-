import { ConsumptionUnit, DisplayFormatMode, StandardUnit } from '../types';

const UNIT_FAMILY: Record<StandardUnit, 'weight' | 'volume' | 'count'> = {
  KG: 'weight',
  G: 'weight',
  Quintal: 'weight',
  L: 'volume',
  ML: 'volume',
  Piece: 'count',
  Unit: 'count',
};

const TO_BASE: Record<StandardUnit, number> = {
  KG: 1,
  G: 0.001,
  Quintal: 100,
  L: 1,
  ML: 0.001,
  Piece: 1,
  Unit: 1,
};

export function roundDec(val: number, decimals = 4): number {
  if (!Number.isFinite(val)) return 0;
  const f = Math.pow(10, decimals);
  return Math.round((val + Number.EPSILON) * f) / f;
}

export function getUnitFamily(unit: StandardUnit): 'weight' | 'volume' | 'count' {
  return UNIT_FAMILY[unit];
}

export function getCompatibleConsumptionUnits(conversionUnit: StandardUnit, hasDensity = false): ConsumptionUnit[] {
  const family = UNIT_FAMILY[conversionUnit];
  if (hasDensity && (family === 'weight' || family === 'volume')) {
    return ['KG', 'G', 'L', 'ML'];
  }
  if (family === 'weight') return ['KG', 'G'];
  if (family === 'volume') return ['L', 'ML'];
  return ['Piece', 'Unit'];
}

export function getCompatibleDisplayUnits(conversionUnit: StandardUnit): StandardUnit[] {
  const family = UNIT_FAMILY[conversionUnit];
  if (family === 'weight') return ['KG', 'G', 'Quintal'];
  if (family === 'volume') return ['L', 'ML'];
  return ['Piece', 'Unit'];
}

export function computeLivePreview(params: {
  purchaseUnitName: string;
  purchaseQuantity: number;
  conversionQty: number;
  conversionUnit: StandardUnit;
  consumptionUnit: ConsumptionUnit;
  displayMode: DisplayFormatMode;
  displayUnit?: StandardUnit;
  displayPackName?: string;
  displayPackQty?: number;
  purchasePrice: number;
}) {
  const {
    purchaseUnitName,
    purchaseQuantity,
    conversionQty,
    conversionUnit,
    consumptionUnit,
    displayMode,
    displayUnit,
    displayPackName,
    displayPackQty,
    purchasePrice,
  } = params;

  const packName = (displayPackName || purchaseUnitName).trim() || 'Pack';
  const qty = Number.isFinite(purchaseQuantity) ? purchaseQuantity : 0;
  const conv = Number.isFinite(conversionQty) && conversionQty > 0 ? conversionQty : 0;
  const eqConvQty = roundDec(qty * conv, 4);

  const family = UNIT_FAMILY[conversionUnit];
  const consFamily = UNIT_FAMILY[consumptionUnit];
  const compatible = family === consFamily;

  const targetDisplayUnit = (displayUnit || conversionUnit) as StandardUnit;
  const inBase = eqConvQty * TO_BASE[conversionUnit];
  const isKnownUnit = Boolean(UNIT_FAMILY[targetDisplayUnit]);
  const eqDisplayQty =
    isKnownUnit && UNIT_FAMILY[targetDisplayUnit] === family
      ? roundDec(inBase / TO_BASE[targetDisplayUnit], 4)
      : eqConvQty;
  const eqConsQty = compatible ? roundDec(inBase / TO_BASE[consumptionUnit], 4) : 0;

  let displayExample = '';
  const dispPackSize =
    displayPackQty && displayPackQty > 0
      ? displayPackQty
      : isKnownUnit && UNIT_FAMILY[targetDisplayUnit] === family && conv > 0
      ? roundDec((conv * TO_BASE[conversionUnit]) / TO_BASE[targetDisplayUnit], 6)
      : conv;
  const dispPackCount = dispPackSize > 0 ? roundDec(eqDisplayQty / dispPackSize, 2) : 0;
  const wholePacks = dispPackSize > 0 ? Math.floor(eqDisplayQty / dispPackSize + 1e-9) : 0;
  const remInDisplay = dispPackSize > 0 ? roundDec(eqDisplayQty - wholePacks * dispPackSize, 3) : 0;

  switch (displayMode) {
    case 'PACK_ONLY':
      displayExample = `${dispPackCount} ${packName}`;
      break;
    case 'PACK_PLUS_REM':
      displayExample =
        remInDisplay > 0
          ? `${wholePacks} ${packName} + ${remInDisplay} ${targetDisplayUnit} equivalent`
          : `${wholePacks} ${packName} (${eqDisplayQty} ${targetDisplayUnit})`;
      break;
    case 'PACK_AND_TOTAL':
      displayExample = `${dispPackCount} ${packName} (${eqDisplayQty} ${targetDisplayUnit})`;
      break;
    case 'QUINTAL':
      displayExample =
        family === 'weight' ? `${roundDec(inBase / 100, 3)} Quintal` : `${eqDisplayQty} ${targetDisplayUnit}`;
      break;
    case 'CONSUMPTION_UNIT':
      displayExample = `${eqConsQty.toLocaleString()} ${consumptionUnit}`;
      break;
    default:
      displayExample = `${eqDisplayQty} ${targetDisplayUnit}`;
  }

  const onePackCons =
    compatible && conv > 0 ? roundDec((conv * TO_BASE[conversionUnit]) / TO_BASE[consumptionUnit], 6) : 0;
  const costPerConsumptionUnit =
    onePackCons > 0 && purchasePrice > 0 ? roundDec(purchasePrice / onePackCons, 4) : 0;

  return {
    eqConvQty,
    eqConsQty,
    compatible,
    displayExample,
    costPerConsumptionUnit,
    totalCost: roundDec(qty * (purchasePrice || 0), 2),
  };
}

export function formatCurrency(amount: number, currency: 'INR' | 'USD' = 'INR'): string {
  const symbol = currency === 'USD' ? '$' : '₹';
  return `${symbol}${Number(amount || 0).toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}
