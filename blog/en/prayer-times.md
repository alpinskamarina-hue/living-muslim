---
title: "Prayer Times: Why Timetables Differ and Which One to Follow"
description: "When each of the five daily prayers begins and ends, why apps and mosques show different times, and how to choose the right calculation method for your city."
date: 2026-12-07
draft: true
tag: Prayer
cover: c1
image: /blog/img/vremya-namaza/cover.webp
image_alt: "A mosque courtyard at dawn with the sky brightening above a minaret"
image_caption: "Fajr begins at true dawn, long before sunrise"
author: ilgiz-yusupov
answer: "Each prayer time is set by the sun: Fajr from dawn to sunrise, Dhuhr after midday, Asr when an object's shadow grows long, Maghrib at sunset, Isha when the evening twilight disappears (Sahih Muslim 612). Timetables can differ by up to 45 minutes because dawn and dusk are measured with different sun angles and Asr with different shadow lengths. The safest choice is the method your local mosque uses."
try: prayer
try_url: /prayer
keywords: [prayer times, salah times, namaz time, prayer time calculation method, fajr time]
related: [ramadan-timetable-2027, ramadan-2027]
sources:
  - "Quran, Surah an-Nisa, 4:103."
  - { title: "Sahih Muslim 612", url: "https://sunnah.com/muslim:612", note: "the times of the five prayers" }
  - { title: "Sunan Abi Dawud 393", url: "https://sunnah.com/abudawud:393", note: "Jibril showed the Prophet ﷺ the prayer times on two days" }
  - { title: "Jami at-Tirmidhi 149", url: "https://sunnah.com/tirmidhi:149" }
  - { title: "adhan library: calculation methods", url: "https://github.com/batoulapps/adhan-js/blob/master/METHODS.md", note: "the angles the app uses" }
faq:
  - q: Why do two prayer apps show different Fajr times?
    a: "They measure dawn with a different sun angle below the horizon, from 15° to 19.5°. A larger angle gives an earlier Fajr. In London in January the methods differ by about 30 minutes."
  - q: Until when can Isha be prayed?
    a: "In Sahih Muslim 612 the time of Isha is given as until the middle of the night. Scholars differ on praying it later without a reason, so ask the imam of your community."
  - q: Which method should I use in the UK, US or Canada?
    a: "The one your mosque follows. Many UK mosques use Moonsighting Committee or their own timetable, and many in North America use ISNA. Compare your mosque's timetable with the methods in the app and pick the closest."
  - q: Why are Fajr and Isha so late at night in a British summer?
    a: "Above about 48° latitude the twilight never fully disappears in June, so the sun never reaches the angle. The time is then set by a rule, for example the app uses one seventh of the night."
---

Five times a day a Muslim stands for prayer, and each prayer has its own time. Below we cover when each prayer starts and ends, why two apps can show different minutes, and how to set the right timetable for your city.

## When does each prayer start and end?

Allah says: "Indeed, prayer has been decreed upon the believers at specified times" (Quran 4:103). The Prophet ﷺ explained these limits. Abdullah ibn Amr narrated his words, recorded in Sahih Muslim 612.

| Prayer | Begins | Ends |
|---|---|---|
| Fajr | true dawn, when light spreads across the eastern horizon | sunrise |
| Dhuhr | the sun passes its highest point and starts to decline | the start of Asr |
| Asr | an object's shadow becomes longer than the object | before the sun turns yellow (if necessary, until sunset) |
| Maghrib | sunset | the evening twilight disappears |
| Isha | the twilight has gone | the middle of the night |

Scholars discuss the latest limits of Asr and Isha in more detail. If you have prayed late, ask the imam of your community what to do.

