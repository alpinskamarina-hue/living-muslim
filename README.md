
## Languages (RU / EN)

The whole app speaks Russian and English. Every Russian UI string goes through `_t('Текст')` (or `_tj(...)` for JSX text with values inside) from `src/i18n.ts`; the English is in `src/en.ts`, keyed by the Russian text, with `{0}`, `{1}` for values. The language is read once at start (Profile → Язык · Language, or the phone's language) and switching reloads the app.

When adding UI text: write it as `_t("Русский текст")` and add the English line to `src/en.ts`. A string missing from `en.ts` simply shows in Russian. `node scripts/i18n-codemod.cjs apply` wraps any new bare Russian strings automatically; `extract` lists all keys in `scripts/i18n-keys.json`.

## Наставник (the personal helper for all services)

Сервисы → «Наставник», page `/mentor`, an agent of the team (Штаб → Наставник). The services and places of its tasks: `src/mentorDirs.js`; what it sees and how a task gets its tick: `src/mentorSvc.ts`; what it knows, one folder per service with sources: `src/mentorKnow.js`; the model: `api/_mentor.js`. Хадиджа checks its answers and Хаким its health three times a day: `api/_mentor_check.js`, `supabase/mentor.sql` (without it only the counting is off). **A new service** it may lead goes into the first three files in the same change. Tests: `unit-mentor.mjs`, `mentor.sql.cjs`, `e2e-mentor.cjs`.

## «Работа»: the helper that looks for work (Юсуф / Марьям)

Up to five vacancies a day in the chat «Работа» (Круг → Личные), a letter in the employer's language with a translation, the answer retold, preparation for the talk, «Мои отклики». Server: `api/_jobsAgent.js` (`ja_*` kinds of op `jobs` in `api/ask.js`, `jaTick` and the webhook in `api/push-tick.js`), `supabase/jobs-agent.sql` (without it the app shows nothing of the helper). App: `src/jobAgent.ts`, `src/components/JobAgent.tsx`, `src/components/JobChat.tsx`.

- **The first letter always leaves from the person's own mail** (their Gmail opens with it ready). Resend and the like forbid letters to people who did not ask, so never send one through them. Resend only receives at `name@jobs.living-muslim.app` and answers those who wrote first.
- `RESEND_API_KEY` in Vercel (a key with full access) is the switch of receiving. The domain and its DNS records are set; the webhook `email.received` the server makes and mends itself every 10 minutes (`jaWire`). Until the key is there and the domain is verified, letters do not name that address and the person pastes the answer into the chat.
- «Поиск каждый день»: at night the server looks for companies near the person (`api/_jobsRound.js`, job `jobround` of `api/push-tick.js`), reads their own sites (`api/_jobsSite.js`) and at 8:30 the chat names who looks for people. `supabase/jobs-round.sql` (without it the app shows nothing of this). Google allows to keep only place ids: names, mails and phones come from the company's own site. At most 32 map searches a day for everybody. App: `src/jobsRound.ts`, `src/components/JobRound.tsx`. Tests: `unit-jobs-round.mjs`, `jobs-round.sql.cjs`.
- At most 10 applications a day; letters are deleted after 180 days. Tests: `unit-jobs-agent.mjs`, `jobs-agent.sql.cjs`, `LM_AGENT=1 e2e-jobs.cjs`.

### The circle «Работа по миру»

Two digests a day from the same lists (Круг → Лента → «Работа»), approved by the owner in Штаб → Катиба → «Работа по миру». No model and no paid service.

- `api/_jobsCircle.js` chooses (the rules are at its top), `api/push-tick.js` runs it: made from 07:30, out at 09:00 and 18:30 when «Выходить без меня» is on, closed vacancies marked seven times a day. Base: `supabase/jobs-circle.sql`; a digest is an ordinary post with `by_k = 'jobs'`.
- An open group (`supabase/jobs-group.sql`): `jobs_members` (only the number is shown), «Общение» = `soc_comments` of kind `j`, so Мухтасиб, complaints and «Решить» are those of the comments; links and phones are refused in `lm_jobs_say`. Without that SQL there is no number and no chat, and joining is only a mark on the phone. Test: `jobs-group.sql.cjs`.
- «Присылать в Личные» is the same chat «Работа» (`api/_jobsPush.js`, wish `dg`), never a second message.
- The address of an employer is not stored: the digest keeps only the mark `m`, the sealed address is asked for when somebody applies (`set=one`).
- A preview writes to the real base: «Опубликовать» there asks first. Tests: `unit-jobs-circle.mjs`, `jobs-circle.sql.cjs`, `e2e-jobs-circle.cjs`.

## Хаким (the owner's technical director)

«Для владельца» → Хаким checks every service each 15 minutes, writes a morning summary at 07:00 Amsterdam and answers the owner's questions (`api/_hakim.js`, `supabase/hakim.sql`, `src/components/AdminHakim.tsx`, browser errors from `src/errlog.ts`). He also reads every tab of «Для владельца» with the owner's sign-in (`OWNER_TABS` in `api/_hakim.js`: add a new owner tab's RPC there), and the owner's Марьям/Юсуф can ask him through the `ask_hakim` tool (owner only, run on the server in `api/ask.js`). He only learns a service from his list, so **every new service or SQL file goes into `SERVICES` / `SQL_FNS` in `api/_hakim.js` in the same change**: its page, the SQL files it needs, what it depends on (AI, Google, Brevo…) and a one-line technical note. Anything in `vercel.json` or `supabase/` that is missing there shows in his morning summary as «не знаю этот сервис».

He also watches the circle (`api/_circle_watch.js`, `supabase/circle-watch.sql`, Штаб → Хаким → «Круг»): two test members write, call and open «Лента» through the same database functions as the phones, fully at 06:30 and shortly every hour, and are deleted at the end of each check. Phones add only daily totals (`src/circleHits.ts`). When a function of chats, calls or «Лента» gets another name or arguments, change `probeCircle` in the same pull request, else he raises a false alarm.

And the whole app (`api/_app_watch.js`, `supabase/app-watch.sql`, Штаб → Хаким → «Приложение»): a robot (`scripts/app-watch.mjs`, run by `.github/workflows/app-watch.yml`, its answer is on the branch `app-watch`) opens «Сегодня», «Развитие», «Цели», «Сервисы» and every service as a new person, fully at 06:30 and shortly every hour, and looks for the words of that very screen. **A new service** is checked by itself; add its first words to `WANT` and its address to `ADDR` there. **When you change the first screen of a service on purpose**, check its words in `WANT` in the same pull request (`tests/unit-app-watch.mjs` looks for them in the sources). It sees neither what needs an account, nor the camera, nor what breaks only on an iPhone.
