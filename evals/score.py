"""Scoring only: no database, no network, no files. Every rule here is tested by hand in tests/test_score.py."""
import random
from dataclasses import dataclass, field
from math import sqrt
from statistics import mean, median

Range = tuple[float, float, float]  # low, likely, high


@dataclass(frozen=True)
class Truth:
    """One food that is really in the meal."""

    names: frozenset[str]  # right names, normalised
    slugs: frozenset[str]  # right foods in our table; empty when the table does not have it
    grams: float | None = None
    typed: bool = False  # the user wrote the grams
    optional: bool = False  # a garnish or side: right if read, not missed if left out


@dataclass(frozen=True)
class Read:
    """One line on "Check your meal"."""

    name: str  # normalised
    slug: str | None  # the food we suggest
    marked: bool  # "please check"
    grams: Range
    choices: tuple[str, ...] = ()
    reason: str | None = None


@dataclass(frozen=True)
class Pair:
    read: Read | None  # None: the food was missed
    truth: Truth | None  # None: an extra food

    @property
    def right(self) -> bool:
        """We suggest a right food from our table."""
        return bool(self.read and self.truth and self.read.slug in self.truth.slugs)


def pair(reads: list[Read], truths: list[Truth]) -> list[Pair]:
    """Each real food gets at most one line: first by the food we suggest, then by the name the AI gave."""
    left, open_, out = list(reads), list(truths), []
    for same in (lambda r, t: r.slug in t.slugs, lambda r, t: r.name in t.names):
        for r in list(left):
            if t := next((t for t in open_ if same(r, t)), None):
                out.append(Pair(r, t))
                left.remove(r)
                open_.remove(t)
    return out + [Pair(r, None) for r in left] + [Pair(None, t) for t in open_ if not t.optional]


@dataclass(frozen=True)
class Foods:
    """Counts as (part, whole)."""

    found: tuple[int, int]  # real foods that were read, of all real foods
    extra: tuple[int, int]  # lines that are no real food, of all lines
    right: tuple[int, int]  # lines with a right suggestion, of all lines
    marked: tuple[int, int]  # lines marked, of all lines
    deserved: tuple[int, int]  # marked lines that were wrong, of all marked lines
    wrong_not_marked: tuple[int, int]  # the serious error: wrong and not marked, of all lines
    reasons: dict[str, tuple[int, int]] = field(default_factory=dict)  # reason: (deserved, marked)


def foods(meals: list[list[Pair]]) -> Foods:
    pairs = [p for m in meals for p in m]
    lines = [p for p in pairs if p.read]
    real = [p for p in pairs if p.truth and not p.truth.optional]
    marked = [p for p in lines if p.read.marked]
    reasons = {}
    for p in marked:
        bad, n = reasons.get(p.read.reason, (0, 0))
        reasons[p.read.reason] = (bad + (not p.right), n + 1)
    return Foods(
        found=(sum(p.read is not None for p in real), len(real)),
        extra=(sum(p.truth is None for p in lines), len(lines)),
        right=(sum(p.right for p in lines), len(lines)),
        marked=(len(marked), len(lines)),
        deserved=(sum(not p.right for p in marked), len(marked)),
        wrong_not_marked=(sum(not p.right and not p.read.marked for p in lines), len(lines)),
        reasons=reasons,
    )


@dataclass(frozen=True)
class Error:
    n: int
    average: float  # mean size of the error, in the unit
    percent: float  # the same, as a share of the average true value
    percent_ci: tuple[float, float]
    bias: float  # mean signed error as a share of the average true value; above 0 is too high
    inside: tuple[int, int] | None = None  # true value inside our range
    width: float | None = None  # typical range width as a share of the likely value


def error(rows: list[tuple[float, Range | float]]) -> Error | None:
    """rows: (true value, our range) or (true value, one number)."""
    if not rows:
        return None
    likely = [(t, r[1] if isinstance(r, tuple) else r) for t, r in rows]
    ranges = [(t, r) for t, r in rows if isinstance(r, tuple)]

    def share(sample):
        return sum(abs(g - t) for t, g in sample) / sum(t for t, _ in sample)

    return Error(
        n=len(rows),
        average=mean(abs(g - t) for t, g in likely),
        percent=share(likely),
        percent_ci=bootstrap(likely, share),
        bias=sum(g - t for t, g in likely) / sum(t for t, _ in likely),
        inside=(sum(r[0] <= t <= r[2] for t, r in ranges), len(ranges)) if ranges else None,
        width=median((r[2] - r[0]) / r[1] for _, r in ranges if r[1]) if any(r[1] for _, r in ranges) else None,
    )


def wilson(part: int, whole: int, z: float = 1.96) -> tuple[float, float]:
    """95% interval for a share. Works for small samples and for 0 or all."""
    if not whole:
        return 0.0, 1.0
    p, z2 = part / whole, z * z
    middle = p + z2 / (2 * whole)
    spread = z * sqrt(p * (1 - p) / whole + z2 / (4 * whole * whole))
    return max(0.0, (middle - spread) / (1 + z2 / whole)), min(1.0, (middle + spread) / (1 + z2 / whole))


def bootstrap(sample: list, statistic, times: int = 2000) -> tuple[float, float]:
    """95% interval from resampling whole meals. The seed is fixed, so a rerun gives the same numbers."""
    pick = random.Random(1)
    got = sorted(statistic(pick.choices(sample, k=len(sample))) for _ in range(times))
    return got[int(0.025 * times)], got[int(0.975 * times) - 1]
