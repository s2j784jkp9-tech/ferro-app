import { amountOf, closest, dbFood, farApart, searchDb, usualServe, wordsOf, type DbFood } from './ausnut';
import type { Item } from './types';

// Everyday names for AUSNUT foods: name | AUSNUT key | usual serve in grams | what that serve is
const LIST = `
Chicken breast, cooked|F002592|150|1 breast
Chicken thigh, skinless, cooked|F002804|130|2 small thighs
Turkey breast, cooked|F009306|120|1 serve
Beef mince, regular, cooked|F000637|150|1 serve
Rump steak, cooked|F000855|200|1 steak
Scotch fillet, cooked|F000872|200|1 steak
Lamb chop, cooked|F004878|100|1 chop
Pork loin, cooked|F010361|150|1 serve
Bacon, cooked|F000227|30|2 rashers
Ham, sliced|F004299|40|2 slices
Kangaroo steak, cooked|F010269|150|1 steak
Sausage, beef, cooked|F008106|75|1 sausage
Salmon, cooked|F007834|150|1 fillet
Barramundi, cooked|F000385|150|1 fillet
White fish, cooked|F003948|150|1 fillet
Tuna, canned in water|F009300|95|1 small tin
Tuna, canned in oil, drained|F009299|95|1 small tin
Prawns, cooked|F007443|100|8 prawns
Egg, whole|F003721|50|1 large egg
Egg white|F003705|33|1 egg white
Tofu, firm|F009176|100|1 serve
Whey protein powder|F007493|30|1 scoop
Protein bar|F010444|60|1 bar
Milk, full cream|F005634|250|1 glass
Milk, light|F005614|250|1 glass
Milk, skim|F005637|250|1 glass
Soy milk|F008717|250|1 glass
Almond milk, unsweetened|F009826|250|1 glass
Oat milk|F009979|250|1 glass
Greek yoghurt, plain|F009655|170|1 small tub
Greek yoghurt, no fat|F009688|170|1 small tub
Fruit yoghurt|F009921|170|1 small tub
High protein yoghurt|F009957|160|1 tub
Cheddar cheese|F002414|20|1 slice
Mozzarella|F002472|30|1 handful, grated
Feta|F002452|30|1 serve
Cottage cheese, low fat|F002438|100|1/2 cup
White rice, cooked|F007661|180|1 cup
Brown rice, cooked|F007641|180|1 cup
Fried rice|F007666|250|1 bowl
Pasta, cooked|F006456|200|1 bowl
Noodles, egg, cooked|F006044|200|1 bowl
Quinoa, cooked|F007596|180|1 cup
Couscous, cooked|F003235|160|1 cup
Potato, boiled|F007353|150|1 medium
Potato, mashed with butter|F007335|200|1 cup
Sweet potato, baked|F009033|150|1 medium
Hot chips|F007236|150|1 small serve
White bread|F001463|35|1 slice
Wholemeal bread|F001553|38|1 slice
Wrap, plain|F001415|60|1 wrap
Bread roll|F001353|60|1 roll
Bagel|F000233|95|1 bagel
Croissant|F003305|60|1 croissant
Rolled oats, dry|F006143|40|1/2 cup
Porridge made with water|F007164|250|1 bowl
Weet-Bix|F001844|33|2 biscuits
Muesli, toasted|F010953|50|1/2 cup
Granola|F009807|50|1/2 cup
Corn flakes|F001699|35|1 bowl
Banana|F000262|120|1 medium
Apple|F000114|150|1 medium
Orange|F006277|150|1 medium
Mandarin|F005293|75|1 mandarin
Mango|F005299|200|1 mango
Strawberries|F008952|150|1 punnet cup
Blueberries|F001290|75|1/2 cup
Grapes|F004258|100|1 handful
Watermelon|F005520|200|1 slice
Pineapple|F006702|150|1 cup
Pear|F006611|170|1 medium
Kiwifruit|F004816|75|1 kiwifruit
Avocado|F000162|70|1/2 medium
Broccoli, cooked|F001900|100|1 cup
Carrot|F002276|70|1 medium
Green beans, cooked|F000430|100|1 serve
Peas, cooked|F006538|80|1/2 cup
Corn kernels|F003220|80|1/2 cup
Spinach|F008749|30|1 handful
Tomato|F009193|120|1 medium
Cucumber|F003323|100|1/3 cucumber
Capsicum|F002247|120|1 medium
Mushrooms|F005946|80|1 cup
Onion|F006238|100|1 medium
Pumpkin, roasted|F007553|150|1 cup
Garden salad, no dressing|F007779|100|1 bowl
Coleslaw|F007742|100|1/2 cup
Chickpeas, canned|F002880|120|1/2 tin
Lentils, cooked|F005177|150|1 cup
Black beans, cooked|F010188|120|1/2 tin
Baked beans|F000243|200|1 small tin
Hummus|F003539|40|2 tablespoons
Peanut butter|F006577|20|1 tablespoon
Almonds|F006081|30|1 handful
Cashews|F006092|30|1 handful
Mixed nuts|F005757|30|1 handful
Chia seeds|F008209|12|1 tablespoon
Olive oil|F006177|14|1 tablespoon
Butter|F001973|10|2 teaspoons
Margarine|F005323|10|2 teaspoons
Mayonnaise|F005441|15|1 tablespoon
Tomato sauce|F008083|15|1 tablespoon
Barbecue sauce|F007987|15|1 tablespoon
Soy sauce|F008065|15|1 tablespoon
Sweet chilli sauce|F008071|20|1 tablespoon
Honey|F004380|20|1 tablespoon
Jam|F004600|20|1 tablespoon
Vegemite|F008785|5|1 teaspoon
Sugar|F008976|4|1 teaspoon
Milk chocolate|F002929|25|1 row
Dark chocolate|F002921|25|1 row
Potato crisps|F007193|45|1 packet
Popcorn, plain|F006843|20|3 cups
Rice crackers|F001152|25|10 crackers
Muesli bar|F000333|35|1 bar
Ice cream, vanilla|F004508|70|1 scoop
Tim Tam|F001234|18|1 biscuit
Banana bread|F001374|90|1 slice
Blueberry muffin|F005877|110|1 muffin
Pizza, cheese|F006732|105|1 slice
Beef burger with cheese|F004332|220|1 burger
Meat pie|F006665|175|1 pie
Sausage roll|F008098|130|1 roll
Sushi roll, tuna|F009013|110|1 hand roll
Chicken schnitzel, cooked|F009790|200|1 schnitzel
Flat white, full cream|F009796|220|1 regular
Cappuccino, full cream|F009796|220|1 regular
Latte, skim|F003050|300|1 large
Long black|F003065|220|1 cup
Orange juice|F004739|250|1 glass
Cola|F008402|375|1 can
Sports drink|F008771|600|1 bottle
Beer, full strength|F000994|375|1 can
Wine, red|F009571|150|1 glass
Wine, white|F009588|150|1 glass`;

