"""Amounts the user typed, such as "2 tasang kanin", and what they weigh in our own portion list.

The AI only guesses what a cup or a piece weighs. Our table knows it, so it is used when the text is clear.
Anything unclear is left out here, and the AI's range stays.
"""

import re
from collections.abc import Callable, Iterable
from dataclasses import dataclass

from app.foods.text import NUMBER_WORDS, STOP, no_amount, plain, raw_words, same

UNITS = {word: unit for unit, line in {
    "cup": "cup cups tasa tasang", "piece": "piece pieces pc pcs piraso pirasong",
    "tablespoon": "tablespoon tablespoons tbsp tbsps kutsara kutsarang",
    "teaspoon": "teaspoon teaspoons tsp tsps kutsarita kutsaritang",
    "bowl": "bowl bowls mangkok mangkong", "glass": "glass glasses baso basong",
    "plate": "plate plates plato platong", "serving": "serving servings", "order": "order orders",
    "slice": "slice slices hiwa hiwang", "stick": "stick sticks tuhog", "can": "can cans lata latang",
    "bottle": "bottle bottles bote boteng", "pack": "pack packs pakete paketeng", "scoop": "scoop scoops",
    # Known as units, so "2 platito" is never read as 2 pieces, but we have no weight for them.
    "platito": "platito platitong saucer", "takal": "takal", "other": "ml l liter liters litro oz lb lbs",
}.items() for word in line.split()}
GRAMS = {word: grams for grams, line in {
    1: "g gram grams gramo gramong grm", 1000: "kg kgs kilo kilos kilong kilogram kilograms",
}.items() for word in line.split()}
SIZES = {word: size for size, line in {
    "small": "small maliit maliliit", "medium": "medium katamtaman katamtamang regular",
    "large": "large big malaki malalaki malaking malalaking",
}.items() for word in line.split()}
# A label with one of these is not one whole piece of the food.
PARTS = set("""slice cup serving oz fl fillet strip spear package pack packet pouch bowl glass drink container bag
box tablespoon tbsp teaspoon tsp bottle can plate order handful size miniature mini bite cocktail extra unit scoop
tiny jumbo inch chunk ring sleeve""".split())  # noqa: SIM905
WHOLE = set("whole egg fruit stick burger sandwich cone bun".split())  # noqa: SIM905

_words = "|".join(sorted(NUMBER_WORDS, key=len, reverse=True))
_number = rf"\d+ \d+/\d+|\d+/\d+|\d+(?:\.\d+)?|(?:{_words}|an|a)\b"
_unit = "|".join(sorted([*UNITS, *GRAMS], key=len, reverse=True))
_size = "|".join(sorted(SIZES, key=len, reverse=True))
_link = r"(?:(?:na|ng|of)\s+)?"
_amount = re.compile(
    rf"(?<![\w./-])(?:x\s?)?(?P<n>{_number})(?:x\b)?\s*{_link}(?:(?P<size>{_size})\b\s*)?{_link}(?:(?P<unit>{_unit})\b)?")
_half = r"(?:(?:a|one) )?(?:half|kalahati(?:ng)?|1/2)\b"
_and_half = re.compile(rf"\b(?P<n>\d+|{_words})(?P<unit> (?:{_unit}))? ?(?:and |at |& ?)(?:{_half})")
_parts = re.compile(r"[,;:\n+]|\.(?!\d)|\bplus\b")
_smaller = re.compile(r"&|\bw/|\b(?:and|at|tsaka|saka|tapos|pati|then|with|w|may|sa)\b")
_begins = re.compile(r"^\W*(?:kumain|uminom|kinain|ako|ko|ng|i|ate|had|drank|just|kanina)\b\s*")
_label = re.compile(r"(\d+/\d+|\d*\.?\d+) (.+)")


@dataclass(frozen=True)
class Amount:
    count: float
    unit: str | None = None
    size: str | None = None
    grams: float | None = None  # typed as a weight


def _value(text: str) -> float:
    if text in NUMBER_WORDS:
        return NUMBER_WORDS[text]
    if text in ("a", "an"):
        return 1
    total = 0.0
    for part in text.split():
        top, _, below = part.partition("/")
        total += float(top) / (float(below) or 1) if below else float(top)
    return total


