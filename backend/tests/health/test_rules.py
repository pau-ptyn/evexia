from datetime import date

import pytest

from app.health import rules


def test_age_changes_on_the_birthday():
    born = date(2008, 12, 23)
    assert rules.age(born, date(2026, 12, 22)) == 17
    assert rules.age(born, date(2026, 12, 23)) == 18


def test_resting_calories():
    # 10x70 + 6.25x175 - 5x30 + 5 = 700 + 1093.75 - 150 + 5
    assert rules.resting(70, 175, 30, "male") == 1648.75
    # 10x52.5 + 6.25x155 - 5x30 - 161 = 525 + 968.75 - 150 - 161
    assert rules.resting(52.5, 155, 30, "female") == 1182.75


@pytest.mark.parametrize("activity, times", [("sitting", 1.4), ("light", 1.55), ("moderate", 1.75), ("very_active", 2)])
def test_activity_multipliers(activity, times):
    assert rules.maintenance(70, 175, 30, "male", activity) == pytest.approx(1648.75 * times)


@pytest.mark.parametrize("body, expected", [
    # BMI 52.5/1.55^2 = 21.9: 1182.75x1.55 = 1833.26, less 300 = 1533.26. The range stops at the largest cut: 1466.61
    ((52.5, 155, 30, "female", "light"), (1533, 1467, 1633, 1833)),
    # BMI 100/1.75^2 = 32.7: (1000+1093.75-150+5)x1.55 = 3020.56, less 500
    ((100, 175, 30, "male", "light"), (2521, 2521, 2621, 3021)),
    # BMI 78/1.6^2 = 30.5: (780+1000-150-161)x1.4 = 2056.6, 20% is 411.32, which is under 500
    ((78, 160, 30, "female", "sitting"), (1645, 1645, 1745, 2057)),
    # (500+937.5-300-161)x1.4 = 1367.1, less 20% = 1093.7, raised to 1200
    ((50, 150, 60, "female", "sitting"), (1200, 1200, 1300, 1367)),
    # (450+906.25-300-161)x1.4 = 1253.35, less 20% is under 1200; top is maintenance, not 1300
    ((45, 145, 60, "female", "sitting"), (1200, 1200, 1253, 1253)),
])
def test_loss_targets(body, expected):
    p = rules.plan("lose", *body)
    assert (p.kcal, p.low, p.high, p.maintenance) == expected
    assert p.mode == "lose"


def test_no_loss_plan_when_daily_need_is_at_or_below_the_minimum():
    # (450+906.25-350-161)x1.4 = 1183.35, below 1200
    p = rules.plan("lose", 45, 145, 70, "female", "sitting")
    assert p.mode == "maintain"
    assert p.maintenance == 1183
    assert (p.kcal, p.low, p.high) == (1200, 1200, 1300)


def test_gain_target():
    # 1648.75x1.55 = 2555.56, plus 300 = 2855.56
    p = rules.plan("gain", 70, 175, 30, "male", "light")
    assert (p.kcal, p.low, p.high) == (2856, 2756, 2956)


def test_limits_are_applied_to_any_requested_number():
    body = (70, 175, 30, "male", "light")  # maintenance 2555.56
    # Gain is never more than 500 extra: 3055.56. It is never below maintenance.
    assert (rules.plan("gain", *body, kcal=9000).kcal, rules.plan("gain", *body, kcal=9000).high) == (3056, 3056)
    assert rules.plan("gain", *body, kcal=1000).kcal == 2556
    # The largest cut is the smaller of 500 and 20% (511.11): 2055.56
    assert rules.plan("lose", *body, kcal=1000).kcal == 2056
    assert rules.plan("lose", *body, kcal=9000).kcal == 2556


def test_protein():
    assert rules.protein(70, 175, strength=False) == 84  # 70x1.2
    assert rules.protein(70, 175, strength=True) == 112  # 70x1.6
    # BMI 90/1.7^2 = 31.1, so use 25x1.7^2 = 72.25 kg: x1.6 = 115.6
    assert rules.protein(90, 170, strength=True) == 116


@pytest.mark.parametrize("goal, kg, goal_kg, code", [
    ("lose", 60, 60, "goal_direction"),
    ("lose", 60, 61, "goal_direction"),
    ("gain", 60, 60, "goal_direction"),
    ("gain", 60, 59, "goal_direction"),
    # At 160 cm, BMI 18.5 is 18.5x2.56 = 47.36 kg
    ("lose", 47.3, 45, "underweight"),
    ("lose", 60, 47.3, "underweight"),
    ("lose", 60, 47.4, None),
    # BMI 30 is 30x2.56 = 76.8 kg
    ("gain", 70, 76.8, "goal_too_high"),
    ("gain", 77, 80, "goal_too_high"),
    ("gain", 70, 76.7, None),
    ("gain", 42, 45, None),
    ("maintain", 42, 45, None),
])
def test_goal_problems(goal, kg, goal_kg, code):
    problem = rules.goal_problem(goal, kg, goal_kg, 160)
    assert (problem and problem[0]) == code


def test_goal_notes():
    # At 160 cm, BMI 23 is 58.88 kg and BMI 25 is 64 kg
    assert rules.goal_note("gain", 58.8, 160) is None
    note = rules.goal_note("gain", 58.9, 160)
    assert "WHO Asian action point" in note and "overweight" not in note
    assert "overweight" in rules.goal_note("gain", 64, 160)
    assert rules.goal_note("lose", 64, 160) is None


@pytest.mark.parametrize("mode, before, after, step", [
    # At 60 kg the aim is 0.15 to 0.30 kg a week
    ("lose", 60, 60, -100), ("lose", 60, 59.86, -100), ("lose", 60, 59.85, 0), ("lose", 60, 59.7, 0),
    ("lose", 60, 59.69, 100), ("lose", 60, 61, -100),
    ("gain", 60, 60, 100), ("gain", 60, 60.15, 0), ("gain", 60, 60.3, 0), ("gain", 60, 60.31, -100),
    # 0.5% of 200 kg is 1 kg, but the CDC ceiling is 0.9 kg
    ("lose", 200, 199.05, 100),
    # Above 360 kg even the slow end of the aim passes the ceiling: too fast still wins
    ("lose", 390, 389.05, 100),
])
def test_review_step(mode, before, after, step):
    assert rules.step(mode, before, after) == step


def test_fast_loss_needs_five_percent():
    assert rules.fast_loss(60, 57)
    assert not rules.fast_loss(60, 57.1)
    assert not rules.fast_loss(57, 60)


def test_underweight_notes():
    # At 160 cm, BMI 16 is 40.96 kg and BMI 18.5 is 47.36 kg
    assert rules.very_low(40.9, 160) and not rules.very_low(41, 160)
    assert "doctor" in rules.weight_note(41, 160)
    assert rules.weight_note(47.4, 160) is None
