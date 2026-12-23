from __future__ import annotations

import math
import re
from collections import Counter
from dataclasses import dataclass, field

from rapidfuzz import process
from rapidfuzz.distance import OSA
from sqlalchemy import Text, cast, func, select
from sqlalchemy.dialects.postgresql import aggregate_order_by
from sqlalchemy.orm import Session

from app.foods import embed
from app.foods.text import key, known_words, plain, raw_words, same, words
from app.models import Food

SPREAD = {"usda": 0.05, "recipe": 0.20}
CHOICES = 5
FOUND = 0.4  # lowest text score worth showing
# Embedding similarity. In a check of 20 names, words that are not food reached 0.66 and real foods 0.69 to 0.79.
CLOSE, SAME = 0.67, 0.80

# Names that fit several foods with clearly different calories. The user always chooses.
UNCLEAR = {key(x) for x in (
    "chicken", "pork", "beef", "fish", "egg", "vegetable", "meat", "karne", "seafood", "goat", "adobo", "sinigang",
    "nilaga", "ginataan", "ginisa", "paksiw", "torta", "lumpia", "fried lumpia", "lechon", "pancit", "noodles", "soup", "sabaw", "stew", "ulam",
    "salad", "sandwich", "curry", "juice", "cake", "bread", "gata", "fried", "grilled", "drink", "alcohol", "snack",
    "dessert", "fruit", "silog", "sauce", "cookies", "candy", "chips", "biscuit", "cereal",
    "tilapia", "bangus", "hito", "galunggong", "shrimp", "squid", "eggplant", "tuna", "pork chop", "chicken wings",
    "chicken thigh", "drumstick", "tofu", "pasta", "shake", "pie", "liver", "peas", "sausage", "coffee", "kape",
)}


@dataclass
class Match:
    food: Food | None = None
    weak: bool = True
    choices: list[Food] = field(default_factory=list)


Range = tuple[float, float]


@dataclass(frozen=True)
class Nutrition:
    kcal: Range = (0.0, 0.0)
    protein: Range = (0.0, 0.0)
    carbs: Range = (0.0, 0.0)
    fat: Range = (0.0, 0.0)

    def __add__(self, other: Nutrition) -> Nutrition:
        return Nutrition(*((a[0] + b[0], a[1] + b[1]) for a, b in (
            (self.kcal, other.kcal), (self.protein, other.protein), (self.carbs, other.carbs),
            (self.fat, other.fat))))


def nutrition(food: Food, grams_low: float, grams_high: float) -> Nutrition:
    s = SPREAD[food.source]
    return Nutrition(*((grams_low / 100 * v * (1 - s), grams_high / 100 * v * (1 + s))
                       for v in (food.kcal, food.protein, food.carbs, food.fat)))


class Index:
    """All names in memory. A few hundred foods, so a plain loop is fast enough."""

    def __init__(self, rows):
        self.names: list[tuple[frozenset[str], int]] = []
        self.exact: dict[str, int] = {}
        by_key: dict[str, set[int]] = {}
        raw: set[str] = known_words()
        seen: Counter[str] = Counter()
        self.length: dict[int, int] = {}
        for food_id, name, aliases in rows:
            self.length[food_id] = len(name)
            mine = set()
            for n in (name, *aliases):
                self.exact.setdefault(plain(n), food_id)
                by_key.setdefault(key(n), set()).add(food_id)
                raw.update(raw_words(n))
                mine.add(words(n))
            self.names += [(w, food_id) for w in mine if w]
            seen.update(set().union(*mine))
        self.keys = {k: next(iter(ids)) for k, ids in by_key.items() if len(ids) == 1}
        self.raw = raw
        self.long = [w for w in raw if len(w) > 4]
        n = len(self.length)
        self.weight = {w: math.log(1 + n / c) for w, c in seen.items()}
        self.most = math.log(1 + n)

    def fix(self, word: str) -> str:
        """Correct one wrong letter, or two in a long word. A word we know is never a mistake: mami is not mani."""
        if word in self.raw or same(word) in self.weight or len(word) < 5:
            return word
        wrong = 1 if len(word) < 8 else 2
        best = process.extractOne(word, self.long, scorer=OSA.distance, score_cutoff=wrong)
        return best[0] if best else word

    def read(self, text: str, begins: str = "") -> frozenset[str]:
        """The words of a query with typing mistakes corrected, except in a word still being typed."""
        typing = len(begins) > 1 and any(w.startswith(begins) for w in self.raw)
        return words(" ".join(w if typing and w == begins else self.fix(w) for w in raw_words(text)))

    def sure(self, text: str) -> int | None:
        if (hit := self.exact.get(plain(text))) is not None:
            return hit
        return self.keys.get(key(text)) if words(text) else None

    def scores(self, query: frozenset[str], begins: str = "") -> dict[int, float]:
        """How well each food fits, 0 to 1: shared words, counted more when the word is rare.

        `begins` is a word the user is still typing.
        """
        maybe = {same(w) for w in self.raw if w.startswith(begins)} if len(begins) > 1 else set()
        last = same(begins)
        out: dict[int, float] = {}
        total = sum(self.weight.get(w, self.most) for w in query)
        for name, food_id in self.names:
            both = query & name
            shared = sum(self.weight[w] for w in both)
            asked = total
            if maybe and last not in both and (more := maybe & name - both):
                half = max(self.weight[w] for w in more)
                shared += 0.9 * half
                asked += half - self.weight.get(last, self.most)
            if not shared:
                continue
            score = 2 * shared / (asked + sum(self.weight[w] for w in name))
            if score > out.get(food_id, 0):
                out[food_id] = min(score, 1.0)
        return out

    def ranked(self, scores: dict[int, float], lowest: float = FOUND) -> list[int]:
        good = [i for i, s in scores.items() if s >= lowest]
        return sorted(good, key=lambda i: (-round(scores[i], 3), self.length[i], i))


