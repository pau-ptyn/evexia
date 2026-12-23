"""Every expected number here was worked out by hand."""
import sys
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import score
from score import Read, Truth


def truth(name, *slugs, **more):
    return Truth(frozenset([name]), frozenset(slugs), **more)


def line(name, slug, marked=False, grams=(80, 100, 120), reason=None):
    return Read(name, slug, marked, grams, reason=reason)


RICE, EGG, STEW = truth("rice", "white-rice"), truth("egg", "fried-egg", "boiled-egg"), truth("balbacua")


def test_a_food_is_paired_by_our_food_or_by_the_name():
    kanin, stew = line("kanin", "white-rice"), line("balbacua", "bulalo")
    pairs = score.pair([kanin, stew], [RICE, STEW])
    assert [(p.read, p.truth, p.right) for p in pairs] == [(kanin, RICE, True), (stew, STEW, False)]


def test_the_same_food_twice_is_an_extra():
    pairs = score.pair([line("rice", "white-rice"), line("rice", "white-rice")], [RICE])
    assert [p.truth for p in pairs] == [RICE, None]


def test_a_better_match_is_not_taken_by_an_earlier_line_with_only_the_name():
    first, second = line("rice", "suman"), line("kanin", "white-rice")
    pairs = score.pair([first, second], [RICE])
    assert pairs[0].read is second and pairs[1].truth is None


def test_an_optional_food_is_never_missed_and_never_extra():
    lime = truth("calamansi", "lime", optional=True)
    assert score.pair([], [lime]) == []
    pairs = score.pair([line("calamansi", "lime")], [lime])
    assert pairs[0].right
    assert score.foods([pairs]).found == (0, 0)


def test_no_food_suggested_is_not_right():
    assert not score.pair([line("balbacua", None, marked=True)], [STEW])[0].right


def test_counts():
    # Meal 1: rice right and marked for nothing; egg missed; soup extra, wrong and not marked.
    # Meal 2: balbacua read, but our table does not have it: wrong and marked, so the mark was deserved.
    one = score.pair([line("rice", "white-rice", True, reason="differs"), line("soup", "bulalo")], [RICE, EGG])
    two = score.pair([line("balbacua", "bulalo", True, reason="choose")], [STEW])
    f = score.foods([one, two])
    assert f.found == (2, 3)
    assert f.extra == (1, 3)
    assert f.right == (1, 3)
    assert f.marked == (2, 3)
    assert f.deserved == (1, 2)
    assert f.wrong_not_marked == (1, 3)
    assert f.reasons == {"differs": (0, 1), "choose": (1, 1)}


def test_error():
    # Errors +20 and -30 on true values 100 and 300: average 25, 50/400 = 12.5%, signed -10/400 = -2.5%.
    # 100 is inside 90-150; 300 is not inside 240-290. Widths 60/120 = 0.5 and 50/270 = 0.185, middle 0.3426.
    e = score.error([(100, (90, 120, 150)), (300, (240, 270, 290))])
    assert (e.n, e.average, e.inside) == (2, 25, (1, 2))
    assert e.percent == pytest.approx(0.125)
    assert e.bias == pytest.approx(-0.025)
    assert e.width == pytest.approx((0.5 + 50 / 270) / 2)
    # A resample of two is one meal twice or both, so it lies between 30/300 and 20/100.
    assert e.percent_ci == pytest.approx((0.1, 0.2))


def test_error_of_the_baseline_has_no_range():
    e = score.error([(200, 100.0)])
    assert (e.percent, e.bias, e.inside, e.width) == (0.5, -0.5, None, None)
    assert score.error([]) is None


def test_the_ends_of_the_range_are_inside():
    assert score.error([(100, (100, 110, 120)), (120, (100, 110, 120))]).inside == (2, 2)


def test_a_meal_where_nothing_matched_has_no_width():
    assert score.error([(100, (0, 0, 0))]).width is None


def test_wilson():
    # 5 of 10: middle (0.5 + 0.19208) / 1.38416 = 0.5; spread 1.96 * sqrt(0.025 + 0.009604) / 1.38416 = 0.2634.
    assert score.wilson(5, 10) == pytest.approx((0.2366, 0.7634), abs=0.0002)
    # 0 of 10: the upper end is 3.8416 / 13.8416 = 0.2775, so "none in 10" does not mean "never".
    assert score.wilson(0, 10) == pytest.approx((0, 0.2775), abs=0.0002)
    assert score.wilson(0, 0) == (0, 1)
