"""The numbers and limits from docs/health-rules.md. Plain functions, no database."""

from dataclasses import dataclass
from datetime import date

ACTIVITY = {"sitting": 1.40, "light": 1.55, "moderate": 1.75, "very_active": 2.00}
MINIMUM_KCAL = {"female": 1200, "male": 1500}
SEVERE_THINNESS, UNDERWEIGHT, ASIAN_ACTION_POINT, OVERWEIGHT, OBESE = 16, 18.5, 23, 25, 30
MAX_CUT, MAX_CUT_SHARE, MAX_EXTRA = 500, 0.20, 500
DEFAULT_CUT, DEFAULT_CUT_OBESE, DEFAULT_EXTRA = 300, 500, 300
SPREAD = 100  # shown on each side of the target
STEP = 100
AIM_LOW, AIM_HIGH = 0.0025, 0.005  # share of body weight a week
MAX_LOSS_KG = 0.9  # a week
FAST_LOSS = 0.05  # share of body weight, within the weeks below: at the fastest aim it takes ten weeks
FAST_LOSS_WEEKS = 6


@dataclass(frozen=True)
class Plan:
    mode: str  # gain, lose or maintain
    kcal: int
    low: int
    high: int
    maintenance: int


def age(born: date, on: date) -> int:
    return on.year - born.year - ((on.month, on.day) < (born.month, born.day))


def bmi(kg: float, height_cm: float) -> float:
    return round(kg / (height_cm / 100) ** 2, 6)  # so exactly 25 is not read as 24.999...


def resting(kg: float, height_cm: float, years: int, sex: str) -> float:
    return 10 * kg + 6.25 * height_cm - 5 * years + (5 if sex == "male" else -161)


def maintenance(kg: float, height_cm: float, years: int, sex: str, activity: str) -> float:
    return resting(kg, height_cm, years, sex) * ACTIVITY[activity]


def plan(mode: str, kg: float, height_cm: float, years: int, sex: str, activity: str,
         kcal: float | None = None) -> Plan:
    """The target for this person. `kcal` replaces the default amount; the limits always apply."""
    need = maintenance(kg, height_cm, years, sex, activity)
    minimum = MINIMUM_KCAL[sex]
    if mode == "lose" and need <= minimum:
        mode = "maintain"

    if mode == "lose":
        cut = DEFAULT_CUT_OBESE if bmi(kg, height_cm) >= OBESE else DEFAULT_CUT
        wanted = need - cut if kcal is None else kcal
        lowest, highest = max(minimum, need - min(MAX_CUT, need * MAX_CUT_SHARE)), need
        low_end, high_end = lowest, need  # the shown range keeps to the largest cut too
    elif mode == "gain":
        wanted = need + DEFAULT_EXTRA if kcal is None else kcal
        lowest = max(minimum, need)
        highest = max(minimum, need + MAX_EXTRA)
        low_end, high_end = lowest, highest
    else:
        wanted = lowest = highest = max(minimum, need)
        low_end, high_end = minimum, wanted + SPREAD

    amount = min(max(wanted, lowest), highest)
    return Plan(mode, round(amount), round(max(amount - SPREAD, low_end)), round(min(amount + SPREAD, high_end)),
                round(need))


def protein(kg: float, height_cm: float, *, strength: bool) -> int:
    """Grams a day. From BMI 25 up, the weight at BMI 25 is used."""
    return round(min(kg, OVERWEIGHT * (height_cm / 100) ** 2) * (1.6 if strength else 1.2))


def unsafe(mode: str, kg: float, height_cm: float) -> bool:
    """True when this body weight does not allow this direction."""
    now = bmi(kg, height_cm)
    return (mode == "lose" and now < UNDERWEIGHT) or (mode == "gain" and now >= OBESE)


def very_low(kg: float, height_cm: float) -> bool:
    """Too thin for any target or exercise plan from an app."""
    return bmi(kg, height_cm) < SEVERE_THINNESS


def weight_note(kg: float, height_cm: float) -> str | None:
    if bmi(kg, height_cm) >= UNDERWEIGHT:
        return None
    return "Your weight is in the underweight range (BMI below 18.5). Please talk to a doctor or dietitian about it."


def fast_loss(before_kg: float, after_kg: float) -> bool:
    return before_kg - after_kg >= before_kg * FAST_LOSS - 1e-6


def goal_problem(goal: str, kg: float, goal_kg: float, height_cm: float) -> tuple[str, str] | None:
    """Why a goal is not allowed, as (code, message)."""
    if goal == "maintain":
        return None
    if unsafe(goal, kg, height_cm) or unsafe(goal, goal_kg, height_cm):
        if goal == "lose":
            return "underweight", ("This would mean losing weight while underweight, so we cannot plan it. "
                                   "Please talk to a doctor or dietitian.")
        return "goal_too_high", ("We cannot plan weight gain at this weight. "
                                 "Please choose another goal or talk to a doctor or dietitian.")
    if goal == "lose" and goal_kg >= kg:
        return "goal_direction", "To lose weight, choose a goal below your current weight."
    if goal == "gain" and goal_kg <= kg:
        return "goal_direction", "To gain weight, choose a goal above your current weight."
    return None


def goal_note(goal: str, goal_kg: float, height_cm: float) -> str | None:
    """A warning about an allowed goal."""
    if goal != "gain":
        return None
    at_goal = bmi(goal_kg, height_cm)
    if at_goal >= OVERWEIGHT:
        return ("Your goal weight is in the overweight range (BMI 25 or more). "
                "Consider a lower goal, or ask a doctor first.")
    if at_goal >= ASIAN_ACTION_POINT:
        return "Your goal weight is at or above BMI 23, a WHO Asian action point. Health risk can start to rise there."
    return None


def step(mode: str, before_kg: float, after_kg: float) -> int:
    """How to move the target, from two weekly average weights. Too fast is checked first."""
    change = after_kg - before_kg if mode == "gain" else before_kg - after_kg
    fastest = before_kg * AIM_HIGH
    if mode == "lose":
        fastest = min(fastest, MAX_LOSS_KG)
    tiny = 1e-6  # averages are not exact
    if change > fastest + tiny:
        eat_more = mode == "lose"
    elif change < before_kg * AIM_LOW - tiny:
        eat_more = mode == "gain"
    else:
        return 0
    return STEP if eat_more else -STEP
