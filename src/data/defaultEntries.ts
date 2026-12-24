import type { Entry, EntryCategory } from '../types/draw';

export const DEFAULT_ENTRIES: Entry[] = [
  // 1 - 37: Animals & Creatures
  { id: 'e-1', number: 1, name: 'KUCING', icon: '🐱', category: 'Animals', excluded: false },
  { id: 'e-2', number: 2, name: 'ARNAB', icon: '🐰', category: 'Animals', excluded: false },
  { id: 'e-3', number: 3, name: 'HAMSTER', icon: '🐹', category: 'Animals', excluded: false },
  { id: 'e-4', number: 4, name: 'TUPAI', icon: '🐿️', category: 'Animals', excluded: false },
  { id: 'e-5', number: 5, name: 'PANDA', icon: '🐼', category: 'Animals', excluded: false },
  { id: 'e-6', number: 6, name: 'KOALA', icon: '🐨', category: 'Animals', excluded: false },
  { id: 'e-7', number: 7, name: 'MUSANG', icon: '🦨', category: 'Animals', excluded: false },
  { id: 'e-8', number: 8, name: 'RUSA', icon: '🦌', category: 'Animals', excluded: false },
  { id: 'e-9', number: 9, name: 'ZIRAFAH', icon: '🦒', category: 'Animals', excluded: false },
  { id: 'e-10', number: 10, name: 'KUDA BELANG', icon: '🦓', category: 'Animals', excluded: false },
  { id: 'e-11', number: 11, name: 'LANDAK', icon: '🦔', category: 'Animals', excluded: false },
  { id: 'e-12', number: 12, name: 'OTTER', icon: '🦦', category: 'Animals', excluded: false },
  { id: 'e-13', number: 13, name: 'RAKUN', icon: '🦝', category: 'Animals', excluded: false },
  { id: 'e-14', number: 14, name: 'MEERAT', icon: '🐾', category: 'Animals', excluded: false },
  { id: 'e-15', number: 15, name: 'CAPIBARA', icon: '🦫', category: 'Animals', excluded: false },
  { id: 'e-16', number: 16, name: 'ALPACA', icon: '🦙', category: 'Animals', excluded: false },
  { id: 'e-17', number: 17, name: 'SLOTH', icon: '🦥', category: 'Animals', excluded: false },
  { id: 'e-18', number: 18, name: 'BERUANG', icon: '🐻', category: 'Animals', excluded: false },
  { id: 'e-19', number: 19, name: 'KANGAROO', icon: '🦘', category: 'Animals', excluded: false },
  { id: 'e-20', number: 20, name: 'SUGAR GLIDER', icon: '🪂', category: 'Animals', excluded: false },
  { id: 'e-21', number: 21, name: 'CHINCHILLA', icon: '🐭', category: 'Animals', excluded: false },
  { id: 'e-22', number: 22, name: 'FENNECFOX', icon: '🦊', category: 'Animals', excluded: false },
  { id: 'e-23', number: 23, name: 'QUOKKA', icon: '😊', category: 'Animals', excluded: false },
  { id: 'e-24', number: 24, name: 'PLATYPUS', icon: '🦆', category: 'Animals', excluded: false },
  { id: 'e-25', number: 25, name: 'KINKAJOU', icon: '🍯', category: 'Animals', excluded: false },
  { id: 'e-26', number: 26, name: 'PIKA', icon: '🐇', category: 'Animals', excluded: false },
  { id: 'e-27', number: 27, name: 'WOMBAT', icon: '🦡', category: 'Animals', excluded: false },
  { id: 'e-28', number: 28, name: 'LEMUR', icon: '🐒', category: 'Animals', excluded: false },
  { id: 'e-29', number: 29, name: 'IGUANA', icon: '🦎', category: 'Animals', excluded: false },
  { id: 'e-30', number: 30, name: 'CHAMELEON', icon: '🎨', category: 'Animals', excluded: false },
  { id: 'e-31', number: 31, name: 'LADYBUG', icon: '🐞', category: 'Animals', excluded: false },
  { id: 'e-32', number: 32, name: 'BUTTERFLY', icon: '🦋', category: 'Animals', excluded: false },
  { id: 'e-33', number: 33, name: 'BEE', icon: '🐝', category: 'Animals', excluded: false },
  { id: 'e-34', number: 34, name: 'DOLPHIN', icon: '🐬', category: 'Deep Sea', excluded: false },
  { id: 'e-35', number: 35, name: 'JELLY FISH', icon: '🪼', category: 'Deep Sea', excluded: false },
  { id: 'e-36', number: 36, name: 'WHALE', icon: '🐋', category: 'Deep Sea', excluded: false },
  { id: 'e-37', number: 37, name: 'TURTLE', icon: '🐢', category: 'Deep Sea', excluded: false },

  // 38 - 45: Dinosaurs
  { id: 'e-38', number: 38, name: 'TYRANNOSAURUS REX', icon: '🦖', category: 'Dinosaurs', excluded: false },
  { id: 'e-39', number: 39, name: 'TRICERATOPS', icon: '🦏', category: 'Dinosaurs', excluded: false },
  { id: 'e-40', number: 40, name: 'VELOCIRATTOR', icon: '🦅', category: 'Dinosaurs', excluded: false },
  { id: 'e-41', number: 41, name: 'STEGOSAURUS', icon: '🦬', category: 'Dinosaurs', excluded: false },
  { id: 'e-42', number: 42, name: 'BRONTOSAURUS', icon: '🦣', category: 'Dinosaurs', excluded: false },
  { id: 'e-43', number: 43, name: 'SPINOSAURUS', icon: '🐊', category: 'Dinosaurs', excluded: false },
  { id: 'e-44', number: 44, name: 'DIPLODOCUS', icon: '🦕', category: 'Dinosaurs', excluded: false },
  { id: 'e-45', number: 45, name: 'ALLOSAURUS', icon: '🦴', category: 'Dinosaurs', excluded: false },

  // 46 - 73: Fantasy, Movies & Thrillers
  { id: 'e-46', number: 46, name: 'MERMAID', icon: '🧜‍♀️', category: 'Movies', excluded: false },
  { id: 'e-47', number: 47, name: 'HARRY POTTER', icon: '🧙‍♂️', category: 'Movies', excluded: false },
  { id: 'e-48', number: 48, name: 'THE HOBBIT', icon: '💍', category: 'Movies', excluded: false },
  { id: 'e-49', number: 49, name: 'ALICE & WONDERLAND', icon: '🎩', category: 'Movies', excluded: false },
  { id: 'e-50', number: 50, name: 'AVENGERS', icon: '🛡️', category: 'Heroes', excluded: false },
  { id: 'e-51', number: 51, name: 'FANTASTIC BEASTS', icon: '🧳', category: 'Movies', excluded: false },
  { id: 'e-52', number: 52, name: 'JURASIC PARK', icon: '🌋', category: 'Movies', excluded: false },
  { id: 'e-53', number: 53, name: 'JUMANJI', icon: '🎲', category: 'Movies', excluded: false },
  { id: 'e-54', number: 54, name: 'KING KONG', icon: '🦍', category: 'Movies', excluded: false },
  { id: 'e-55', number: 55, name: 'GODZILLA', icon: '🐉', category: 'Movies', excluded: false },
  { id: 'e-56', number: 56, name: 'AVATAR', icon: '🌿', category: 'Movies', excluded: false },
  { id: 'e-57', number: 57, name: 'INDIANA JONES', icon: '🧭', category: 'Movies', excluded: false },
  { id: 'e-58', number: 58, name: 'THE MOMMY', icon: '🏺', category: 'Movies', excluded: false },
  { id: 'e-59', number: 59, name: 'PIRATE OF THE CARRIBEAN', icon: '🏴‍☠️', category: 'Movies', excluded: false },
  { id: 'e-60', number: 60, name: 'TRANSFORMERS', icon: '🤖', category: 'Movies', excluded: false },
  { id: 'e-61', number: 61, name: 'THE HUNGER GAME', icon: '🏹', category: 'Movies', excluded: false },
  { id: 'e-62', number: 62, name: 'FINING NEMO', icon: '🐠', category: 'Movies', excluded: false },
  { id: 'e-63', number: 63, name: 'FROZEN', icon: '❄️', category: 'Movies', excluded: false },
  { id: 'e-64', number: 64, name: 'RATATOUILLE', icon: '👨‍🍳', category: 'Movies', excluded: false },
  { id: 'e-65', number: 65, name: 'MADAGASCAR', icon: '🦁', category: 'Movies', excluded: false },
  { id: 'e-66', number: 66, name: 'AQUAMAN', icon: '🔱', category: 'Heroes', excluded: false },
  { id: 'e-67', number: 67, name: 'KUNGFU PANDA', icon: '🥋', category: 'Movies', excluded: false },
  { id: 'e-68', number: 68, name: 'DESPICABLE ME', icon: '🍌', category: 'Movies', excluded: false },
  { id: 'e-69', number: 69, name: 'THE CONJURING', icon: '🕯️', category: 'Movies', excluded: false },
  { id: 'e-70', number: 70, name: 'ANABELLE', icon: '🪆', category: 'Movies', excluded: false },
  { id: 'e-71', number: 71, name: 'CRAZY RICH ASIANS', icon: '💎', category: 'Movies', excluded: false },
  { id: 'e-72', number: 72, name: 'THE NUN', icon: '🌑', category: 'Movies', excluded: false },
  { id: 'e-73', number: 73, name: 'STAR WARS', icon: '🌌', category: 'Movies', excluded: false },

  // 74 - 83: Heroes & Icons
  { id: 'e-74', number: 74, name: 'SPIDERMAN', icon: '🕷️', category: 'Heroes', excluded: false },
  { id: 'e-75', number: 75, name: 'BATMAN', icon: '🦇', category: 'Heroes', excluded: false },
  { id: 'e-76', number: 76, name: 'CAPTAIN AMERICA', icon: '🇺🇸', category: 'Heroes', excluded: false },
  { id: 'e-77', number: 77, name: 'WONDER WOMEN', icon: '⭐', category: 'Heroes', excluded: false },
  { id: 'e-78', number: 78, name: 'VENOM', icon: '🖤', category: 'Heroes', excluded: false },
  { id: 'e-79', number: 79, name: 'SPONGEBOB', icon: '🧽', category: 'Cartoons', excluded: false },
  { id: 'e-80', number: 80, name: 'ANTMAN', icon: '🐜', category: 'Heroes', excluded: false },
  { id: 'e-81', number: 81, name: 'IRONMAN', icon: '🦾', category: 'Heroes', excluded: false },
  { id: 'e-82', number: 82, name: 'DEADPOOL', icon: '⚔️', category: 'Heroes', excluded: false },
  { id: 'e-83', number: 83, name: 'BLACK PANTHER', icon: '🐆', category: 'Heroes', excluded: false },

  // 84 - 109: Disney, Local & Classic Cartoons
  { id: 'e-84', number: 84, name: 'ALADDIN', icon: '🪔', category: 'Cartoons', excluded: false },
  { id: 'e-85', number: 85, name: 'MOANA', icon: '🌺', category: 'Cartoons', excluded: false },
  { id: 'e-86', number: 86, name: 'LILO & STITCH', icon: '🌴', category: 'Cartoons', excluded: false },
  { id: 'e-87', number: 87, name: 'BOBOI BOY', icon: '⚡', category: 'Cartoons', excluded: false },
  { id: 'e-88', number: 88, name: 'EJEN ALI', icon: '🕵️', category: 'Cartoons', excluded: false },
  { id: 'e-89', number: 89, name: 'DIDI & FRIEND', icon: '🐥', category: 'Cartoons', excluded: false },
  { id: 'e-90', number: 90, name: 'OMAR DAN HANA', icon: '🌙', category: 'Cartoons', excluded: false },
  { id: 'e-91', number: 91, name: 'ANAK-ANAK SIDEK', icon: '🏸', category: 'Cartoons', excluded: false },
  { id: 'e-92', number: 92, name: 'MICHAMATO', icon: '🔨', category: 'Cartoons', excluded: false },
  { id: 'e-93', number: 93, name: 'PAPA PIPI', icon: '☕', category: 'Cartoons', excluded: false },
  { id: 'e-94', number: 94, name: 'DORAEMON', icon: '🔔', category: 'Cartoons', excluded: false },
  { id: 'e-95', number: 95, name: 'SHIN CHAN', icon: '🖍️', category: 'Cartoons', excluded: false },
  { id: 'e-96', number: 96, name: 'DETECTIVE CONAN', icon: '🔍', category: 'Cartoons', excluded: false },
  { id: 'e-97', number: 97, name: 'BEYBLADE', icon: '🌀', category: 'Cartoons', excluded: false },
  { id: 'e-98', number: 98, name: 'DIGIMON', icon: '👾', category: 'Cartoons', excluded: false },
  { id: 'e-99', number: 99, name: 'HANGEMARU', icon: '🍙', category: 'Cartoons', excluded: false },
  { id: 'e-100', number: 100, name: 'TOM & JERRY', icon: '🧀', category: 'Cartoons', excluded: false },
  { id: 'e-101', number: 101, name: 'THE POWER PUFF GIRL', icon: '💖', category: 'Cartoons', excluded: false },
  { id: 'e-102', number: 102, name: 'OGGY & COCKROACHES', icon: '🪳', category: 'Cartoons', excluded: false },
  { id: 'e-103', number: 103, name: 'SHAUN THE SHEEP', icon: '🐑', category: 'Cartoons', excluded: false },
  { id: 'e-104', number: 104, name: 'PINGU', icon: '🐧', category: 'Cartoons', excluded: false },
  { id: 'e-105', number: 105, name: 'ROBOCAR POLI', icon: '🚓', category: 'Cartoons', excluded: false },
  { id: 'e-106', number: 106, name: 'TELETABBIES', icon: '📺', category: 'Cartoons', excluded: false },
  { id: 'e-107', number: 107, name: 'BOB THE BUILDER', icon: '👷', category: 'Cartoons', excluded: false },
  { id: 'e-108', number: 108, name: 'MR. BEAN', icon: '🧸', category: 'Cartoons', excluded: false },
  { id: 'e-109', number: 109, name: 'BEN 10', icon: '⌚', category: 'Cartoons', excluded: false },

  // 110 - 117: Rare & Deep Sea Creatures
  { id: 'e-110', number: 110, name: 'RED PANDA', icon: '🍁', category: 'Animals', excluded: false },
  { id: 'e-111', number: 111, name: 'LEOPARD GECKO', icon: '🐸', category: 'Animals', excluded: false },
  { id: 'e-112', number: 112, name: 'VAMPIRE SQUID', icon: '🦑', category: 'Deep Sea', excluded: false },
  { id: 'e-113', number: 113, name: 'GOBLIN EEL', icon: '🐍', category: 'Deep Sea', excluded: false },
  { id: 'e-114', number: 114, name: 'SEAANGEL', icon: '🪽', category: 'Deep Sea', excluded: false },
  { id: 'e-115', number: 115, name: 'YETI CRAB', icon: '🦀', category: 'Deep Sea', excluded: false },
  { id: 'e-116', number: 116, name: 'COCONUT CRAB', icon: '🥥', category: 'Deep Sea', excluded: false },
  { id: 'e-117', number: 117, name: 'SNAILS', icon: '🐌', category: 'Animals', excluded: false },

  // 118 - 124: Luxury Fashion Houses
  { id: 'e-118', number: 118, name: 'DIOR', icon: '💄', category: 'Luxury', excluded: false },
  { id: 'e-119', number: 119, name: 'GUCCI', icon: '🕶️', category: 'Luxury', excluded: false },
  { id: 'e-120', number: 120, name: 'PRADA', icon: '👠', category: 'Luxury', excluded: false },
  { id: 'e-121', number: 121, name: 'LOUIS VUITTON', icon: '👜', category: 'Luxury', excluded: false },
  { id: 'e-122', number: 122, name: 'VALENTINO', icon: '🌹', category: 'Luxury', excluded: false },
  { id: 'e-123', number: 123, name: 'VERSACE', icon: '👑', category: 'Luxury', excluded: false },
  { id: 'e-124', number: 124, name: 'BURBERRY', icon: '🧥', category: 'Luxury', excluded: false },

  // 125 - 130: Luxury & Performance Cars
  { id: 'e-125', number: 125, name: 'BENTLEY', icon: '🚘', category: 'Cars', excluded: false },
  { id: 'e-126', number: 126, name: 'FERRARI', icon: '🏎️', category: 'Cars', excluded: false },
  { id: 'e-127', number: 127, name: 'LAMBORGHINI', icon: '🐂', category: 'Cars', excluded: false },
  { id: 'e-128', number: 128, name: 'PORSCHE', icon: '🏁', category: 'Cars', excluded: false },
  { id: 'e-129', number: 129, name: 'TESLA', icon: '🔋', category: 'Cars', excluded: false },
  { id: 'e-130', number: 130, name: 'RANGE ROVERS', icon: '🚙', category: 'Cars', excluded: false },
];

