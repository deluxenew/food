/**
 * Сборка офлайн-subset иконок Iconify для меню (A4).
 *
 * Курируемые списки (имя → русские ключевые слова) проверяются по полным
 * коллекциям @iconify-json/fluent-emoji и @iconify-json/fluent-color
 * (локально, без сети). На выходе — IconifyJSON-файлы, которые коммитятся
 * в репозиторий и подключаются плагином app/plugins/icons.ts:
 *
 *   app/assets/icons/food-icons.json    — коллекция fluent-emoji (еда/напитки/упаковка)
 *   app/assets/icons/service-icons.json — коллекция fluent-color (служебные)
 *   app/assets/icons/icon-keywords.json — полное имя → русские ключевые слова (для пикера A5/A6)
 *
 * Валидация каждого имени — через getIconData из @iconify/utils: отсутствующее
 * имя роняет скрипт (exit 1), поэтому subset никогда не содержит «фантомных» имён.
 *
 * Запуск: npm run icons:subset
 */

import { createRequire } from 'node:module';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { mkdirSync, writeFileSync } from 'node:fs';
import { getIconData } from '@iconify/utils';

const rootDir = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(import.meta.url);

const SOURCES = {
  'fluent-emoji': require('@iconify-json/fluent-emoji/icons.json'),
  'fluent-color': require('@iconify-json/fluent-color/icons.json'),
};

/**
 * Еда/напитки/упаковка/кухня из fluent-emoji (полноеfood-покрытие коллекции:
 * 126 иконок — больше в наборе нет, список курируется вручную).
 * Ключевые слова — для поиска в пикере (A5/A6).
 */
