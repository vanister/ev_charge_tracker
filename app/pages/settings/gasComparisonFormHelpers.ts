import {
  DEFAULT_GAS_PRICE_CENTS,
  DEFAULT_COMPARISON_MPG,
  DEFAULT_MI_PER_KWH
} from '../../constants';
import type { SettingsRecord } from '../../data/data-types';

export const DEFAULT_GAS_COMPARISON_FORM_DATA = {
  gasPriceStr: (DEFAULT_GAS_PRICE_CENTS / 100).toFixed(2),
  comparisonMpgStr: `${DEFAULT_COMPARISON_MPG}`,
  defaultMiPerKwhStr: `${DEFAULT_MI_PER_KWH}`
};

export type GasComparisonFormData = typeof DEFAULT_GAS_COMPARISON_FORM_DATA;

export function toGasComparisonForm(settings?: SettingsRecord): GasComparisonFormData {
  const {
    gasPriceCents = DEFAULT_GAS_PRICE_CENTS,
    comparisonMpg = DEFAULT_COMPARISON_MPG,
    defaultMiPerKwh = DEFAULT_MI_PER_KWH
  } = settings ?? {};
  const form = {
    gasPriceStr: (gasPriceCents / 100).toFixed(2),
    comparisonMpgStr: `${comparisonMpg}`,
    defaultMiPerKwhStr: `${defaultMiPerKwh}`
  };

  return form;
}

export function toGasComparisonInput(form: GasComparisonFormData) {
  const input = {
    gasPriceCents: Math.round(+form.gasPriceStr * 100),
    comparisonMpg: +form.comparisonMpgStr,
    defaultMiPerKwh: +form.defaultMiPerKwhStr
  };

  return input;
}
