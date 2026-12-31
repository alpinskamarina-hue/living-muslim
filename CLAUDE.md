# Living Muslim: rules for every change

## Марьям and Юсуф learn with every release

They are the first people ask «где это?», «как изменить?». They know only what is written for them, and it goes out in the same deployment as the feature. So every change that people can see includes, in the same pull request:

1. **`api/_whatsnew.js`**: one line on top of `NEWS`: what it is and the exact taps, with the Russian names of the buttons in «». `who: 'sisters'` for what only sisters see, `who: 'closed'` for what only invited people see.
2. **The place where the screen is described**, corrected so it stays true: `api/_svcguide.js` (a section in depth) and, if the way to it changed, `api/_appguide.js`. Remove what is no longer so.
3. **A new section or tab**: a line in `api/_sections.js` and in `src/voiceSections.ts`, so they can open it (`tests/unit-live.mjs` compares them). Something closed: also in `CLOSED` in `api/_appguide.js`; when it opens to everyone, take it out of there.
4. **A question a person would ask about it** in `tests/unit-assistants-know.mjs`.

Not for them: the rooms of the team (Штаб); never write secrets, keys or anything about the team into these files.

`npm run build` runs `scripts/check-guide.mjs`: it stops when words on the screens changed but their knowledge did not, and when they name a button that is not in the app. If there is truly nothing for them to know (a typo, an error text, a repair), put a line `Guide: nothing new` into the commit message.

The owner's Хаким learns separately: see «Хаким» in `README.md`.

## A finished point of «Стратегия» closes itself

Work on a point of «Штаб → Стратегия» (`src/strategy.ts`) is over only when its task is closed too. Ильгиз does not tick it for us. Put one hidden line into the description of the pull request that finishes the point (it counts when the pull request is on the site); when nothing on the site changes (a form sent, a setting switched on), into a GitHub issue that you then close as completed:

`<!-- lm-strategy {"1.6":"Опубликовано в каталоге Claude","1.7":{"wait":"ждём, когда OpenAI проверит компанию"}} -->`

Words in simple Russian, he reads them on the card. Write a point only when its «Готово, когда» is true; `wait` when it is not finished and we wait for somebody. `api/_task_pr.js` closes the tasks, `stSync` in `src/strategy.ts` ticks the plan.

## A new service goes to Хазин the same day

Ильгиз must never find out about a payment from his bank. Any outside service that costs money or can start to (a key in the code, a subscription bought by card for the project, a free plan with a limit) gets one line in `SERVICES` in `src/kzservices.js` **in the same pull request**: price with tax, next charge, on which mail it is, the limit in `note`. That is all: Хазин takes the line into «Сервисы» within an hour of the release, writes a card and reminds 3 days before each charge.

- `npm run build` runs `scripts/check-services.mjs`: it stops when the code uses a key or an API address no line owns. Free for good (open data, our own secret)? Then `NOT_PAID` there, with the reason.
- Bought without code (a voice, a video, a tool for Claude)? The build cannot see it: make a small pull request with the line, and tell Ильгиз the price before buying.
- The price or the plan changed, or we stopped paying: change the line and raise its `rev`.
- Register it on hello@living-muslim.app: a receipt there from a service that is not in the list becomes a card too (`kzBill` in `api/_khazin.js`).

## Robots of AI go through, and can read the answer

ChatGPT, Claude and Perplexity name us only if their robots can open and read our pages («Стратегия», 4.4 and 4.8).

- Before switching on any protection against robots, read THE RULE at the top of `api/_security.js`: «AI Bots» in Vercel Firewall stays «Allow», no rule of ours names their User-Agent, a human check stands only on forms, never on a page.
- Hakim counts their visits once a day (`aiVisits` in `api/_security.js`) and raises «Роботы ИИ стали заходить реже» when a usual day is half of what it was a week before (4.5).
- Most of these robots do not run JavaScript. A new public page has its answer in the HTML the server sends, not only in the app. Add it to `PAGES` in `scripts/check-nojs.mjs`; `npm run build` stops when a main page loses its text or `robots.txt` closes the site.
