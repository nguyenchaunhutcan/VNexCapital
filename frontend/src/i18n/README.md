# Interface languages

The React application and research page support Vietnamese (`vi`, default) and English (`en`). The Header selector updates the interface immediately and stores the choice under `vnxcapital_language`; storage failures do not prevent switching. Each translated component calls `useI18n()` to subscribe without remounting, preserving local form state. The document's `lang` attribute follows the selection.

## Adding copy

Add the same key to `locales/vi.json` and `locales/en.json`. Existing Vietnamese copy is used as the key so a missing translation remains readable. Keys are flat: periods and colons are literal characters, not namespace separators. Whitespace inside keys is normalized; leading/trailing spaces in display copy are preserved.

```tsx
const { t, locale } = useI18n();
return <button>{t('Lưu')}</button>;
```

Use interpolation for dynamic sentences, for example `t('Tài khoản {{value0}}', { value0: username })`. Pass original user content as interpolation values. Use i18next's `count` option and `_one`/`_other` entries when English pluralization matters. React escapes rendered text; translations do not contain executable HTML.

Translate presentation labels at render time, including labels held in static arrays. Keep API enums, tickers, routes, input names, stored values, user documents, titles and conversation content in their original form. Unknown dynamic text passes through unchanged. News and source excerpts are not machine-translated.

## Numbers and dates

`getLocale()` returns `vi-VN` or `en-US`. Monetary values retain VND; choosing English never converts the currency. `NumberInput` formats grouping and decimal markers by locale while parents and `FormData` retain canonical numeric strings. Date helpers accept an optional locale; freshness calculations keep their original timezone and calendar rules.

## Advisor

`POST /api/v1/copilot/chat` accepts an optional `language: "vi" | "en"`, defaulting to Vietnamese. The frontend sends the current selection with each new request. The backend sets the answer language in its trusted prompt while keeping questions, history, evidence and citation rules intact. Existing messages remain in their original language. When AI is unavailable, the fallback headings follow the selection and source excerpts remain in their original language.

## Validation

- `npm run build`
- `npm run test:i18n`
- `npm run test:ui`
- `npm run test:security`
- Backend: `mvn -Dtest=CopilotLanguageTest,AdvisorEvidenceTest,CopilotForecastConsistencyTest,CopilotServiceTest,SecurityRoutesTest test`

The catalog test checks matching keys and interpolation tokens, persistence, safe storage fallback, locale formatting, and preservation of unknown content. Browser checks additionally cover all nine tabs, guest access, mobile layout, keeping chat drafts during a switch, and the language sent to the advisor.

References: [react-i18next hook](https://react.i18next.com/latest/usetranslation-hook), [i18next configuration](https://www.i18next.com/overview/configuration-options).