const FOOD_EMOJI = {
  // Фрукты и ягоды
  'red-apple': ['яблоко', 'красное яблоко'],
  'green-apple': ['яблоко', 'зелёное яблоко'],
  tangerine: ['мандарин'],
  grapes: ['виноград'],
  strawberry: ['клубника'],
  peach: ['персик'],
  mango: ['манго'],
  banana: ['банан'],
  'kiwi-fruit': ['киви'],
  coconut: ['кокос'],
  pineapple: ['ананас'],
  watermelon: ['арбуз'],
  melon: ['дыня'],
  pear: ['груша'],
  chestnut: ['каштан'],
  avocado: ['авокадо'],
  olive: ['оливка', 'оливки'],
  // Овощи и зелень
  'bell-pepper': ['перец', 'болгарский перец'],
  'hot-pepper': ['перец', 'острый перец', 'чили'],
  'ear-of-corn': ['кукуруза', 'початок'],
  tomato: ['помидор'],
  potato: ['картофель', 'картошка'],
  carrot: ['морковь'],
  'pea-pod': ['горошек', 'горох'],
  beans: ['бобы', 'фасоль'],
  peanuts: ['арахис'],
  mushroom: ['гриб', 'грибы'],
  broccoli: ['брокколи'],
  eggplant: ['баклажан'],
  cucumber: ['огурец'],
  onion: ['лук'],
  garlic: ['чеснок'],
  'cheese-wedge': ['сыр', 'кусочек сыра', 'головок сыра'],
  jar: ['банка', 'стеклянная банка', 'сироп', 'варенье'],
  herb: ['трава', 'зелень', 'травы'],
  'roasted-sweet-potato': ['печёный батат', 'батат', 'сладкий картофель'],
  // Мясо и морепродукты
  'meat-on-bone': ['мясо на кости', 'мясо'],
  'cut-of-meat': ['кусок мяса', 'мясо'],
  chicken: ['курица', 'куры'],
  turkey: ['индейка'],
  duck: ['утка'],
  fish: ['рыба', 'рыбка'],
  shrimp: ['креветка', 'креветки'],
  crab: ['краб'],
  lobster: ['лобстер', 'омар'],
  oyster: ['устрица'],
  squid: ['кальмар'],
  octopus: ['осьминог'],
  'fish-cake-with-swirl': ['рыбный хлеб', 'сургуч', 'намака'],
  // Злаки и гарниры
  'rice-ball': ['рисовый шарик', 'рис', 'онигири'],
  'rice-cracker': ['рисовый крекер', 'рис'],
  'cooked-rice': ['рис', 'варёный рис'],
  'curry-rice': ['рис с карри', 'карри'],
  spaghetti: ['спагетти', 'лапша'],
  'french-fries': ['картофель фри', 'фри', 'картошка фри'],
  // Фастфуд
  hamburger: ['гамбургер', 'бургер'],
  'hot-dog': ['хот-дог'],
  pizza: ['пицца'],
  sandwich: ['сэндвич', 'бутерброд'],
  taco: ['тако'],
  burrito: ['буррито'],
  falafel: ['фалафель'],
  dumpling: ['пельмени', 'вареники', 'dumpling'],
  dango: ['данго', 'сладкие шарики'],
  sushi: ['суши'],
  // Выпечка и десерты
  cupcake: ['капкейк', 'кексик'],
  shortcake: ['шорткейк', 'тортик'],
  'birthday-cake': ['торт', 'день рождения', 'праздничный торт'],
  'ice-cream': ['мороженое'],
  cookie: ['печенье'],
  doughnut: ['пончик'],
  'chocolate-bar': ['шоколад', 'шоколадка'],
  candy: ['конфета', 'сладость'],
  lollipop: ['леденец на палочке', 'леденец'],
  popcorn: ['попкорн'],
  pretzel: ['крендель'],
  pie: ['пирог'],
  custard: ['заварной крем', 'пудинг', 'крем'],
  'honey-pot': ['мёд', 'горшок мёда'],
  butter: ['масло', 'сливочное масло'],
  croissant: ['круассан'],
  pancakes: ['панкейки', 'блины'],
  waffle: ['вафля'],
  flatbread: ['лепёшка', 'питa', 'лаваш'],
  bagel: ['бейгл'],
  'baguette-bread': ['багет', 'французский хлеб'],
  bread: ['хлеб', 'булка', 'батон'],
  // Напитки
  'hot-beverage': ['горячий напиток', 'напиток'],
  'teacup-without-handle': ['чашка без ручки', 'чайная чашка', 'чай'],
  teapot: ['чайник'],
  'cup-with-straw': ['стакан с трубочкой', 'напиток с трубочкой'],
  'glass-of-milk': ['стакан молока', 'молоко'],
  'baby-bottle': ['детская бутылочка', 'бутылочка'],
  'bottle-with-popping-cork': ['бутылка', 'бутылка с пробкой'],
  'cocktail-glass': ['коктейль', 'коктейльный стакан'],
  'wine-glass': ['бокал вина', 'вино', 'бокал'],
  'tropical-drink': ['тропический напиток', 'напиток'],
  'clinking-beer-mugs': ['пивные кружки', 'пиво'],
  'clinking-glasses': ['бокалы', 'тост'],
  'beer-mug': ['пивная кружка', 'пиво'],
  'bubble-tea': ['бабл-ти', 'чай с шариками', 'boba'],
  // Кухня и посуда
  'fork-and-knife': ['вилка и нож', 'приборы', 'еда'],
  'fork-and-knife-with-plate': ['вилка нож тарелка', 'обед', 'приборы'],
  'bowl-with-spoon': ['миска с ложкой', 'суп', 'миска'],
  'steaming-bowl': ['горячая миска', 'суп', 'пар'],
  'pot-of-food': ['горшок с едой', 'кастрюля', 'еда'],
  cooking: ['готовка', 'варка', 'кухня'],
  cook: ['повар', 'кулинар'],
  'kitchen-knife': ['кухонный нож', 'нож'],
  chopsticks: ['палочки для еды', 'палочки'],
  spoon: ['ложка'],
  salt: ['соль', 'приправа'],
  // Упаковка и доставка
  'takeout-box': ['коробка на вынос', 'упаковка', 'вынос'],
  'bento-box': ['бенто-бокс', 'ланч-бокс', 'коробочка'],
  'beverage-box': ['напиток в упаковке', 'сок', 'упаковка'],
  'canned-food': ['консервы', 'банка'],
  'delivery-truck': ['грузовик доставки', 'доставка'],
  motorcycle: ['мотоцикл', 'курьер', 'доставка'],
  label: ['этикетка', 'маркировка'],
  'wrapped-gift': ['подарок', 'упаковка'],
  'credit-card': ['банковская карта', 'карта', 'оплата'],
  'check-mark': ['галочка', 'подтверждено', 'готово'],
  // Праздники и деньги (служебные эмодзи для витрины)
  'party-popper': ['праздник', 'конфетти', 'колпак', 'празднование'],
  'confetti-ball': ['конфетти', 'шарик', 'праздник'],
  balloon: ['шар', 'воздушный шар', 'праздник'],
  'money-bag': ['мешок денег', 'деньги', 'наличные'],
  'money-with-wings': ['летающие деньги', 'деньги'],
  coin: ['монета', 'монетка', 'деньги'],
};

/**
 * Служебные иконки из fluent-color (Microsoft-набор; суффикс -24 — вариант
 * размера). food-24 — DEFAULT_ICON приложения.
 */