def _tidy(text: str) -> str:
    text = re.sub(r"['’]t(?= kalahati)", " at", text.lower())  # isa't kalahati, tasa't kalahati
    for sign, words in (("½", " 1/2 "), ("¼", " 1/4 "), ("¾", " 3/4 "), ("'", ""), ("’", ""), ("(", " "), (")", " ")):
        text = text.replace(sign, words)
    text = re.sub(r"(?<=\d),(?=\d{3}\b)", "", text)
    text = re.sub(r"[ \t]+", " ", text)
    return _and_half.sub(
        lambda m: f"{_value(m['n']) + 0.5}{m['unit'] or ''} ", text)


def _read(part: str, known: Callable[[str], int | None]) -> tuple[int, Amount] | None:
    """The food and the amount in a part with exactly one of each."""
    while (shorter := _begins.sub("", part)) != part:
        part = shorter
    for m in _amount.finditer(part):
        rest = f"{part[:m.start()]} {part[m.end():]}"
        if (food := known(rest)) is None:
            continue
        if no_amount(rest) != plain(rest):  # a second amount, as in "2-3 pcs" or "2 pcs 100g"
            return None
        n, unit = _value(m["n"]), m["unit"]
        if n <= 0:
            return None
        if unit in GRAMS:
            return food, Amount(n, grams=n * GRAMS[unit])
        if UNITS.get(unit) == "other":
            return None
        return food, Amount(n, UNITS.get(unit), SIZES.get(m["size"]))
    return None


def find(text: str, known: Callable[[str], int | None]) -> dict[int, list[Amount]]:
    """The clear amounts for each food. `known` gives the id of a name that surely means one food."""
    out: dict[int, list[Amount]] = {}
    for part in _parts.split(_tidy(text)):
        # "tokwa at baboy" is one food, "kanin at itlog" is two.
        if whole := _read(part, known):
            got = [whole]
        else:
            got = [x for small in _smaller.split(part) if (x := _read(small, known))]
        for food, amount in got:
            out.setdefault(food, []).append(amount)
    return out


def portion(a: Amount, portions: list[dict], names: Iterable[str]) -> tuple[float | None, tuple[float, float] | None]:
    """Grams for the amount, or None with the lowest and highest it could be when our labels differ."""
    labels = []
    for p in portions:
        if m := _label.fullmatch(p["label"].lower()):
            head = [w for w in re.findall(r"[a-z]+", m[2].split(",")[0]) if w not in STOP]
            head = [w[:-1] if len(w) > 3 and w.endswith("s") and not w.endswith("ss") else w
                    for w in head]
            labels.append((["tablespoon" if w == "tbsp" else "teaspoon" if w == "tsp" else
                            "medium" if w == "regular" else w for w in head], p["grams"] / _value(m[1])))
    if a.unit and a.unit != "piece":
        fits = [x for x in labels if a.unit in x[0]]
        exact = [x for x in fits if x[0] == [a.unit]]
        # With "1 small can" and "1 can" we do not know which one is meant.
        if a.size:
            fits = [x for x in fits if a.size in x[0]]
        elif exact and not any(set(x[0]) & {"small", "large"} for x in fits):
            fits = exact[:1]
    else:
        # A size or the food's own word: "1 medium", "1 egg", "1 cheeseburger".
        own = {same(w) for n in names for w in raw_words(n)} | WHOLE
        whole = [x for x in labels if not set(x[0]) & PARTS]
        if a.size:
            fits = [x for x in whole if a.size in x[0]]
        else:
            fits = ([x for x in whole if x[0] == ["piece"]] or [x for x in whole if "medium" in x[0]]
                    or [x for x in whole if {same(w) for w in x[0]} - set(SIZES) <= own])
    if not fits:
        return None, None
    low, high = min(g for _, g in fits) * a.count, max(g for _, g in fits) * a.count
    return (fits[0][1] * a.count, None) if high <= 1.3 * low else (None, (low, high))