/** A food to add, with the serve to start from. `name` is the everyday name when there is one. */
export type Choice = { name: string; food: DbFood; grams: number; serve: string };
type Common = { name: string; id: string; grams: number; serve: string };
const COMMON: Common[] = LIST.trim().split('\n').map((line) => { const [name, id, grams, serve] = line.split('|'); return { name, id, grams: Number(grams), serve }; });
const choice = (c: Common): Choice => ({ name: c.name, food: dbFood(c.id)!, grams: c.grams, serve: c.serve });

export const searchNames = <T extends { name: string }>(list: T[], q: string): T[] => {
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  return list.filter((f) => words.every((w) => f.name.toLowerCase().includes(w))).sort((a, b) => +!a.name.toLowerCase().startsWith(words[0] ?? '') - +!b.name.toLowerCase().startsWith(words[0] ?? ''));
};

/** Everyday names with a word starting with each word typed. "weetbix" finds Weet-Bix too. */
const everydayNames = (q: string) => {
  const words = q.toLowerCase().split(/\s+/).filter(Boolean), run = words.join('').replace(/[^a-z0-9]/g, '');
  return COMMON.filter((c) => { const n = c.name.toLowerCase(), parts = n.split(/[^a-z0-9]+/); return words.every((w) => parts.some((p) => p.startsWith(w))) || (run.length > 3 && n.replace(/[^a-z0-9]/g, '').startsWith(run)); });
};

/** Everyday names first, then the rest of the database. */
export function searchFoods(q: string, most = 40): Choice[] {
  const top = everydayNames(q).slice(0, q.trim() ? 8 : 25).map(choice), have = new Set(top.map((c) => c.food.id));
  const rest = searchDb(q, most).filter((f) => !have.has(f.id)).map((food) => { const s = usualServe(food); return { name: food.name, food, grams: s.grams, serve: s.label }; });
  return [...top, ...rest].slice(0, most);
}

/** The everyday food with this name, or with this name before its first comma, so "Brown rice" is "Brown rice, cooked". */
const everyday = (name: string) => {
  const n = name.trim().toLowerCase(), plain = wordsOf(n).join(' ');
  const c = COMMON.find((x) => x.name.toLowerCase() === n) ?? COMMON.find((x) => wordsOf(x.name.split(',')[0]).join(' ') === plain);
  return c ? dbFood(c.id) : null;
};
/** Closest foods to something that was eaten: meat, fish and eggs count as cooked unless the name says raw. */
function eaten(name: string, most: number) {
  const list = closest(name, most), top = list[0]?.food;
  return top && /\braw\b/.test(top.name) && top.protein > 10 && top.carbs < 2 && !/\braw\b/i.test(name) ? closest(`${name} cooked grilled`, most) : list;
}
/** Database foods that could be this one, best first. */
export function likely(name: string, most = 5): DbFood[] {
  const known = everyday(name), rest = eaten(name, most).filter((x) => x.score > 0.5).map((x) => x.food).filter((f) => f.id !== known?.id);
  return (known ? [known, ...rest] : rest).slice(0, most);
}
/** One match good enough to suggest for a food logged before, or null. */
export function suggest(x: Item): DbFood | null {
  const known = everyday(x.name);
  if (known) return known;
  const top = eaten(x.name, 1)[0];
  return top && top.score >= 0.8 && wordsOf(x.name).length > 1 && !farApart(x, top.food) ? top.food : null;
}

/** Logged before the database was added, so it has not been matched or kept on purpose. */
export const isOld = (x: Item) => x.ref == null && !!x.grams;
/** The old numbers, kept on purpose. It is not asked about again. */
export const keepOld = (x: Item): Item => (isOld(x) ? { ...x, ref: 'own' } : x);
export const useDb = (x: Item, f: DbFood | null): Item => (f && x.grams ? amountOf(f, x.grams, x.name) : keepOld(x));
