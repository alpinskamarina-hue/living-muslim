
## Languages (RU / EN)

The whole app speaks Russian and English. Every Russian UI string goes through `_t('Текст')` (or `_tj(...)` for JSX text with values inside) from `src/i18n.ts`; the English is in `src/en.ts`, keyed by the Russian text, with `{0}`, `{1}` for values. The language is read once at start (Profile → Язык · Language, or the phone's language) and switching reloads the app.

When adding UI text: write it as `_t("Русский текст")` and add the English line to `src/en.ts`. A string missing from `en.ts` simply shows in Russian. `node scripts/i18n-codemod.cjs apply` wraps any new bare Russian strings automatically; `extract` lists all keys in `scripts/i18n-keys.json`.

## Хаким (the owner's technical director)

«Для владельца» → Хаким checks every service each 15 minutes, writes a morning summary at 07:00 Amsterdam and answers the owner's questions (`api/_hakim.js`, `supabase/hakim.sql`, `src/components/AdminHakim.tsx`, browser errors from `src/errlog.ts`). He also reads every tab of «Для владельца» with the owner's sign-in (`OWNER_TABS` in `api/_hakim.js`: add a new owner tab's RPC there), and the owner's Марьям/Юсуф can ask him through the `ask_hakim` tool (owner only, run on the server in `api/ask.js`). He only learns a service from his list, so **every new service or SQL file goes into `SERVICES` / `SQL_FNS` in `api/_hakim.js` in the same change**: its page, the SQL files it needs, what it depends on (AI, Google, Brevo…) and a one-line technical note. Anything in `vercel.json` or `supabase/` that is missing there shows in his morning summary as «не знаю этот сервис».

He also watches the circle (`api/_circle_watch.js`, `supabase/circle-watch.sql`, Штаб → Хаким → «Круг»): two test members write, call and open «Лента» through the same database functions as the phones, fully at 06:30 and shortly every hour, and are deleted at the end of each check. Phones add only daily totals (`src/circleHits.ts`). When a function of chats, calls or «Лента» gets another name or arguments, change `probeCircle` in the same pull request, else he raises a false alarm.