_cache: tuple[tuple, Index] | None = None


def _index(db: Session) -> Index:
    """Rebuilt only when the names in the table change."""
    global _cache
    row = func.concat_ws("|", Food.id, Food.name, cast(Food.aliases, Text))
    state = tuple(db.execute(select(func.count(), func.md5(func.string_agg(row, aggregate_order_by(func.chr(10), Food.id))))).one())
    cached = _cache
    if cached is None or cached[0] != state:
        rows = db.execute(select(Food.id, Food.name, Food.aliases).order_by(Food.id)).all()
        cached = _cache = (state, Index(rows))
    return cached[1]


def _load(db: Session, ids: list[int]) -> list[Food]:
    found = {f.id: f for f in db.scalars(select(Food).where(Food.id.in_(ids)))}
    return [found[i] for i in ids if i in found]


def _readable(text: str) -> bool:
    return bool(re.search(r"[a-z]{2}", plain(text)))


def _versions(name: str) -> list[str]:
    """"Liempo (grilled pork belly)" may be known by the whole, the outside or the inside."""
    return [v for v in (name, re.sub(r"\(.*?\)", " ", name), " ".join(re.findall(r"\((.*?)\)", name)))
            if _readable(v)]


def search(db: Session, q: str, limit: int = 20) -> list[Food]:
    """What the user types by hand. Text only, so nothing is sent to anyone."""
    if not _readable(q):
        return []
    ix = _index(db)
    typed = plain(q).split()
    if len(typed) > 1 and len(typed[-1]) == 1:
        typed.pop()  # one letter says nothing yet
    q, last = " ".join(typed), typed[-1]
    scores = ix.scores(ix.read(q, begins=last), begins=last)
    if (hit := ix.sure(q)) is not None:
        scores[hit] = 2.0
    return _load(db, ix.ranked(scores)[:limit])


def match(db: Session, name: str, others: list[str]) -> Match:
    """Find the food for a name the AI read. `weak` means the user must choose or confirm.

    Only a name we know, in any word order or language, is sure. A similar name, a corrected typing mistake
    or an embedding only suggests.
    """
    ix = _index(db)
    names = _versions(name)
    hits = {v: h for v in names if (h := ix.sure(v)) is not None}
    sure = next(iter(hits.values()), None)
    picks: list[int] = [] if sure is None else [sure]
    scores: dict[int, float] = {}
    if names:
        scores = ix.scores(ix.read(names[0]))
    if sure is None and names:
        for food_id, close in _near(db, names[0]).items():
            scores[food_id] = 0.6 * scores.get(food_id, 0) + 0.4 + 0.2 * close
    from_others = []
    for other in others:
        if _readable(other):
            hit = ix.sure(other)
            from_others += [hit] if hit is not None else ix.ranked(ix.scores(ix.read(other)), 0.6)[:1]
    ranked = ix.ranked(scores)
    # The best guess comes first, then what the other names say, then more guesses.
    picks = list(dict.fromkeys([*picks, *ranked[:1], *from_others, *ranked[1:]]))[:CHOICES]
    foods = _load(db, picks)
    if not foods:
        return Match()
    unclear = len(set(hits.values())) != 1 or any(key(v) in UNCLEAR for v in hits)
    return Match(food=foods[0], weak=unclear, choices=foods)


def _near(db: Session, name: str) -> dict[int, float]:
    """Foods with a similar meaning, 0 (barely) to 1 (same). Empty when embeddings are not available."""
    if db.scalar(select(Food.id).where(Food.embedding.is_not(None)).limit(1)) is None:
        return {}
    vector = embed.embed_query(name)
    if vector is None:
        return {}
    distance = Food.embedding.cosine_distance(vector)
    rows = db.execute(select(Food.id, distance).where(Food.embedding.is_not(None)).order_by(distance).limit(CHOICES))
    return {i: min(1.0, (1 - d - CLOSE) / (SAME - CLOSE)) for i, d in rows if 1 - d >= CLOSE}
