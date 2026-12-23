"""Turn a food name in English, Filipino or Taglish into words that can be compared."""

import re
import unicodedata
from functools import lru_cache

# Several words that act as one, so "corned beef" is never read as "beef".
PHRASES = {
    "hot dog": "hotdog", "pan de sal": "pandesal", "kare kare": "karekare", "halo halo": "halohalo",
    "chop suey": "chopsuey", "ice cream": "icecream", "corned beef": "cornedbeef", "corn beef": "cornedbeef",
    "corned beaf": "cornedbeef", "soft drink": "softdrink", "soft drinks": "softdrink", "milk tea": "milktea",
    "french fries": "fries", "french fry": "fries", "sweet potato": "kamote", "sweet potatoes": "kamote",
    "bitter melon": "ampalaya", "bitter gourd": "ampalaya", "soy sauce": "toyo", "fish sauce": "patis",
    "pork chop": "porkchop", "pork chops": "porkchop", "coconut milk": "gata", "peanut butter": "peanutbutter",
    "bok choy": "pechay", "rice cake": "ricecake", "rice noodles": "ricenoodle", "rice noodle": "ricenoodle",
    "egg roll": "eggroll", "liver spread": "liverspread", "oyster sauce": "oystersauce", "tomato sauce":
    "tomatosauce", "hash brown": "hashbrown", "hash browns": "hashbrown", "corn flakes": "cornflakes",
    "ice candy": "icecandy", "banana cue": "bananacue", "banana q": "bananacue", "fish ball": "fishball",
    "fish balls": "fishball", "milk shake": "milkshake", "milk chocolate": "chocolatebar", "fruit cocktail": "fruitcocktail", "cheese burger": "cheeseburger",
}
# Words with the same meaning. The last one on each line is the one we keep.
SAME = """
chicken manok
pork baboy
beef baka
goat kambing
fish isdang isda
egg eggs itlog
rice kanin
shrimp shrimps prawn prawns hipon
squid pusit
milkfish bangus
vegetable vegetables veggie veggies gulay
fried piniritong pinirito pritong pinritong prito
grilled inihaw ihaw
nilagang nilaga
steamed pinasingawan steam
sauteed stirfried gisadong gisado guisado guisadong gisa ginisang ginisa
adobong adobado adobo
tinolang tinola
sinigang
ginataang ginataan
omelet omelette omelets tortang torta
lumpiang lumpia
pansit pancit
kalderetang calderetang caldereta kaldereta
munggong monggong monggo mongo munggo
afritadang apritada afritada
menudong menudo
mechadong mitsado mechado
paksiw
lechong litsong litson letson lechon
banana bananas saging
eggplant eggplants talong
mango mangoes mangga manggang
milk gatas
coffee kape kapeng
bread tinapay
sugar asukal
tofu tokwa
liver atay
squash kalabasa
cabbage repolyo
tomato tomatoes kamatis
onion onions sibuyas
potato potatoes patatas
corn mais
peanut peanuts mani
camote kamote
sardine sardines sardinas
crab crabs alimango
longanisa longanissa longganisa
barbeque bbq barbecue
fresh sariwang sariwa
pineapple pinya
watermelon pakwan
papaya papayang
garlic bawang
vinegar suka
water tubig
salad ensalada ensaladang
special espesyal
"""
FILLER = """
a an the of and with w n in on at na ng nang ang mga sa ni si may ko yung po lang my some
cooked plain homemade delicious yummy masarap sarap leftover lutong bahay konting kaunting extra
"""
NUMBER_WORDS = {word: value for value, line in {
    0.5: "kalahating kalahati half", 1: "isang isa one", 2: "dalawang dalawa two", 3: "tatlong tatlo three",
    4: "apat four", 5: "limang lima five", 6: "anim six", 7: "pitong pito seven", 8: "walong walo eight",
    9: "siyam nine", 10: "sampung sampu ten",
}.items() for word in line.split()}
UNITS = """
cups cup tasang tasa pieces piece pcs pc piraso pirasong plates plate plato platong bowls bowl mangkok
mangkong servings serving orders order slices slice hiwa hiwang takal baso basong glass glasses kutsara
kutsarang tbsp tablespoon tablespoons kutsarita kutsaritang teaspoon teaspoons tsp platito
platitong grams gram g kg ml packs pack sticks stick cans can lata latang bote boteng
"""
STOP = set(FILLER.split())

_number = rf"(?:\d+(?: \d+)?|{'|'.join(NUMBER_WORDS)})"
_unit = rf"(?:{'|'.join(UNITS.split())})"
_amount = re.compile(
    rf"\b{_number} ?{_unit}\b|^(?:\d{{1,2}}(?: \d{{1,2}})?|{'|'.join(NUMBER_WORDS)}) (?!in\b|percent\b)"
)
_phrases = re.compile(rf"\b(?:{'|'.join(sorted(PHRASES, key=len, reverse=True))})\b")
_same = {word: line.split()[-1] for line in SAME.strip().splitlines() for word in line.split()}


@lru_cache(20_000)
def plain(text: str) -> str:
    """Lower case letters and numbers with single spaces."""
    text = unicodedata.normalize("NFKD", text).encode("ascii", "ignore").decode().lower()
    text = text.replace("&", " and ").replace("%", " percent ").replace("'", "")
    return re.sub(r"[^a-z0-9]+", " ", text).strip()


def no_amount(text: str) -> str:
    """The plain text without "1 cup" or "dalawang", unless nothing else is left."""
    p = plain(text)
    return " ".join((_amount.sub(" ", p).strip() or p).split())


def raw_words(text: str) -> list[str]:
    """Words left after amounts, joining phrases and dropping filler."""
    p = _phrases.sub(lambda m: PHRASES[m.group()], no_amount(text))
    return [w for w in p.split() if w not in STOP]


def same(word: str) -> str:
    """The one spelling we use for words that mean the same."""
    if word in _same:
        return _same[word]
    if len(word) > 4 and word.endswith("s") and not word.endswith("ss"):
        one = word[:-1]
        return _same.get(one, one)
    return word


@lru_cache(20_000)
def words(text: str) -> frozenset[str]:
    return frozenset(same(w) for w in raw_words(text))


def key(text: str) -> str:
    """Two names with the same key mean the same food, whatever the word order or language."""
    return " ".join(sorted(words(text)))


def known_words() -> set[str]:
    return set(_same) | STOP
