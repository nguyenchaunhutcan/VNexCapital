import { getLocale } from '../i18n';
// Formatting Utilities for Vietnam Financial & Currency Display

export const formatVND = (amount: number): string => {
  return new Intl.NumberFormat(getLocale(), { style: 'currency', currency: 'VND' }).format(amount);
};

export const formatNumber = (val: number): string => {
  return new Intl.NumberFormat(getLocale()).format(val);
};

export const formatPercent = (val: number, decimals: number = 1): string => {
  return new Intl.NumberFormat(getLocale(), { style: 'percent', minimumFractionDigits: decimals, maximumFractionDigits: decimals }).format(val);
};