<figure class="scheme">
<svg viewBox="0 0 680 210" role="img" aria-label="The sun's path through the day and the five prayers: Fajr at dawn, Dhuhr after midday, Asr when shadows grow long, Maghrib at sunset, Isha after twilight">
<line x1="30" y1="150" x2="650" y2="150" stroke="currentColor" stroke-opacity=".35" stroke-width="2"/>
<path d="M70 150 Q340 -60 610 150" fill="none" stroke="#d9ad55" stroke-width="3" stroke-dasharray="6 6"/>
<g font-family="Manrope,sans-serif" text-anchor="middle">
<circle cx="70" cy="150" r="9" fill="#0f5132"/><text x="70" y="178" fill="currentColor" font-size="14" font-weight="700">Fajr</text><text x="70" y="196" fill="currentColor" fill-opacity=".65" font-size="12">dawn</text>
<circle cx="340" cy="45" r="14" fill="#d9ad55"/><text x="340" y="20" fill="currentColor" font-size="12" fill-opacity=".65">zenith</text>
<circle cx="372" cy="47" r="9" fill="#0f5132"/><text x="400" y="80" fill="currentColor" font-size="14" font-weight="700">Dhuhr</text>
<circle cx="500" cy="80" r="9" fill="#0f5132"/><text x="530" y="112" fill="currentColor" font-size="14" font-weight="700">Asr</text><text x="530" y="128" fill="currentColor" fill-opacity=".65" font-size="12">long shadow</text>
<circle cx="610" cy="150" r="9" fill="#0f5132"/><text x="610" y="178" fill="currentColor" font-size="14" font-weight="700">Maghrib</text><text x="610" y="196" fill="currentColor" fill-opacity=".65" font-size="12">sunset</text>
<circle cx="655" cy="150" r="6" fill="#16324f"/><text x="640" y="135" fill="currentColor" font-size="14" font-weight="700" text-anchor="end">Isha</text>
<text x="200" y="196" fill="currentColor" fill-opacity=".65" font-size="12">sunrise: end of Fajr</text>
</g></svg>
<figcaption>Prayer times follow the sun: Sahih Muslim 612</figcaption>
</figure>

## Why do apps and mosques show different times?

Dhuhr and Maghrib match almost everywhere, because midday and sunset are easy to calculate. Three prayers differ.

- **Fajr and Isha.** Dawn and the end of twilight are measured by how far the sun is below the horizon. Organisations use different angles, from 15° to 19.5°.
- **Asr.** Most scholars (Shafi'i, Maliki, Hanbali) start it when a shadow equals the object's length. The Hanafi school waits until the shadow is twice as long. Both views rely on the hadith of Jibril (Abu Dawud 393; at-Tirmidhi 149). Follow your madhab.
- **Northern cities in summer.** Above about 48° latitude (London, Manchester, Berlin, Moscow) the twilight does not fully fade in June. The angle is never reached, so Fajr and Isha are set by a special rule.

Here is what that looks like in numbers. London, 15 January 2027, calculated in Living Muslim:

| Method | Fajr / Isha angle | Fajr | Isha |
|---|---|---|---|
| Egyptian General Authority | 19.5° / 17.5° | 05:49 | 18:18 |
| Umm al-Qura (Makkah) | 18.5° / 90 min after Maghrib | 05:56 | 17:50 |
| Muslim World League | 18° / 17° | 05:59 | 18:14 |
| University of Karachi | 18° / 18° | 05:59 | 18:21 |
| ISNA (North America) | 15° / 15° | 06:19 | 18:01 |
| Moonsighting Committee | 18° with seasonal adjustment | 06:20 | 17:53 |

Asr that day begins at 14:02, or at 14:34 by the Hanafi calculation. That is a 32-minute gap, so your Asr setting matters more than the method.

![A phone with a prayer timetable on a table next to a prayer mat](/blog/img/vremya-namaza/phone.webp "The timetable on your phone should match your mosque")

## How to choose the method for your city

1. **Find out which timetable your mosque follows.** Many UK mosques use Moonsighting Committee or their own printed timetable. Many in North America use ISNA.
2. **Compare it with the methods in the app.** Open today's mosque timetable and switch methods until Fajr and Isha match within a few minutes.
3. **Choose your Asr setting.** Hanafis pick "Hanafi", everyone else the standard one.
4. **Fine-tune the minutes if needed.** If your mosque puts Fajr 3 minutes later, shift it by hand instead of changing the whole method.

In the app this is in Profile → Prayers: city, calculation method, Asr madhab and an adjustment for each prayer. Times are calculated for any city in the world, offline.

## What happens in a northern summer?

In London on 21 June 2027 the sun does not sink 18° below the horizon, so true night never arrives. Above 48° latitude the app divides the night from sunset to sunrise into seven parts. Fajr begins one seventh of the night before sunrise (about 03:40 in London) and Isha one seventh after sunset (about 22:25).

This is one of several accepted approaches. Some mosques use their own tables, so in summer it is especially worth checking against your local mosque.

## How to keep up with prayers when the times change every day

Prayer times move by 1 to 3 minutes a day, and by a whole hour when the clocks change in spring and autumn. Keeping the timetable in your head is hard. Three things help:

- **an adhan or a gentle reminder** when each prayer time begins;
- **one small habit after a prayer**, such as a few verses or some dhikr, so the prayer anchors your day;
- **a streak without guilt**: a missed day does not erase your effort, just come back for the next prayer.