const SERVICE_COLOR = {
  'food-24': ['еда', 'блюдо'],
  'home-24': ['главная', 'дом'],
  'search-visual-24': ['поиск', 'лупа'],
  'receipt-24': ['чек', 'счёт', 'заказ'],
  'gift-24': ['подарок'],
  'heart-24': ['избранное', 'сердце', 'любовь'],
  'star-24': ['звезда', 'рейтинг', 'избранное'],
  'clock-24': ['часы', 'время'],
  'history-24': ['история', 'недавние'],
  'calendar-24': ['календарь', 'дата'],
  'camera-24': ['камера', 'фото'],
  'image-24': ['изображение', 'фото', 'картинка'],
  'video-24': ['видео'],
  'chat-24': ['чат', 'сообщение'],
  'comment-24': ['комментарий', 'отзыв'],
  'person-24': ['человек', 'персона', 'пользователь'],
  'person-add-24': ['добавить человека', 'новый пользователь'],
  'person-key-24': ['вход', 'ключ', 'авторизация'],
  'people-24': ['люди', 'группа', 'команда'],
  'mail-24': ['почта', 'письмо', 'сообщение'],
  'phone-24': ['телефон', 'звонок'],
  'settings-24': ['настройки', 'шестерёнка'],
  'edit-24': ['редактировать', 'карандаш'],
  'document-24': ['документ', 'файл'],
  'document-add-24': ['новый документ', 'создать'],
  'database-24': ['база данных', 'данные'],
  'cloud-24': ['облако', 'синхронизация'],
  'code-24': ['код'],
  'error-circle-24': ['ошибка', 'крестик'],
  'warning-24': ['предупреждение', 'внимание'],
  'alert-24': ['оповещение', 'алерт'],
  'checkmark-circle-24': ['галочка', 'успех', 'готово', 'подтверждено'],
  'dismiss-circle-24': ['закрыть', 'отмена', 'крестик'],
  'add-circle-24': ['добавить', 'плюс', 'новый'],
  'arrow-sync-24': ['синхронизация', 'обновить', 'цикл'],
  'arrow-square-down-24': ['стрелка вниз', 'скачать', 'раскрыть'],
  'globe-24': ['глобус', 'язык', 'мир', 'сайт'],
  'pin-24': ['пин', 'метка', 'булавка'],
  'building-store-24': ['магазин', 'заведение', 'точка'],
  'trophy-24': ['трофей', 'победа', 'награда'],
  'lightbulb-24': ['лампочка', 'идея', 'подсказка'],
  'lock-closed-24': ['замок', 'закрыто', 'безопасность'],
  'shield-24': ['щит', 'защита', 'безопасность'],
  'question-circle-24': ['вопрос', 'помощь', 'справка'],
};

const errors = [];

function buildCollection(prefix, list) {
  const icons = {};
  for (const name of Object.keys(list).sort()) {
    const data = getIconData(SOURCES[prefix], name);
    if (!data || !data.body) {
      errors.push(`${prefix}:${name} — имя отсутствует в коллекции ${prefix}`);
      continue;
    }
    icons[name] = { width: data.width, height: data.height, body: data.body };
  }
  return icons;
}

const foodIcons = buildCollection('fluent-emoji', FOOD_EMOJI);
const serviceIcons = buildCollection('fluent-color', SERVICE_COLOR);

if (errors.length > 0) {
  console.error('build-icons: ошибки курируемого списка:');
  for (const error of errors) console.error(`  - ${error}`);
  process.exit(1);
}

const keywords = {};
for (const name of Object.keys(FOOD_EMOJI).sort()) keywords[`fluent-emoji:${name}`] = FOOD_EMOJI[name];
for (const name of Object.keys(SERVICE_COLOR).sort()) keywords[`fluent-color:${name}`] = SERVICE_COLOR[name];

const outDir = resolve(rootDir, 'app', 'assets', 'icons');
mkdirSync(outDir, { recursive: true });

const outputs = [
  [resolve(outDir, 'food-icons.json'), { prefix: 'fluent-emoji', icons: foodIcons }],
  [resolve(outDir, 'service-icons.json'), { prefix: 'fluent-color', icons: serviceIcons }],
  [resolve(outDir, 'icon-keywords.json'), keywords],
];

for (const [file, data] of outputs) {
  writeFileSync(file, `${JSON.stringify(data, null, 2)}\n`, 'utf8');
  const count = Object.keys(data.icons ?? data).length;
  console.log(`generated ${file} (${count} иконок/ключей)`);
}

console.log(
  `итого: ${Object.keys(foodIcons).length} fluent-emoji + ${Object.keys(serviceIcons).length} fluent-color`,
);