export const ICON_PICKER_OPTIONS: string[] = [
  '⭐', '🎯', '🏆', '🎭', '🔥', '⚡', '💎', '👑',
  '🐱', '🐰', '🐼', '🦁', '🐯', '🐺', '🦊', '🐻',
  '🐬', '🦈', '🐙', '🦅', '🦋', '🦖', '🐉', '🦄',
  '🚀', '🏎️', '🏍️', '✈️', '⚽', '🏀', '🎮', '🎸',
  '🍕', '☕', '🍦', '🍩', '🌹', '🌙', '❄️', '🌈',
  '👜', '🕶️', '🎩', '🛡️', '⚔️', '🎲', '🧭', '🤖',
];

const KEYWORD_ICONS: Array<[RegExp, string, EntryCategory]> = [
  [/cat|kucing|meow|tiger|harimau|lion|singa/i, '🐯', 'Animals'],
  [/dog|anjing|wolf|serigala/i, '🐺', 'Animals'],
  [/rabbit|arnab|bunny/i, '🐰', 'Animals'],
  [/bird|burung|eagle|helang|owl|hantu/i, '🦅', 'Animals'],
  [/fish|ikan|shark|jerung|salmon/i, '🐟', 'Deep Sea'],
  [/octo|sotong|squid|crab|ketam/i, '🐙', 'Deep Sea'],
  [/dino|saur|rex|raptor/i, '🦖', 'Dinosaurs'],
  [/dragon|naga/i, '🐉', 'Movies'],
  [/hero|super|man|woman|captain|thor|hulk|flash/i, '🦸', 'Heroes'],
  [/car|kereta|benz|bmw|audi|ferrari|toyota|honda|civic|mazda|ford|mustang|bugatti|mclaren|aston|rolls|royce|maybach|nissan|gtr|supra|lexus|volvo/i, '🏎️', 'Cars'],
  [/chanel|hermes|fendi|celine|balenciaga|givenchy|cartier|rolex|omega|tiffany|ysl|saint laurent|bottega|loewe|coach|mk|armani|dolce|bvlgari/i, '💎', 'Luxury'],
  [/star|space|galaxy|moon|planet|sun|cosmos/i, '🚀', 'Movies'],
  [/flower|bunga|rose|lily|orchid|sakura|lotus|tulip/i, '🌸', 'Custom'],
  [/food|nasi|pizza|burger|sushi|cake|coffee|kopi|tea|teh|chocolate/i, '🍽️', 'Custom'],
  [/music|song|rock|jazz|piano|guitar/i, '🎵', 'Custom'],
  [/sport|ball|bola|tennis|badminton|golf/i, '🏆', 'Custom'],
  [/magic|wizard|witch|spell|fairy/i, '🪄', 'Movies'],
  [/ghost|horror|dark|shadow|zombie|vampire/i, '👻', 'Movies'],
];

