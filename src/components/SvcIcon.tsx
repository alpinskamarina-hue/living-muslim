/* Brand service icons (06.12.2026, approved by Ильгиз): a rounded tile in the group colour, a pale mihrab arch,
   the drawing in brass with cream fills, the 8-point star as an accent. Same set by day and by night.
   Generated from /mnt/project-files/services-simplify/icons (the approved mockup). */
const GRP: Record<string, [string, string]> = { pray: ['#1f7a52', '#0f4a32'], study: ['#256a78', '#123f4a'], home: ['#b0643a', '#7a3d1f'], good: ['#8a3b5c', '#561d38'], night: ['#2f4690', '#141f49'], kids: ['#6a4a9c', '#2f1d5c'] };
const I: Record<string, [string, string]> = {
 "prayer": [
  "pray",
  "<path d=\"M18 50V31c0-9 6-15 14-18 8 3 14 9 14 18v19z\" fill=\"none\" stroke=\"#e8c170\" stroke-width=\"2.6\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/><circle cx=\"32\" cy=\"35\" r=\"8.5\" fill=\"none\" stroke=\"#e8c170\" stroke-width=\"2.6\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/><path d=\"M32 30v5.5l3.5 2\" fill=\"none\" stroke=\"#e8c170\" stroke-width=\"2.6\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/><path d=\"M33.6 17.2a2.6 2.6 0 1 0 1.4 4\" fill=\"none\" stroke=\"#e8c170\" stroke-width=\"2.6\" stroke-linecap=\"round\" stroke-linejoin=\"round\" stroke-width=\"2\"/>"
 ],
 "qibla": [
  "pray",
  "<circle cx=\"32\" cy=\"36\" r=\"14\" fill=\"none\" stroke=\"#e8c170\" stroke-width=\"2.6\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/><path d=\"M32 48v2M18 36h2M44 36h2\" fill=\"none\" stroke=\"#e8c170\" stroke-width=\"2.6\" stroke-linecap=\"round\" stroke-linejoin=\"round\" stroke-width=\"2\"/><path d=\"M27.5 41l4.5-13 4.5 13-4.5-3z\" fill=\"#e8c170\"/><path d=\"M28 9.5l4-1.6 4 1.6v5.2l-4 1.6-4-1.6z\" fill=\"#f6ecd6\"/><path d=\"M28 11.3l4 1.6 4-1.6\" stroke=\"#e8c170\" stroke-width=\"1.4\" fill=\"none\"/>"
 ],
 "mosques": [
  "pray",
  "<path d=\"M16 49h32\" fill=\"none\" stroke=\"#e8c170\" stroke-width=\"2.6\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/><path d=\"M22 49v-9a10 10 0 0 1 20 0v9\" fill=\"none\" stroke=\"#e8c170\" stroke-width=\"2.6\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/><path d=\"M32 30v-4\" fill=\"none\" stroke=\"#e8c170\" stroke-width=\"2.6\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/><path d=\"M33.2 21.6a2.2 2.2 0 1 0 1.1 3.3\" fill=\"none\" stroke=\"#e8c170\" stroke-width=\"2.6\" stroke-linecap=\"round\" stroke-linejoin=\"round\" stroke-width=\"2\"/><path d=\"M28.5 49v-4a3.5 3.5 0 0 1 7 0v4\" fill=\"none\" stroke=\"#e8c170\" stroke-width=\"2.6\" stroke-linecap=\"round\" stroke-linejoin=\"round\" stroke-width=\"2\"/><path d=\"M45 14a5 5 0 0 1 5 5c0 4-5 9-5 9s-5-5-5-9a5 5 0 0 1 5-5z\" fill=\"#f6ecd6\"/><circle cx=\"45\" cy=\"19\" r=\"1.8\" fill=\"#1f7a52\"/>"
 ],
 "umrah": [
  "pray",
  "<path d=\"M17 24l15-6 15 6v19l-15 6-15-6z\" fill=\"#f6ecd6\" stroke=\"#f6ecd6\" stroke-width=\"1.5\" stroke-linejoin=\"round\"/><path d=\"M17 24l15 6 15-6M32 30v19\" stroke=\"#c9b48c\" stroke-width=\"1.6\" fill=\"none\"/><path d=\"M17 28.5l15 6 15-6\" stroke=\"#e8c170\" stroke-width=\"3.2\" fill=\"none\"/><path d=\"M17 24l15-6 15 6\" fill=\"#2c2418\"/><polygon points=\"32.00,8.80 32.76,10.17 34.26,9.74 33.83,11.24 35.20,12.00 33.83,12.76 34.26,14.26 32.76,13.83 32.00,15.20 31.24,13.83 29.74,14.26 30.17,12.76 28.80,12.00 30.17,11.24 29.74,9.74 31.24,10.17\" fill=\"#e8c170\"/>"
 ],
 "safar": [
  "pray",
  "<rect x=\"15\" y=\"25\" width=\"34\" height=\"22\" rx=\"5\" fill=\"none\" stroke=\"#e8c170\" stroke-width=\"2.6\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/><path d=\"M26 25v-4a3 3 0 0 1 3-3h6a3 3 0 0 1 3 3v4\" fill=\"none\" stroke=\"#e8c170\" stroke-width=\"2.6\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/><path d=\"M15 34h34\" fill=\"none\" stroke=\"#e8c170\" stroke-width=\"2.6\" stroke-linecap=\"round\" stroke-linejoin=\"round\" stroke-width=\"2\"/><path d=\"M42 40.5a4 4 0 1 1-2.8-4.8 3.2 3.2 0 1 0 2.8 4.8z\" fill=\"#f6ecd6\"/><path d=\"M22 47v3M42 47v3\" fill=\"none\" stroke=\"#e8c170\" stroke-width=\"2.6\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/>"
 ],
 "arabic": [
  "study",
  "<path d=\"M26.0 43.4Q29.2 44.4 33.4 44.6Q37.6 44.7 43.0 43.8Q44.7 43.5 44.7 43.9Q44.8 44.6 43.7 45.1L38.8 48.0Q38.2 48.4 37.3 48.6Q36.4 48.8 35.2 48.9Q32.7 49.1 30.7 49.0Q28.7 48.9 27.2 48.5Q18.0 46.2 19.5 35.1Q20.3 29.5 23.8 25.0Q19.8 23.2 20.0 21.5Q20.6 16.2 24.7 13.5Q26.2 12.5 28.1 13.6Q29.5 14.4 30.2 15.5Q30.5 15.9 30.4 16.2Q30.3 16.5 29.3 16.3Q25.3 15.5 21.8 19.4Q24.6 21.6 27.9 21.4Q28.3 21.3 29.4 20.7Q31.0 19.6 32.1 18.9Q33.2 18.2 33.8 17.9Q35.5 16.9 35.2 18.3L34.0 21.1Q33.8 21.7 33.3 21.9Q30.6 23.2 26.8 25.9Q21.5 29.7 20.9 35.6Q20.4 41.4 26.0 43.4Z\" fill=\"#f6ecd6\"/><polygon points=\"46.00,13.00 46.95,14.71 48.83,14.17 48.29,16.05 50.00,17.00 48.29,17.95 48.83,19.83 46.95,19.29 46.00,21.00 45.05,19.29 43.17,19.83 43.71,17.95 42.00,17.00 43.71,16.05 43.17,14.17 45.05,14.71\" fill=\"#e8c170\"/>"
 ],
 "english": [
  "study",
  "<path d=\"M14 18h28a4 4 0 0 1 4 4v14a4 4 0 0 1-4 4H28l-7 6v-6h-7a4 4 0 0 1-4-4V22a4 4 0 0 1 4-4z\" fill=\"none\" stroke=\"#e8c170\" stroke-width=\"2.6\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/><text x=\"28\" y=\"35\" text-anchor=\"middle\" font-family=\"Georgia, serif\" font-size=\"15\" font-weight=\"700\" fill=\"#f6ecd6\">Aa</text><path d=\"M44 44h8M48 40v8\" fill=\"none\" stroke=\"#e8c170\" stroke-width=\"2.6\" stroke-linecap=\"round\" stroke-linejoin=\"round\" stroke-width=\"2\"/>"
 ],
 "mentor": [
  "study",
  "<circle cx=\"32\" cy=\"34\" r=\"15\" fill=\"none\" stroke=\"#e8c170\" stroke-width=\"2.6\"/><path d=\"M32 21v3M32 44v3M19 34h3M42 34h3\" fill=\"none\" stroke=\"#e8c170\" stroke-width=\"2\" stroke-linecap=\"round\"/><path d=\"M38.5 27.5l-4 9-9 4 4-9z\" fill=\"#f6ecd6\"/><circle cx=\"32\" cy=\"34\" r=\"1.8\" fill=\"#256a78\"/><polygon points=\"46.00,9.00 46.95,10.71 48.83,10.17 48.29,12.05 50.00,13.00 48.29,13.95 48.83,15.83 46.95,15.29 46.00,17.00 45.05,15.29 43.17,15.83 43.71,13.95 42.00,13.00 43.71,12.05 43.17,10.17 45.05,10.71\" fill=\"#e8c170\"/>"
 ],
 "khutba": [
  "study",
  "<path d=\"M16 50h22\" fill=\"none\" stroke=\"#e8c170\" stroke-width=\"2.6\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/><path d=\"M20 50V28l10-8v30\" fill=\"none\" stroke=\"#e8c170\" stroke-width=\"2.6\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/><path d=\"M20 34h10M20 41h10\" fill=\"none\" stroke=\"#e8c170\" stroke-width=\"2.6\" stroke-linecap=\"round\" stroke-linejoin=\"round\" stroke-width=\"2\"/><path d=\"M30 20v-4\" fill=\"none\" stroke=\"#e8c170\" stroke-width=\"2.6\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/><path d=\"M38 26c2.5 2 2.5 6 0 8M42.5 22.5c5 4 5 11 0 15M47 19c7.5 6 7.5 15.5 0 21.5\" fill=\"none\" stroke=\"#e8c170\" stroke-width=\"2.6\" stroke-linecap=\"round\" stroke-linejoin=\"round\" stroke-width=\"2.2\"/>"
 ],
 "newpath": [
  "study",
  "<path d=\"M14 42a18 18 0 0 1 36 0\" fill=\"none\" stroke=\"#e8c170\" stroke-width=\"2.6\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/><path d=\"M32 18v-5M18 23l-3-3M46 23l3-3M11 36H7M57 36h-4\" fill=\"none\" stroke=\"#e8c170\" stroke-width=\"2.6\" stroke-linecap=\"round\" stroke-linejoin=\"round\" stroke-width=\"2\"/><path d=\"M27 52l3-10h4l3 10z\" fill=\"#f6ecd6\"/><path d=\"M10 42h44\" fill=\"none\" stroke=\"#e8c170\" stroke-width=\"2.6\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/><polygon points=\"32.00,28.00 32.95,29.71 34.83,29.17 34.29,31.05 36.00,32.00 34.29,32.95 34.83,34.83 32.95,34.29 32.00,36.00 31.05,34.29 29.17,34.83 29.71,32.95 28.00,32.00 29.71,31.05 29.17,29.17 31.05,29.71\" fill=\"#e8c170\"/>"
 ],
 "halal": [
  "home",
  "<path d=\"M16 22v-4a3 3 0 0 1 3-3h4M41 15h4a3 3 0 0 1 3 3v4M48 42v4a3 3 0 0 1-3 3h-4M23 49h-4a3 3 0 0 1-3-3v-4\" fill=\"none\" stroke=\"#e8c170\" stroke-width=\"2.6\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/><path d=\"M23 23v14M27 23v14M31.5 23v14M36 23v14M41 23v14\" stroke=\"#f6ecd6\" stroke-width=\"2.4\"/><circle cx=\"46\" cy=\"46\" r=\"9\" fill=\"#7a3d1f\" stroke=\"#e8c170\" stroke-width=\"2\"/><path d=\"M48.5 49.2a4.6 4.6 0 1 1-1-7.6 3.6 3.6 0 1 0 1 7.6z\" fill=\"#e8c170\"/>"
 ],
 "basket": [
  "home",
  "<path d=\"M13 27h38l-4 20a4 4 0 0 1-4 3H21a4 4 0 0 1-4-3z\" fill=\"none\" stroke=\"#e8c170\" stroke-width=\"2.6\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/><path d=\"M22 27l6-11M42 27l-6-11\" fill=\"none\" stroke=\"#e8c170\" stroke-width=\"2.6\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/><path d=\"M25 34v9M32 34v9M39 34v9\" fill=\"none\" stroke=\"#e8c170\" stroke-width=\"2.6\" stroke-linecap=\"round\" stroke-linejoin=\"round\" stroke-width=\"2\"/><path d=\"M47 13c-4 0-6 3-6 6 3 0 6-2 6-6z\" fill=\"#f6ecd6\"/>"
 ],
 "food": [
  "home",
  "<path d=\"M32 22c-9 0-15 6-15 14s6.5 14 15 14 15-6 15-14-6-14-15-14z\" fill=\"none\" stroke=\"#e8c170\" stroke-width=\"2.6\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/><path d=\"M28 22l-2-5 4 2 2-4 2 4 4-2-2 5\" fill=\"none\" stroke=\"#e8c170\" stroke-width=\"2.6\" stroke-linecap=\"round\" stroke-linejoin=\"round\" stroke-width=\"2\"/><circle cx=\"27\" cy=\"36\" r=\"2\" fill=\"#f6ecd6\"/><circle cx=\"34\" cy=\"33\" r=\"2\" fill=\"#f6ecd6\"/><circle cx=\"36\" cy=\"41\" r=\"2\" fill=\"#f6ecd6\"/><circle cx=\"29\" cy=\"43\" r=\"2\" fill=\"#f6ecd6\"/>"
 ],
 "health": [
  "home",
  "<path d=\"M32 49S14 38 14 26a9 9 0 0 1 18-3 9 9 0 0 1 18 3c0 12-18 23-18 23z\" fill=\"none\" stroke=\"#e8c170\" stroke-width=\"2.6\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/><path d=\"M17 34h8l3-6 4 11 3-8 2 3h10\" stroke=\"#f6ecd6\" stroke-width=\"2.4\" fill=\"none\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/>"
 ],
 "sadaqa": [
  "good",
  "<path d=\"M12 44h8l9 4h12l10-7a3 3 0 0 0-3.5-4.5L40 40h-9\" fill=\"none\" stroke=\"#e8c170\" stroke-width=\"2.6\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/><path d=\"M20 40l6-4h8a3 3 0 0 1 0 6h-5\" fill=\"none\" stroke=\"#e8c170\" stroke-width=\"2.6\" stroke-linecap=\"round\" stroke-linejoin=\"round\" stroke-width=\"2.2\"/><path d=\"M38 28s-8-4.5-8-10a4.2 4.2 0 0 1 8-1.8A4.2 4.2 0 0 1 46 18c0 5.5-8 10-8 10z\" fill=\"#f6ecd6\"/>"
 ],
 "zakat": [
  "good",
  "<path d=\"M32 15v33M24 50h16M17 21h30\" fill=\"none\" stroke=\"#e8c170\" stroke-width=\"2.6\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/><path d=\"M17 21l-5 12a5.5 5.5 0 0 0 10 0zM47 21l-5 12a5.5 5.5 0 0 0 10 0z\" fill=\"none\" stroke=\"#e8c170\" stroke-width=\"2.6\" stroke-linecap=\"round\" stroke-linejoin=\"round\" stroke-width=\"2.2\"/><circle cx=\"32\" cy=\"15\" r=\"2.5\" fill=\"#e8c170\"/><ellipse cx=\"47\" cy=\"29\" rx=\"4\" ry=\"1.6\" fill=\"#f6ecd6\"/><ellipse cx=\"47\" cy=\"26.5\" rx=\"4\" ry=\"1.6\" fill=\"#f6ecd6\"/>"
 ],
 "ramadan": [
  "good",
  "<path d=\"M27 12a15 15 0 1 0 17 22 12 12 0 0 1-17-22z\" fill=\"#f6ecd6\"/><path d=\"M44 18v4\" fill=\"none\" stroke=\"#e8c170\" stroke-width=\"2.6\" stroke-linecap=\"round\" stroke-linejoin=\"round\" stroke-width=\"2\"/><path d=\"M40 22h8l1.5 3-1.5 9h-8l-1.5-9z\" fill=\"none\" stroke=\"#e8c170\" stroke-width=\"2.6\" stroke-linecap=\"round\" stroke-linejoin=\"round\" stroke-width=\"2.2\"/><path d=\"M41 34l3 3 3-3\" fill=\"none\" stroke=\"#e8c170\" stroke-width=\"2.6\" stroke-linecap=\"round\" stroke-linejoin=\"round\" stroke-width=\"2\"/><circle cx=\"44\" cy=\"28\" r=\"1.8\" fill=\"#e8c170\"/>"
 ],
 "nikah": [
  "good",
  "<circle cx=\"26\" cy=\"37\" r=\"10\" fill=\"none\" stroke=\"#e8c170\" stroke-width=\"2.6\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/><circle cx=\"38\" cy=\"37\" r=\"10\" fill=\"none\" stroke=\"#e8c170\" stroke-width=\"2.6\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/><polygon points=\"32.00,12.50 33.30,14.85 35.89,14.11 35.15,16.70 37.50,18.00 35.15,19.30 35.89,21.89 33.30,21.15 32.00,23.50 30.70,21.15 28.11,21.89 28.85,19.30 26.50,18.00 28.85,16.70 28.11,14.11 30.70,14.85\" fill=\"#f6ecd6\"/><polygon points=\"32.00,15.60 32.57,16.63 33.70,16.30 33.37,17.43 34.40,18.00 33.37,18.57 33.70,19.70 32.57,19.37 32.00,20.40 31.43,19.37 30.30,19.70 30.63,18.57 29.60,18.00 30.63,17.43 30.30,16.30 31.43,16.63\" fill=\"#e8c170\"/>"
 ],
 "quran": [
  "pray",
  "<path d=\"M32 22c-5-4-11-5-17-4v27c6-1 12 0 17 4 5-4 11-5 17-4V18c-6-1-12 0-17 4z\" fill=\"none\" stroke=\"#e8c170\" stroke-width=\"2.6\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/><path d=\"M32 22v27\" fill=\"none\" stroke=\"#e8c170\" stroke-width=\"2.6\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/><path d=\"M18 27c3-.4 7 0 10 1.5M18 33c3-.4 7 0 10 1.5M36 28.5c3-1.5 7-1.9 10-1.5M36 34.5c3-1.5 7-1.9 10-1.5\" fill=\"none\" stroke=\"#e8c170\" stroke-width=\"2.6\" stroke-linecap=\"round\" stroke-linejoin=\"round\" stroke-width=\"1.8\"/><polygon points=\"36.00,13.00 34.12,13.88 34.83,15.83 32.88,15.12 32.00,17.00 31.12,15.12 29.17,15.83 29.88,13.88 28.00,13.00 29.88,12.12 29.17,10.17 31.12,10.88 32.00,9.00 32.88,10.88 34.83,10.17 34.12,12.12\" fill=\"#e8c170\"/>"
 ],
 "azkar": [
  "good",
  "<path d=\"M22 20a12 12 0 1 0 20 0\" fill=\"none\" stroke=\"#e8c170\" stroke-width=\"2.6\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/><circle cx=\"20\" cy=\"26\" r=\"3\" fill=\"#f6ecd6\"/><circle cx=\"21\" cy=\"33\" r=\"3\" fill=\"#f6ecd6\"/><circle cx=\"25\" cy=\"39\" r=\"3\" fill=\"#f6ecd6\"/><circle cx=\"32\" cy=\"42\" r=\"3\" fill=\"#f6ecd6\"/><circle cx=\"39\" cy=\"39\" r=\"3\" fill=\"#f6ecd6\"/><circle cx=\"43\" cy=\"33\" r=\"3\" fill=\"#f6ecd6\"/><circle cx=\"44\" cy=\"26\" r=\"3\" fill=\"#f6ecd6\"/><path d=\"M32 42v8\" fill=\"none\" stroke=\"#e8c170\" stroke-width=\"2.6\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/><circle cx=\"32\" cy=\"51\" r=\"2.4\" fill=\"#e8c170\"/><polygon points=\"36.00,15.00 34.12,15.88 34.83,17.83 32.88,17.12 32.00,19.00 31.12,17.12 29.17,17.83 29.88,15.88 28.00,15.00 29.88,14.12 29.17,12.17 31.12,12.88 32.00,11.00 32.88,12.88 34.83,12.17 34.12,14.12\" fill=\"#e8c170\"/>"
 ],
 "jobs": [
  "study",
  "<path d=\"M25 24v-5h14v5\" fill=\"none\" stroke=\"#e8c170\" stroke-width=\"2.8\" stroke-linejoin=\"round\"/><rect x=\"14\" y=\"24\" width=\"36\" height=\"24\" rx=\"4\" fill=\"#f6ecd6\" stroke=\"#e8c170\" stroke-width=\"2\"/><path d=\"M14 34c11 5 25 5 36 0\" fill=\"none\" stroke=\"#b5832a\" stroke-width=\"2.2\"/><rect x=\"29\" y=\"33\" width=\"6\" height=\"7\" rx=\"1.5\" fill=\"#e8c170\" stroke=\"#8a5f1b\"/>"
 ],
 "business": [
  "pray",
  "<path d=\"M9 35h14c0 5-3 7-7 7s-7-2-7-7zM41 35h14c0 5-3 7-7 7s-7-2-7-7z\" fill=\"#f6ecd6\" stroke=\"#e8c170\" stroke-width=\"2\" stroke-linejoin=\"round\"/><path d=\"M32 14v34M23 49h18M16 21h32M16 21l-6 14M16 21l6 14M48 21l-6 14M48 21l6 14\" fill=\"none\" stroke=\"#e8c170\" stroke-width=\"2.6\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/><circle cx=\"32\" cy=\"14\" r=\"2.8\" fill=\"#e8c170\"/>"
 ],
 "tibb": [
  "pray",
  "<path d=\"M17 31h30c0 9-5 15-10 17v3H27v-3c-5-2-10-8-10-17z\" fill=\"#f6ecd6\" stroke=\"#e8c170\" stroke-width=\"2\" stroke-linejoin=\"round\"/><path d=\"M36 30l9-14M28 27c-7-1-9-6-8-12 6 1 9 5 8 12zM28 27v-6\" fill=\"none\" stroke=\"#e8c170\" stroke-width=\"2.6\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/>"
 ],
 "dua": [
  "pray",
  "<path d=\"M30 51V37c0-3-1.5-5-4-7.5l-5.5-6c-1.5-1.7-4-.2-3.2 2l3.2 7.5-4.5-5c-1.6-1.7-4.2 0-3.2 2.2C15 35.5 17 40 20.5 43v8z\" fill=\"none\" stroke=\"#e8c170\" stroke-width=\"2.6\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/><path d=\"M34 51V37c0-3 1.5-5 4-7.5l5.5-6c1.5-1.7 4-.2 3.2 2l-3.2 7.5 4.5-5c1.6-1.7 4.2 0 3.2 2.2C49 35.5 47 40 43.5 43v8z\" fill=\"none\" stroke=\"#e8c170\" stroke-width=\"2.6\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/><path d=\"M32 12l1.8 3.7 3.9-1.3-1.3 3.9 3.7 1.8-3.7 1.8 1.3 3.9-3.9-1.3L32 28l-1.8-3.5-3.9 1.3 1.3-3.9-3.7-1.8 3.7-1.8-1.3-3.9 3.9 1.3z\" fill=\"#f6ecd6\"/>"
 ],
 "tasbih": [
  "pray",
  "<circle cx=\"35.47748477211964\" cy=\"17.473743589576493\" r=\"2.8\" fill=\"#f6ecd6\"/><circle cx=\"41.24187599415961\" cy=\"20.85736755039467\" r=\"2.8\" fill=\"#f6ecd6\"/><circle cx=\"44.56306971574867\" cy=\"26.657952825401985\" r=\"2.8\" fill=\"#f6ecd6\"/><circle cx=\"44.56306971574867\" cy=\"33.342047174598015\" r=\"2.8\" fill=\"#f6ecd6\"/><circle cx=\"41.24187599415961\" cy=\"39.14263244960533\" r=\"2.8\" fill=\"#f6ecd6\"/><circle cx=\"35.47748477211964\" cy=\"42.52625641042351\" r=\"2.8\" fill=\"#f6ecd6\"/><circle cx=\"28.793779970405158\" cy=\"42.598418675445934\" r=\"2.8\" fill=\"#f6ecd6\"/><circle cx=\"22.957676755982273\" cy=\"39.34004230989864\" r=\"2.8\" fill=\"#f6ecd6\"/><circle cx=\"19.51201694958762\" cy=\"33.612517035615625\" r=\"2.8\" fill=\"#f6ecd6\"/><circle cx=\"19.367700830743193\" cy=\"26.929980830940337\" r=\"2.8\" fill=\"#f6ecd6\"/><circle cx=\"22.56288004539818\" cy=\"21.059039930608336\" r=\"2.8\" fill=\"#f6ecd6\"/><circle cx=\"28.25287177421255\" cy=\"17.55174590315947\" r=\"2.8\" fill=\"#f6ecd6\"/><path d=\"M32 43v6\" fill=\"none\" stroke=\"#e8c170\" stroke-width=\"2.6\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/><path d=\"M29 49h6l-3 5z\" fill=\"#e8c170\"/>"
 ],
 "sunnah": [
  "pray",
  "<path d=\"M18 50V30c0-9 6-15 14-19 8 4 14 10 14 19v20\" fill=\"none\" stroke=\"#e8c170\" stroke-width=\"2.6\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/><path d=\"M24 50V33c0-5 3.5-8.5 8-11 4.5 2.5 8 6 8 11v17\" fill=\"none\" stroke=\"#e8c170\" stroke-width=\"2.6\" stroke-linecap=\"round\" stroke-linejoin=\"round\" stroke-width=\"2\"/><path d=\"M14 50h36\" fill=\"none\" stroke=\"#e8c170\" stroke-width=\"2.6\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/><polygon points=\"36.00,36.00 34.12,36.88 34.83,38.83 32.88,38.12 32.00,40.00 31.12,38.12 29.17,38.83 29.88,36.88 28.00,36.00 29.88,35.12 29.17,33.17 31.12,33.88 32.00,32.00 32.88,33.88 34.83,33.17 34.12,35.12\" fill=\"#e8c170\"/>"
 ],
 "tests": [
  "study",
  "<rect x=\"17\" y=\"13\" width=\"30\" height=\"38\" rx=\"5\" fill=\"none\" stroke=\"#e8c170\" stroke-width=\"2.6\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/><path d=\"M23 24l3 3 5-6M23 34l3 3 5-6M23 44l3 3 5-6\" fill=\"none\" stroke=\"#e8c170\" stroke-width=\"2.6\" stroke-linecap=\"round\" stroke-linejoin=\"round\" stroke-width=\"2.2\"/><path d=\"M35 25h7M35 35h7M35 45h7\" stroke=\"#f6ecd6\" stroke-width=\"2.4\" stroke-linecap=\"round\"/>"
 ],
 "books": [
  "study",
  "<rect x=\"15\" y=\"18\" width=\"9\" height=\"32\" rx=\"2\" fill=\"#f6ecd6\"/><rect x=\"26\" y=\"14\" width=\"9\" height=\"36\" rx=\"2\" fill=\"none\" stroke=\"#e8c170\" stroke-width=\"2.6\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/><path d=\"M38.5 19.5l8.5-2.3 8 30.5-8.5 2.3z\" fill=\"none\" stroke=\"#e8c170\" stroke-width=\"2.6\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/><path d=\"M15 50h36\" fill=\"none\" stroke=\"#e8c170\" stroke-width=\"2.6\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/><path d=\"M26 22h9M26 42h9\" stroke=\"#e8c170\" stroke-width=\"1.8\"/>"
 ],
 "courses": [
  "study",
  "<rect x=\"12\" y=\"17\" width=\"40\" height=\"27\" rx=\"5\" fill=\"none\" stroke=\"#e8c170\" stroke-width=\"2.6\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/><path d=\"M28 24.5v12l10-6z\" fill=\"#f6ecd6\"/><path d=\"M22 51h20M32 44v7\" fill=\"none\" stroke=\"#e8c170\" stroke-width=\"2.6\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/>"
 ],
 "games": [
  "kids",
  "<path d=\"M28 17a4 4 0 0 1 8 0M25 22h14l3 6H22zM24 28v18h16V28M21 46h22v5H21z\" fill=\"none\" stroke=\"#e8c170\" stroke-width=\"2.6\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/><path d=\"M32 31c3 3.4 4.2 5.4 4.2 7.4a4.2 4.2 0 0 1-8.4 0c0-2 1.2-4 4.2-7.4z\" fill=\"#f6ecd6\"/><path d=\"M47 15l1.3 3.2 3.2 1.3-3.2 1.3L47 24l-1.3-3.2-3.2-1.3 3.2-1.3z\" fill=\"#f6ecd6\"/>"
 ],
 "sira": [
  "night",
  "<path d=\"M13 49l12-19 7 10 5-7 14 16z\" fill=\"none\" stroke=\"#e8c170\" stroke-width=\"2.6\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/><path d=\"M25.5 24.5c1.5-6 6-9.5 12-9.5\" fill=\"none\" stroke=\"#f6ecd6\" stroke-width=\"2.6\" stroke-linecap=\"round\" stroke-dasharray=\"0.1 4.9\"/><circle cx=\"25\" cy=\"30\" r=\"3\" fill=\"#f6ecd6\"/><polygon points=\"46.00,11.50 47.52,13.34 49.89,13.11 49.66,15.48 51.50,17.00 49.66,18.52 49.89,20.89 47.52,20.66 46.00,22.50 44.48,20.66 42.11,20.89 42.34,18.52 40.50,17.00 42.34,15.48 42.11,13.11 44.48,13.34\" fill=\"#e8c170\"/>"
 ],
 "quit": [
  "good",
  "<path d=\"M32 12l15 6v11c0 10-6 17-15 22-9-5-15-12-15-22V18z\" fill=\"none\" stroke=\"#e8c170\" stroke-width=\"2.6\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/><path d=\"M25 32l5 5 9-10\" stroke=\"#f6ecd6\" stroke-width=\"3\" fill=\"none\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/>"
 ],
 "focus": [
  "home",
  "<circle cx=\"32\" cy=\"35\" r=\"15\" fill=\"none\" stroke=\"#e8c170\" stroke-width=\"2.6\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/><path d=\"M32 35V26M32 35l6 4\" stroke=\"#f6ecd6\" stroke-width=\"2.8\" stroke-linecap=\"round\"/><path d=\"M28 13h8M32 13v7M45 21l3-3\" fill=\"none\" stroke=\"#e8c170\" stroke-width=\"2.6\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/>"
 ]
};
export const SVC_ICON_KEYS = Object.keys(I);
export function SvcIcon({ k, size = 48 }: { k: string; size?: number }) {
  const [g, body] = I[k] ?? I.prayer;
  const [c1, c2] = GRP[g];
  const id = `lmsi-${k}`;
  const html = `<defs><linearGradient id="${id}" x1="0" y1="0" x2="0.4" y2="1"><stop offset="0" stop-color="${c1}"/><stop offset="1" stop-color="${c2}"/></linearGradient></defs><rect width="64" height="64" rx="17" fill="url(#${id})"/><path d="M10 64V34C10 20 21 11 32 6c11 5 22 14 22 28v30z" fill="#fff" opacity=".07"/><rect x=".75" y=".75" width="62.5" height="62.5" rx="16.5" fill="none" stroke="#e8c170" stroke-opacity=".35" stroke-width="1.5"/>${body}`;
  return <svg className="svi" width={size} height={size} viewBox="0 0 64 64" aria-hidden="true" dangerouslySetInnerHTML={{ __html: html }} />;
}
