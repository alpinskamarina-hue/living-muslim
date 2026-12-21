// Страницы городов (step 6 of the services' growth, mockup approved 05.12.2026, /mnt/project-files/services-cities/).
// living-muslim.app/prayer/<slug> and /en/prayer/<slug>: today's times and the month for one city, for search.
// Shared by the page (src) and the server (api/_svc.js, scripts/blog.mjs → sitemap). Plain JS, like halalRules.js.
// Row: [slug, name ru, «в …» ru, name en, lat, lng, time zone, method, madhab, group]
// Methods are adhan's: the country's usual one; Russia and most of Europe use the Muslim World League, as /prayer does.

import { WORLD, OLD_CC, COUNTRY_ROWS } from './citiesWorld.js';

/** @type {[string, string, string, string, number, number, string, string, 'shafi' | 'hanafi', string][]} */
const ROWS = [
  // Россия
  ['moscow', 'Москва', 'в Москве', 'Moscow', 55.76, 37.62, 'Europe/Moscow', 'MuslimWorldLeague', 'hanafi', 'ru'],
  ['saint-petersburg', 'Санкт-Петербург', 'в Санкт-Петербурге', 'Saint Petersburg', 59.94, 30.31, 'Europe/Moscow', 'MuslimWorldLeague', 'hanafi', 'ru'],
  ['kazan', 'Казань', 'в Казани', 'Kazan', 55.79, 49.12, 'Europe/Moscow', 'MuslimWorldLeague', 'hanafi', 'ru'],
  ['naberezhnye-chelny', 'Набережные Челны', 'в Набережных Челнах', 'Naberezhnye Chelny', 55.74, 52.40, 'Europe/Moscow', 'MuslimWorldLeague', 'hanafi', 'ru'],
  ['nizhnekamsk', 'Нижнекамск', 'в Нижнекамске', 'Nizhnekamsk', 55.64, 51.82, 'Europe/Moscow', 'MuslimWorldLeague', 'hanafi', 'ru'],
  ['almetyevsk', 'Альметьевск', 'в Альметьевске', 'Almetyevsk', 54.90, 52.30, 'Europe/Moscow', 'MuslimWorldLeague', 'hanafi', 'ru'],
  ['ufa', 'Уфа', 'в Уфе', 'Ufa', 54.74, 55.97, 'Asia/Yekaterinburg', 'MuslimWorldLeague', 'hanafi', 'ru'],
  ['sterlitamak', 'Стерлитамак', 'в Стерлитамаке', 'Sterlitamak', 53.63, 55.95, 'Asia/Yekaterinburg', 'MuslimWorldLeague', 'hanafi', 'ru'],
  ['grozny', 'Грозный', 'в Грозном', 'Grozny', 43.32, 45.69, 'Europe/Moscow', 'MuslimWorldLeague', 'shafi', 'ru'],
  ['makhachkala', 'Махачкала', 'в Махачкале', 'Makhachkala', 42.98, 47.50, 'Europe/Moscow', 'MuslimWorldLeague', 'shafi', 'ru'],
  ['derbent', 'Дербент', 'в Дербенте', 'Derbent', 42.06, 48.29, 'Europe/Moscow', 'MuslimWorldLeague', 'shafi', 'ru'],
  ['khasavyurt', 'Хасавюрт', 'в Хасавюрте', 'Khasavyurt', 43.25, 46.59, 'Europe/Moscow', 'MuslimWorldLeague', 'shafi', 'ru'],
  ['nazran', 'Назрань', 'в Назрани', 'Nazran', 43.23, 44.77, 'Europe/Moscow', 'MuslimWorldLeague', 'shafi', 'ru'],
  ['nalchik', 'Нальчик', 'в Нальчике', 'Nalchik', 43.49, 43.62, 'Europe/Moscow', 'MuslimWorldLeague', 'hanafi', 'ru'],
  ['vladikavkaz', 'Владикавказ', 'во Владикавказе', 'Vladikavkaz', 43.02, 44.68, 'Europe/Moscow', 'MuslimWorldLeague', 'hanafi', 'ru'],
  ['cherkessk', 'Черкесск', 'в Черкесске', 'Cherkessk', 44.23, 42.05, 'Europe/Moscow', 'MuslimWorldLeague', 'hanafi', 'ru'],
  ['maykop', 'Майкоп', 'в Майкопе', 'Maykop', 44.61, 40.10, 'Europe/Moscow', 'MuslimWorldLeague', 'hanafi', 'ru'],
  ['stavropol', 'Ставрополь', 'в Ставрополе', 'Stavropol', 45.04, 41.97, 'Europe/Moscow', 'MuslimWorldLeague', 'hanafi', 'ru'],
  ['pyatigorsk', 'Пятигорск', 'в Пятигорске', 'Pyatigorsk', 44.04, 43.06, 'Europe/Moscow', 'MuslimWorldLeague', 'hanafi', 'ru'],
  ['krasnodar', 'Краснодар', 'в Краснодаре', 'Krasnodar', 45.04, 38.98, 'Europe/Moscow', 'MuslimWorldLeague', 'hanafi', 'ru'],
  ['rostov-on-don', 'Ростов-на-Дону', 'в Ростове-на-Дону', 'Rostov-on-Don', 47.22, 39.72, 'Europe/Moscow', 'MuslimWorldLeague', 'hanafi', 'ru'],
  ['astrakhan', 'Астрахань', 'в Астрахани', 'Astrakhan', 46.35, 48.04, 'Europe/Astrakhan', 'MuslimWorldLeague', 'hanafi', 'ru'],
  ['volgograd', 'Волгоград', 'в Волгограде', 'Volgograd', 48.71, 44.51, 'Europe/Volgograd', 'MuslimWorldLeague', 'hanafi', 'ru'],
  ['saratov', 'Саратов', 'в Саратове', 'Saratov', 51.53, 46.03, 'Europe/Saratov', 'MuslimWorldLeague', 'hanafi', 'ru'],
  ['samara', 'Самара', 'в Самаре', 'Samara', 53.20, 50.15, 'Europe/Samara', 'MuslimWorldLeague', 'hanafi', 'ru'],
  ['ulyanovsk', 'Ульяновск', 'в Ульяновске', 'Ulyanovsk', 54.31, 48.40, 'Europe/Ulyanovsk', 'MuslimWorldLeague', 'hanafi', 'ru'],
  ['penza', 'Пенза', 'в Пензе', 'Penza', 53.20, 45.02, 'Europe/Moscow', 'MuslimWorldLeague', 'hanafi', 'ru'],
  ['nizhny-novgorod', 'Нижний Новгород', 'в Нижнем Новгороде', 'Nizhny Novgorod', 56.33, 44.00, 'Europe/Moscow', 'MuslimWorldLeague', 'hanafi', 'ru'],
  ['orenburg', 'Оренбург', 'в Оренбурге', 'Orenburg', 51.77, 55.10, 'Asia/Yekaterinburg', 'MuslimWorldLeague', 'hanafi', 'ru'],
  ['yekaterinburg', 'Екатеринбург', 'в Екатеринбурге', 'Yekaterinburg', 56.84, 60.61, 'Asia/Yekaterinburg', 'MuslimWorldLeague', 'hanafi', 'ru'],
  ['chelyabinsk', 'Челябинск', 'в Челябинске', 'Chelyabinsk', 55.16, 61.40, 'Asia/Yekaterinburg', 'MuslimWorldLeague', 'hanafi', 'ru'],
  ['tyumen', 'Тюмень', 'в Тюмени', 'Tyumen', 57.15, 65.53, 'Asia/Yekaterinburg', 'MuslimWorldLeague', 'hanafi', 'ru'],
  ['surgut', 'Сургут', 'в Сургуте', 'Surgut', 61.25, 73.40, 'Asia/Yekaterinburg', 'MuslimWorldLeague', 'hanafi', 'ru'],
  ['omsk', 'Омск', 'в Омске', 'Omsk', 54.99, 73.37, 'Asia/Omsk', 'MuslimWorldLeague', 'hanafi', 'ru'],
  ['novosibirsk', 'Новосибирск', 'в Новосибирске', 'Novosibirsk', 55.03, 82.92, 'Asia/Novosibirsk', 'MuslimWorldLeague', 'hanafi', 'ru'],
  ['krasnoyarsk', 'Красноярск', 'в Красноярске', 'Krasnoyarsk', 56.01, 92.87, 'Asia/Krasnoyarsk', 'MuslimWorldLeague', 'hanafi', 'ru'],
  ['irkutsk', 'Иркутск', 'в Иркутске', 'Irkutsk', 52.29, 104.28, 'Asia/Irkutsk', 'MuslimWorldLeague', 'hanafi', 'ru'],
  ['vladivostok', 'Владивосток', 'во Владивостоке', 'Vladivostok', 43.12, 131.89, 'Asia/Vladivostok', 'MuslimWorldLeague', 'hanafi', 'ru'],
  ['kaliningrad', 'Калининград', 'в Калининграде', 'Kaliningrad', 54.71, 20.51, 'Europe/Kaliningrad', 'MuslimWorldLeague', 'hanafi', 'ru'],
  // Средняя Азия и Кавказ
  ['tashkent', 'Ташкент', 'в Ташкенте', 'Tashkent', 41.30, 69.24, 'Asia/Tashkent', 'MuslimWorldLeague', 'hanafi', 'asia'],
  ['samarkand', 'Самарканд', 'в Самарканде', 'Samarkand', 39.65, 66.96, 'Asia/Samarkand', 'MuslimWorldLeague', 'hanafi', 'asia'],
  ['bukhara', 'Бухара', 'в Бухаре', 'Bukhara', 39.77, 64.42, 'Asia/Samarkand', 'MuslimWorldLeague', 'hanafi', 'asia'],
  ['namangan', 'Наманган', 'в Намангане', 'Namangan', 41.00, 71.67, 'Asia/Tashkent', 'MuslimWorldLeague', 'hanafi', 'asia'],
  ['andijan', 'Андижан', 'в Андижане', 'Andijan', 40.78, 72.34, 'Asia/Tashkent', 'MuslimWorldLeague', 'hanafi', 'asia'],
  ['fergana', 'Фергана', 'в Фергане', 'Fergana', 40.39, 71.79, 'Asia/Tashkent', 'MuslimWorldLeague', 'hanafi', 'asia'],
  ['almaty', 'Алматы', 'в Алматы', 'Almaty', 43.24, 76.89, 'Asia/Almaty', 'MuslimWorldLeague', 'hanafi', 'asia'],
  ['astana', 'Астана', 'в Астане', 'Astana', 51.17, 71.45, 'Asia/Almaty', 'MuslimWorldLeague', 'hanafi', 'asia'],
  ['shymkent', 'Шымкент', 'в Шымкенте', 'Shymkent', 42.32, 69.60, 'Asia/Almaty', 'MuslimWorldLeague', 'hanafi', 'asia'],
  ['bishkek', 'Бишкек', 'в Бишкеке', 'Bishkek', 42.87, 74.59, 'Asia/Bishkek', 'MuslimWorldLeague', 'hanafi', 'asia'],
  ['osh', 'Ош', 'в Оше', 'Osh', 40.53, 72.80, 'Asia/Bishkek', 'MuslimWorldLeague', 'hanafi', 'asia'],
  ['dushanbe', 'Душанбе', 'в Душанбе', 'Dushanbe', 38.56, 68.79, 'Asia/Dushanbe', 'MuslimWorldLeague', 'hanafi', 'asia'],
  ['khujand', 'Худжанд', 'в Худжанде', 'Khujand', 40.28, 69.62, 'Asia/Dushanbe', 'MuslimWorldLeague', 'hanafi', 'asia'],
  ['ashgabat', 'Ашхабад', 'в Ашхабаде', 'Ashgabat', 37.95, 58.38, 'Asia/Ashgabat', 'MuslimWorldLeague', 'hanafi', 'asia'],
  ['baku', 'Баку', 'в Баку', 'Baku', 40.41, 49.87, 'Asia/Baku', 'MuslimWorldLeague', 'shafi', 'asia'],
  ['ganja', 'Гянджа', 'в Гяндже', 'Ganja', 40.68, 46.36, 'Asia/Baku', 'MuslimWorldLeague', 'shafi', 'asia'],
  ['tbilisi', 'Тбилиси', 'в Тбилиси', 'Tbilisi', 41.72, 44.79, 'Asia/Tbilisi', 'MuslimWorldLeague', 'hanafi', 'asia'],
  // Турция, Ближний Восток, Азия, Африка
  ['istanbul', 'Стамбул', 'в Стамбуле', 'Istanbul', 41.01, 28.98, 'Europe/Istanbul', 'Turkey', 'hanafi', 'me'],
  ['ankara', 'Анкара', 'в Анкаре', 'Ankara', 39.93, 32.86, 'Europe/Istanbul', 'Turkey', 'hanafi', 'me'],
  ['bursa', 'Бурса', 'в Бурсе', 'Bursa', 40.19, 29.06, 'Europe/Istanbul', 'Turkey', 'hanafi', 'me'],
  ['izmir', 'Измир', 'в Измире', 'Izmir', 38.42, 27.14, 'Europe/Istanbul', 'Turkey', 'hanafi', 'me'],
  ['antalya', 'Анталья', 'в Анталье', 'Antalya', 36.90, 30.70, 'Europe/Istanbul', 'Turkey', 'hanafi', 'me'],
  ['konya', 'Конья', 'в Конье', 'Konya', 37.87, 32.48, 'Europe/Istanbul', 'Turkey', 'hanafi', 'me'],
  ['mecca', 'Мекка', 'в Мекке', 'Mecca', 21.42, 39.83, 'Asia/Riyadh', 'UmmAlQura', 'shafi', 'me'],
  ['medina', 'Медина', 'в Медине', 'Medina', 24.47, 39.61, 'Asia/Riyadh', 'UmmAlQura', 'shafi', 'me'],
  ['riyadh', 'Эр-Рияд', 'в Эр-Рияде', 'Riyadh', 24.71, 46.68, 'Asia/Riyadh', 'UmmAlQura', 'shafi', 'me'],
  ['jeddah', 'Джидда', 'в Джидде', 'Jeddah', 21.49, 39.19, 'Asia/Riyadh', 'UmmAlQura', 'shafi', 'me'],
  ['dubai', 'Дубай', 'в Дубае', 'Dubai', 25.20, 55.27, 'Asia/Dubai', 'Dubai', 'shafi', 'me'],
  ['abu-dhabi', 'Абу-Даби', 'в Абу-Даби', 'Abu Dhabi', 24.45, 54.38, 'Asia/Dubai', 'Dubai', 'shafi', 'me'],
  ['sharjah', 'Шарджа', 'в Шардже', 'Sharjah', 25.35, 55.39, 'Asia/Dubai', 'Dubai', 'shafi', 'me'],
  ['doha', 'Доха', 'в Дохе', 'Doha', 25.29, 51.53, 'Asia/Qatar', 'UmmAlQura', 'shafi', 'me'],
  ['kuwait', 'Эль-Кувейт', 'в Эль-Кувейте', 'Kuwait City', 29.38, 47.99, 'Asia/Kuwait', 'UmmAlQura', 'shafi', 'me'],
  ['muscat', 'Маскат', 'в Маскате', 'Muscat', 23.59, 58.41, 'Asia/Muscat', 'MuslimWorldLeague', 'shafi', 'me'],
  ['amman', 'Амман', 'в Аммане', 'Amman', 31.95, 35.93, 'Asia/Amman', 'MuslimWorldLeague', 'shafi', 'me'],
  ['jerusalem', 'Иерусалим (аль-Кудс)', 'в Иерусалиме', 'Jerusalem (Al-Quds)', 31.78, 35.23, 'Asia/Jerusalem', 'MuslimWorldLeague', 'shafi', 'me'],
  ['cairo', 'Каир', 'в Каире', 'Cairo', 30.04, 31.24, 'Africa/Cairo', 'Egyptian', 'shafi', 'me'],
  ['casablanca', 'Касабланка', 'в Касабланке', 'Casablanca', 33.57, -7.59, 'Africa/Casablanca', 'MuslimWorldLeague', 'shafi', 'me'],
  ['tunis', 'Тунис', 'в Тунисе', 'Tunis', 36.81, 10.18, 'Africa/Tunis', 'MuslimWorldLeague', 'shafi', 'me'],
  ['algiers', 'Алжир', 'в Алжире', 'Algiers', 36.75, 3.06, 'Africa/Algiers', 'MuslimWorldLeague', 'shafi', 'me'],
  ['islamabad', 'Исламабад', 'в Исламабаде', 'Islamabad', 33.68, 73.05, 'Asia/Karachi', 'Karachi', 'hanafi', 'me'],
  ['karachi', 'Карачи', 'в Карачи', 'Karachi', 24.86, 67.01, 'Asia/Karachi', 'Karachi', 'hanafi', 'me'],
  ['lahore', 'Лахор', 'в Лахоре', 'Lahore', 31.55, 74.34, 'Asia/Karachi', 'Karachi', 'hanafi', 'me'],
  ['dhaka', 'Дакка', 'в Дакке', 'Dhaka', 23.81, 90.41, 'Asia/Dhaka', 'Karachi', 'hanafi', 'me'],
  ['kuala-lumpur', 'Куала-Лумпур', 'в Куала-Лумпуре', 'Kuala Lumpur', 3.14, 101.69, 'Asia/Kuala_Lumpur', 'MuslimWorldLeague', 'shafi', 'me'],
  ['jakarta', 'Джакарта', 'в Джакарте', 'Jakarta', -6.21, 106.85, 'Asia/Jakarta', 'MuslimWorldLeague', 'shafi', 'me'],
  // Европа
  ['london', 'Лондон', 'в Лондоне', 'London', 51.51, -0.13, 'Europe/London', 'MoonsightingCommittee', 'shafi', 'eu'],
  ['birmingham', 'Бирмингем', 'в Бирмингеме', 'Birmingham', 52.49, -1.89, 'Europe/London', 'MoonsightingCommittee', 'shafi', 'eu'],
  ['manchester', 'Манчестер', 'в Манчестере', 'Manchester', 53.48, -2.24, 'Europe/London', 'MoonsightingCommittee', 'shafi', 'eu'],
  ['dublin', 'Дублин', 'в Дублине', 'Dublin', 53.35, -6.26, 'Europe/Dublin', 'MuslimWorldLeague', 'shafi', 'eu'],
  ['berlin', 'Берлин', 'в Берлине', 'Berlin', 52.52, 13.40, 'Europe/Berlin', 'MuslimWorldLeague', 'shafi', 'eu'],
  ['hamburg', 'Гамбург', 'в Гамбурге', 'Hamburg', 53.55, 9.99, 'Europe/Berlin', 'MuslimWorldLeague', 'shafi', 'eu'],
  ['munich', 'Мюнхен', 'в Мюнхене', 'Munich', 48.14, 11.58, 'Europe/Berlin', 'MuslimWorldLeague', 'shafi', 'eu'],
  ['frankfurt', 'Франкфурт', 'во Франкфурте', 'Frankfurt', 50.11, 8.68, 'Europe/Berlin', 'MuslimWorldLeague', 'shafi', 'eu'],
  ['cologne', 'Кёльн', 'в Кёльне', 'Cologne', 50.94, 6.96, 'Europe/Berlin', 'MuslimWorldLeague', 'shafi', 'eu'],
  ['amsterdam', 'Амстердам', 'в Амстердаме', 'Amsterdam', 52.37, 4.90, 'Europe/Amsterdam', 'MuslimWorldLeague', 'shafi', 'eu'],
  ['rotterdam', 'Роттердам', 'в Роттердаме', 'Rotterdam', 51.92, 4.48, 'Europe/Amsterdam', 'MuslimWorldLeague', 'shafi', 'eu'],
  ['the-hague', 'Гаага', 'в Гааге', 'The Hague', 52.07, 4.30, 'Europe/Amsterdam', 'MuslimWorldLeague', 'shafi', 'eu'],
  ['utrecht', 'Утрехт', 'в Утрехте', 'Utrecht', 52.09, 5.12, 'Europe/Amsterdam', 'MuslimWorldLeague', 'shafi', 'eu'],
  ['brussels', 'Брюссель', 'в Брюсселе', 'Brussels', 50.85, 4.35, 'Europe/Brussels', 'MuslimWorldLeague', 'shafi', 'eu'],
  ['antwerp', 'Антверпен', 'в Антверпене', 'Antwerp', 51.22, 4.40, 'Europe/Brussels', 'MuslimWorldLeague', 'shafi', 'eu'],
  ['paris', 'Париж', 'в Париже', 'Paris', 48.86, 2.35, 'Europe/Paris', 'MuslimWorldLeague', 'shafi', 'eu'],
  ['marseille', 'Марсель', 'в Марселе', 'Marseille', 43.30, 5.37, 'Europe/Paris', 'MuslimWorldLeague', 'shafi', 'eu'],
  ['lyon', 'Лион', 'в Лионе', 'Lyon', 45.76, 4.84, 'Europe/Paris', 'MuslimWorldLeague', 'shafi', 'eu'],
  ['vienna', 'Вена', 'в Вене', 'Vienna', 48.21, 16.37, 'Europe/Vienna', 'MuslimWorldLeague', 'hanafi', 'eu'],
  ['zurich', 'Цюрих', 'в Цюрихе', 'Zurich', 47.38, 8.54, 'Europe/Zurich', 'MuslimWorldLeague', 'shafi', 'eu'],
  ['stockholm', 'Стокгольм', 'в Стокгольме', 'Stockholm', 59.33, 18.07, 'Europe/Stockholm', 'MuslimWorldLeague', 'shafi', 'eu'],
  ['oslo', 'Осло', 'в Осло', 'Oslo', 59.91, 10.75, 'Europe/Oslo', 'MuslimWorldLeague', 'shafi', 'eu'],
  ['copenhagen', 'Копенгаген', 'в Копенгагене', 'Copenhagen', 55.68, 12.57, 'Europe/Copenhagen', 'MuslimWorldLeague', 'shafi', 'eu'],
  ['helsinki', 'Хельсинки', 'в Хельсинки', 'Helsinki', 60.17, 24.94, 'Europe/Helsinki', 'MuslimWorldLeague', 'hanafi', 'eu'],
  ['warsaw', 'Варшава', 'в Варшаве', 'Warsaw', 52.23, 21.01, 'Europe/Warsaw', 'MuslimWorldLeague', 'hanafi', 'eu'],
  ['prague', 'Прага', 'в Праге', 'Prague', 50.08, 14.44, 'Europe/Prague', 'MuslimWorldLeague', 'hanafi', 'eu'],
  ['madrid', 'Мадрид', 'в Мадриде', 'Madrid', 40.42, -3.70, 'Europe/Madrid', 'MuslimWorldLeague', 'shafi', 'eu'],
  ['barcelona', 'Барселона', 'в Барселоне', 'Barcelona', 41.39, 2.17, 'Europe/Madrid', 'MuslimWorldLeague', 'shafi', 'eu'],
  ['rome', 'Рим', 'в Риме', 'Rome', 41.90, 12.50, 'Europe/Rome', 'MuslimWorldLeague', 'shafi', 'eu'],
  ['milan', 'Милан', 'в Милане', 'Milan', 45.46, 9.19, 'Europe/Rome', 'MuslimWorldLeague', 'shafi', 'eu'],
  ['athens', 'Афины', 'в Афинах', 'Athens', 37.98, 23.73, 'Europe/Athens', 'MuslimWorldLeague', 'hanafi', 'eu'],
  ['sofia', 'София', 'в Софии', 'Sofia', 42.70, 23.32, 'Europe/Sofia', 'MuslimWorldLeague', 'hanafi', 'eu'],
  ['plovdiv', 'Пловдив', 'в Пловдиве', 'Plovdiv', 42.14, 24.75, 'Europe/Sofia', 'MuslimWorldLeague', 'hanafi', 'eu'],
  ['varna', 'Варна', 'в Варне', 'Varna', 43.21, 27.91, 'Europe/Sofia', 'MuslimWorldLeague', 'hanafi', 'eu'],
  ['sarajevo', 'Сараево', 'в Сараеве', 'Sarajevo', 43.86, 18.41, 'Europe/Sarajevo', 'MuslimWorldLeague', 'hanafi', 'eu'],
  ['tirana', 'Тирана', 'в Тиране', 'Tirana', 41.33, 19.82, 'Europe/Tirane', 'MuslimWorldLeague', 'hanafi', 'eu'],
  ['skopje', 'Скопье', 'в Скопье', 'Skopje', 42.00, 21.43, 'Europe/Skopje', 'MuslimWorldLeague', 'hanafi', 'eu'],
  ['kyiv', 'Киев', 'в Киеве', 'Kyiv', 50.45, 30.52, 'Europe/Kiev', 'MuslimWorldLeague', 'hanafi', 'eu'],
  ['minsk', 'Минск', 'в Минске', 'Minsk', 53.90, 27.56, 'Europe/Minsk', 'MuslimWorldLeague', 'hanafi', 'eu'],
  ['riga', 'Рига', 'в Риге', 'Riga', 56.95, 24.11, 'Europe/Riga', 'MuslimWorldLeague', 'hanafi', 'eu'],
  ['vilnius', 'Вильнюс', 'в Вильнюсе', 'Vilnius', 54.69, 25.28, 'Europe/Vilnius', 'MuslimWorldLeague', 'hanafi', 'eu'],
  ['tallinn', 'Таллин', 'в Таллине', 'Tallinn', 59.44, 24.75, 'Europe/Tallinn', 'MuslimWorldLeague', 'hanafi', 'eu'],
  ['chisinau', 'Кишинёв', 'в Кишинёве', 'Chisinau', 47.01, 28.86, 'Europe/Chisinau', 'MuslimWorldLeague', 'hanafi', 'eu'],
  // Америка и Австралия
  ['new-york', 'Нью-Йорк', 'в Нью-Йорке', 'New York', 40.71, -74.01, 'America/New_York', 'NorthAmerica', 'shafi', 'am'],
  ['washington', 'Вашингтон', 'в Вашингтоне', 'Washington, D.C.', 38.91, -77.04, 'America/New_York', 'NorthAmerica', 'shafi', 'am'],
  ['chicago', 'Чикаго', 'в Чикаго', 'Chicago', 41.88, -87.63, 'America/Chicago', 'NorthAmerica', 'shafi', 'am'],
  ['houston', 'Хьюстон', 'в Хьюстоне', 'Houston', 29.76, -95.37, 'America/Chicago', 'NorthAmerica', 'shafi', 'am'],
  ['dearborn', 'Дирборн (Детройт)', 'в Дирборне', 'Dearborn (Detroit)', 42.32, -83.18, 'America/Detroit', 'NorthAmerica', 'shafi', 'am'],
  ['los-angeles', 'Лос-Анджелес', 'в Лос-Анджелесе', 'Los Angeles', 34.05, -118.24, 'America/Los_Angeles', 'NorthAmerica', 'shafi', 'am'],
  ['miami', 'Майами', 'в Майами', 'Miami', 25.76, -80.19, 'America/New_York', 'NorthAmerica', 'shafi', 'am'],
  ['toronto', 'Торонто', 'в Торонто', 'Toronto', 43.65, -79.38, 'America/Toronto', 'NorthAmerica', 'shafi', 'am'],
  ['montreal', 'Монреаль', 'в Монреале', 'Montreal', 45.50, -73.57, 'America/Toronto', 'NorthAmerica', 'shafi', 'am'],
  ['vancouver', 'Ванкувер', 'в Ванкувере', 'Vancouver', 49.28, -123.12, 'America/Vancouver', 'NorthAmerica', 'shafi', 'am'],
  ['sydney', 'Сидней', 'в Сиднее', 'Sydney', -33.87, 151.21, 'Australia/Sydney', 'MuslimWorldLeague', 'shafi', 'am'],
  ['melbourne', 'Мельбурн', 'в Мельбурне', 'Melbourne', -37.81, 144.96, 'Australia/Melbourne', 'MuslimWorldLeague', 'shafi', 'am'],
];

