import { translate as t, useI18n } from '../../i18n';
import { useEffect, useLayoutEffect, useRef, useState, type InputHTMLAttributes } from 'react';
import { formatNumberInput, numberInputError, parseNumberInput } from '../../utils/numberInput';

type Props = Omit<InputHTMLAttributes<HTMLInputElement>, 'type' | 'value' | 'onChange'> & {
  value: string | number;
  onValueChange: (raw: string) => void;
  decimalScale?: number;
};

/** Parents keep plain numeric strings/numbers; only the input display is grouped. */
export function NumberInput({ value, onValueChange, decimalScale = 0, min, max, step, onKeyDown, onPaste, ...props }: Props) {
  const { locale } = useI18n();
  const grouping = locale === 'en-US' ? ',' : '.';
  const decimalMark = locale === 'en-US' ? '.' : ',';
  const [draft, setDraft] = useState(String(value));
  const input = useRef<HTMLInputElement>(null);
  const emitted = useRef(String(value));
  const pendingCaret = useRef<number | null>(null);
  useEffect(() => {
    // Preserve an empty field/trailing decimal while a numeric parent holds 0/1.
    if (String(value) !== emitted.current && !(typeof value === 'number' && Number(emitted.current) === value)) {
      setDraft(String(value));
      emitted.current = String(value);
    }
  }, [value]);
  useEffect(() => {
    input.current?.setCustomValidity(numberInputError(draft, min ?? 0, max, step, locale));
  }, [draft, min, max, step, locale]);
  useLayoutEffect(() => {
    const el = input.current;
    if (!el || pendingCaret.current === null) return;
    let digits = 0, position = 0;
    while (position < el.value.length && digits < pendingCaret.current) {
      if (el.value[position] !== grouping) digits++;
      position++;
    }
    el.setSelectionRange(position, position);
    pendingCaret.current = null;
  }, [draft]);
  const commit = (display: string, caret: number) => {
    const raw = parseNumberInput(display, decimalScale, locale);
    if (raw === null) {
      if (input.current) input.current.value = formatNumberInput(draft, locale);
      return;
    }
    emitted.current = raw;
    pendingCaret.current = display.slice(0, caret).split(grouping).join('').length;
    input.current?.setCustomValidity(numberInputError(raw, min ?? 0, max, step, locale));
    setDraft(raw);
    onValueChange(raw);
  };
  return <input {...props} ref={input} type="text" inputMode={decimalScale > 0 ? 'decimal' : 'numeric'}
    value={formatNumberInput(draft, locale)} min={min} max={max} step={step}
    onChange={event => {
      let display = event.target.value;
      const caret = event.target.selectionStart ?? display.length;
      const inserted = (event.nativeEvent as InputEvent).data;
      // Some mobile numeric keyboards emit a dot despite Vietnamese locale.
      if (decimalScale > 0 && inserted === (locale === 'en-US' ? ',' : '.')) display = display.slice(0, caret - 1) + decimalMark + display.slice(caret);
      commit(display, caret);
    }}
    onPaste={event => {
      onPaste?.(event);
      if (event.defaultPrevented) return;
      let text = event.clipboardData.getData('text').trim().replace(/\s*(?:₫|VND)$/i, '');
      // Reuse the conservative money-paste checks with Vietnamese separators.
      if (locale === 'en-US') text = text.replace(/[.,]/g, character => character === '.' ? ',' : '.');
      if (decimalScale === 0) {
        if (/^-?\d{1,3}(,\d{3})+$/.test(text)) {
          event.preventDefault();
          const el = event.currentTarget, start = el.selectionStart ?? 0, end = el.selectionEnd ?? start;
          const pasted = text.replace(/,/g, '.');
          const localized = locale === 'en-US' ? pasted.replace(/\./g, ',') : pasted;
          commit(el.value.slice(0, start) + localized + el.value.slice(end), start + text.length);
        } else if (text.includes('.') && !/^-?\d{1,3}(\.\d{3})+$/.test(text)) {
          // Do not silently turn an API decimal such as 5000000.00 into 500000000 VND.
          event.preventDefault();
          event.currentTarget.setCustomValidity(t('Dán số tiền nguyên, ví dụ 5.000.000.'));
          event.currentTarget.reportValidity();
        }
        return;
      }
      // Accept an unambiguous decimal paste such as 1.5, while 1.000 remains grouped.
      if (/^-?\d+\.\d+$/.test(text) && !/^-?\d{1,3}(\.\d{3})+$/.test(text)) {
        event.preventDefault();
        const el = event.currentTarget, start = el.selectionStart ?? 0, end = el.selectionEnd ?? start;
        const pasted = text.replace('.', ',');
        const localized = locale === 'en-US' ? pasted.replace(/[.,]/g, character => character === '.' ? ',' : '.') : pasted;
        commit(el.value.slice(0, start) + localized + el.value.slice(end), start + text.length);
      }
    }}
    onKeyDown={event => {
      onKeyDown?.(event);
      if (event.defaultPrevented) return;
      const el = event.currentTarget, start = el.selectionStart ?? 0;
      if (start !== el.selectionEnd) return;
      if (event.key === 'Backspace' && el.value[start - 1] === grouping) {
        event.preventDefault();
        commit(el.value.slice(0, start - 2) + el.value.slice(start), Math.max(0, start - 2));
      } else if (event.key === 'Delete' && el.value[start] === grouping) {
        event.preventDefault();
        commit(el.value.slice(0, start) + el.value.slice(start + 2), start);
      }
    }} />;
}

/** Forms using FormData submit the canonical value, never the displayed separators. */
export function FormNumberInput({ name, defaultValue = '', ...props }: Omit<Props, 'value' | 'onValueChange' | 'defaultValue'> & {
  name: string;
  defaultValue?: string | number;
}) {
  useI18n();
  const [value, setValue] = useState(String(defaultValue));
  return <>
    <NumberInput {...props} value={value} onValueChange={setValue} />
    <input type="hidden" name={name} value={value} disabled={props.disabled} />
  </>;
}
