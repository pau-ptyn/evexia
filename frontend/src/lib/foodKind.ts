import type { FoodKind } from '../art'

/** Picks a drawing for a food name. The first line that fits wins, so clear dish names come before single words. */
const RULES: [FoodKind, RegExp][] = [
  ['drink', /\b(juice|coffee|latte|mocha|frappe|tea|cola|soda|beer|wine|gin|rum|vodka|whiskey|brandy|soju|water|milk|smoothie|shake|milkshake|drink|lemonade|chocolate milk|hot chocolate|gulaman|beer)$|\b(juice|milk tea|yogurt drink|sports drink|energy drink|buko juice)\b/],
  ['dessert', /ice cream|cake|flan|halo-halo|yelo|pudding|custard|cookie|biscuit|chocolate|candy|sundae|brownie|muffin(?! with)|doughnut|churros|puff|polvoron|yema|pastillas|halaya|maja|biko|bibingka|puto|kutsinta|suman|sapin|turon|cue$|maruya|taho|pandan|buko salad|buko pie|bilo-bilo|sherbet|ice pop|gelatin|brittle|marshmallow|jam|honey|syrup|frozen yogurt|hopia|sweet roll/],
  ['soup', /soup|sinigang|tinola|nilaga|bulalo|pochero|mami|batchoy|lomi|sopas|lugaw|congee|arroz caldo|broth|champorado|oatmeal|ramen|pares|munggo/],
  ['noodles', /noodle|pancit|spaghetti|pasta|macaroni|carbonara|lasagna|bihon|canton|palabok|sotanghon|pad thai|lo mein|tteokbokki/],
  ['bread', /bread|pandesal|sandwich|burger|bun|roll\b|croissant|bagel|toast|pancake|waffle|pizza|taco|burrito|tortilla|siopao|empanada|turnover|cracker|mcmuffin|big mac|corn dog|muffin/],
  ['egg', /\begg\b|omelette|torta|balut|kwek-kwek/],
  ['fish', /fish|tilapia|bangus|milkfish|tuna|salmon|mackerel|sardine|tanigue|snapper|grouper|pompano|mullet|anchov|shrimp|hipon|squid|pusit|crab|mussel|clam|oyster|octopus|lobster|isda|escabeche|herring|sushi|catfish|maki/],
  ['chicken', /chicken(?! adobo)|manok|duck|turkey|inasal/],
  ['meat', /adobo|pork|beef|baboy|baka|kambing|goat|lechon|sisig|menudo|mechado|kaldereta|kare-kare|bistek|humba|igado|dinuguan|bopis|tapa|tocino|longganisa|embutido|shanghai|siomai|giniling|crispy pata|ham\b|bacon|sausage|hot dog|spam|steak|meat|bicol express|chicharon|liver|oxtail|tripe|dumpling/],
  ['rice', /rice|kanin|silog|sinangag|bibimbap/],
  ['fruit', /banana|mango|papaya|pineapple|melon|apple|orange|tangerine|grape|guava|jackfruit|durian|rambutan|lychee|longan|soursop|sapodilla|mangosteen|dragon fruit|avocado|pear|berr|kiwi|cherr|starfruit|pomelo|lime|lemon|fruit|raisin|coconut meat/],
  ['vegetables', /vegetable|salad|gourd|eggplant|talong|okra|spinach|leaves|pechay|cabbage|bean|squash|chayote|broccoli|cauliflower|bamboo|sprout|mushroom|pea|pepper|taro|cassava|potato|yam|corn|carrot|tomato|cucumber|onion|lettuce|radish|kimchi|coleslaw|pinakbet|laing|chopsuey|kalabasa|langka|ampalaya|sayote|repolyo|upo|atchara|lumpia|tofu|sitaw|kangkong/],
]

export const foodKind = (name: string): FoodKind => {
  const plain = name.toLowerCase()
  return RULES.find(([, words]) => words.test(plain))?.[0] ?? 'other'
}