// 06.12.2026 (SEO step 2): about 1 120 more cities from src/citiesWorld.js; method, madhab and group come from the country.
const HANAFI = new Set('RU KZ UZ KG TJ TM BY UA MD GE AM TR PK IN BD AF BA AL MK XK RS BG GR AT FI PL CZ SK HU RO LV LT EE HR SI ME'.split(' '));
const METHOD_OF = { TR: 'Turkey', SA: 'UmmAlQura', QA: 'UmmAlQura', KW: 'UmmAlQura', BH: 'UmmAlQura', YE: 'UmmAlQura', AE: 'Dubai', EG: 'Egyptian', SD: 'Egyptian', PK: 'Karachi', IN: 'Karachi', BD: 'Karachi', AF: 'Karachi', GB: 'MoonsightingCommittee', US: 'NorthAmerica', CA: 'NorthAmerica', IR: 'Tehran', ID: 'Singapore', MY: 'Singapore', SG: 'Singapore', BN: 'Singapore' };
const GROUP_OF = (cc) => (cc === 'RU' ? 'ru' : 'KZ UZ KG TJ TM AZ GE AM'.includes(cc) ? 'asia'
  : 'GB IE DE NL BE FR AT CH SE NO DK FI PL CZ ES IT GR BG BA AL MK XK RS ME HR SI SK HU RO LV LT EE PT UA BY MD CY'.includes(cc) ? 'eu'
  : 'US CA MX BR AR CL CO PE VE EC BO CU DO HT GT PR AU NZ'.includes(cc) ? 'am' : 'me');