const FALLBACK_ICONS = ['🎯', '⭐', '🎲', '🎪', '🎭', '🎨', '🧩', '🪁', '🎈', '🎊', '🎖️', '🏅', '🔮', '🌟', '💫', '🧭'];

export function suggestIconAndCategory(name: string, seedIndex = 0): { icon: string; category: EntryCategory } {
  for (const [pattern, icon, category] of KEYWORD_ICONS) {
    if (pattern.test(name)) {
      return { icon, category };
    }
  }
  return {
    icon: FALLBACK_ICONS[seedIndex % FALLBACK_ICONS.length],
    category: 'Custom',
  };
}

/**
 * Parses pasted lists from spreadsheets, markdown tables, numbered lines ("131. NAME"),
 * or comma-separated strings while safely skipping blank numbered rows and separators.
 */
export function parseBulkEntries(raw: string): Array<{ name: string; icon: string; category: EntryCategory }> {
  const tokens = raw
    .replace(/\|/g, '\n')
    .replace(/\t/g, '\n')
    .split(/\r?\n|,(?=\s*(?:\d+[.)]\s+)?[A-Za-z])/);

  const results: Array<{ name: string; icon: string; category: EntryCategory }> = [];
  const seen = new Set<string>();

  for (const rawToken of tokens) {
    let cleaned = rawToken.trim();
    if (!cleaned) continue;
    // Skip markdown table divider lines like ------ or ---
    if (/^[-:\s]+$/.test(cleaned)) continue;
    // Remove leading numbering such as "131.", "131)", "#131", "131 -"
    cleaned = cleaned.replace(/^#?\d+\s*[.):\-–]\s*/, '').trim();
    // Skip lines that were solely a number like "131"
    if (/^\d+$/.test(cleaned)) continue;
    // Strip wrapping quotes
    cleaned = cleaned.replace(/^["']|["']$/g, '').trim();
    if (!cleaned) continue;

    const normalized = cleaned.toUpperCase();
    const dedupeKey = normalized;
    if (seen.has(dedupeKey)) continue;
    seen.add(dedupeKey);

    const suggestion = suggestIconAndCategory(normalized, results.length);
    results.push({
      name: normalized,
      icon: suggestion.icon,
      category: suggestion.category,
    });
  }

  return results;
}