/** @typedef {{ slug: string, ru: string, inRu: string, en: string, lat: number, lng: number, tz: string, method: string, madhab: 'shafi' | 'hanafi', group: string, cc: string, extra?: boolean }} City */
/** @type {City[]} */
export const CITIES = [
  ...ROWS.map(([slug, ru, inRu, en, lat, lng, tz, method, madhab, group]) => ({ slug, ru, inRu, en, lat, lng, tz, method, madhab, group, cc: OLD_CC[slug] || '' })),
  ...WORLD.map(([slug, ru, inRu, en, lat, lng, tz, cc]) => ({ slug, ru, inRu: inRu || `в городе ${ru}`, en, lat, lng, tz, method: METHOD_OF[cc] || 'MuslimWorldLeague', madhab: /** @type {'shafi' | 'hanafi'} */ (HANAFI.has(cc) ? 'hanafi' : 'shafi'), group: GROUP_OF(cc), cc, extra: true })),
];
/** @type {Record<string, City>} */
export const CITY = Object.fromEntries(CITIES.map((c) => [c.slug, c]));
export const CITY_GROUPS = [
  ['ru', 'Россия', 'Russia'], ['asia', 'Средняя Азия и Кавказ', 'Central Asia and the Caucasus'], ['me', 'Турция, Ближний Восток, Азия и Африка', 'Turkey, the Middle East, Asia and Africa'],
  ['eu', 'Европа', 'Europe'], ['am', 'Америка и Австралия', 'America and Australia'],
];
/** Countries with their cities, most cities first: { cc, slug, ru, en, group, cities }. */
export const COUNTRIES = COUNTRY_ROWS.map(([cc, slug, ru, en]) => ({ cc, slug, ru, en, group: GROUP_OF(cc), cities: CITIES.filter((c) => c.cc === cc) }))
  .filter((k) => k.cities.length).sort((a, b) => b.cities.length - a.cities.length);
/** @type {Record<string, typeof COUNTRIES[number]>} */
export const COUNTRY = Object.fromEntries(COUNTRIES.map((k) => [k.slug, k]));
export const COUNTRY_BY_CC = Object.fromEntries(COUNTRIES.map((k) => [k.cc, k]));
/** The nearest listed cities to one (its neighbours on the page). */
export function nearOf(c, n = 12) {
  const r = Math.PI / 180;
  return CITIES.filter((o) => o.slug !== c.slug).map((o) => { const x = (o.lng - c.lng) * Math.cos(((o.lat + c.lat) / 2) * r), y = o.lat - c.lat; return [x * x + y * y, o]; })
    .sort((a, b) => a[0] - b[0]).slice(0, n).map((v) => v[1]);
}
