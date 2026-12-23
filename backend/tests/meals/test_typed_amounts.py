"""Typed meals written after the amount code was finished. The grams were worked out by hand from the food table.

The AI's part (names and a guessed range) is made up, because these meals were never sent to Google.
"""
import pytest

from app.ai.reader import ReadFood
from app.foods import embed
from app.foods.seed import seed
from app.meals import service

AI = "the AI's own range stays"
# text, then for each line: the AI's name, its low, likely and high grams, and the likely grams we should show
MEALS = [
    ("n01", "dalawang siomai tsaka isang baso ng sago't gulaman",
     [("siomai", 30, 40, 50, 40), ("sago't gulaman", 200, 250, 300, 300)]),
    ("n02", "4 pcs kutsinta, 1 tasang tsokolate", [("kutsinta", 80, 100, 120, 140), ("tsokolate", 200, 240, 260, 240)]),
    ("n03", "lunch: 2 cups of rice and 1 cup pinakbet",
     [("rice", 300, 320, 350, 316), ("pinakbet", 150, 200, 240, 180)]),
    ("n04", "tatlong pirasong puto at kapeng barako", [("puto", 60, 90, 120, 90), ("kapeng barako", 200, 240, 260, AI)]),
    ("n05", "250g bangus sisig with half cup sinangag",
     [("bangus sisig", 250, 250, 250, 250), ("sinangag", 70, 80, 100, 75)]),
    ("n06", "bulalo 1 bowl, kanin 1 1/2 cups", [("bulalo", 350, 500, 600, 450), ("kanin", 220, 240, 260, 237)]),
    ("n07", "isang hiwa ng leche flan", [("leche flan", 60, 80, 100, 70)]),
    ("n08", "1/2 kilo ng lechon manok", [("lechon manok", 400, 500, 550, 500)]),
    ("n09", "kumain ako ng dalawang mansanas", [("mansanas", 250, 300, 360, 360)]),
    ("n10", "limang stick ng isaw at 2 bote ng san mig light",
     [("isaw", 120, 150, 200, 200), ("san mig light", 600, 660, 700, 660)]),
    ("n11", "2 malaking pandesal tapos 1 kutsarang peanut butter",
     [("pandesal", 70, 80, 90, 100), ("peanut butter", 14, 18, 22, 16)]),
    ("n12", "isang lata ng century tuna, 1 cup brown rice", [("century tuna", 120, 155, 180, AI), ("brown rice", 170, 195, 210, 202)]),
    ("n13", "3-4 pcs lumpiang shanghai", [("lumpiang shanghai", 60, 80, 100, AI)]),
    ("n14", "1 slice of pizza and a can of sprite", [("pizza", 90, 107, 130, 107), ("sprite", 320, 330, 355, 330)]),
    ("n15", "pancit bihon isang platito", [("pancit bihon", 80, 100, 130, AI)]),
    ("n16", "1 mangkok ng arroz caldo na may itlog", [("arroz caldo", 300, 350, 400, 400), ("itlog", 45, 50, 60, AI)]),
    ("n17", "2 tbsp condensed milk sa kape", [("condensed milk", 30, 40, 45, 38), ("kape", 200, 240, 260, AI)]),
    ("n18", "burger steak 2 pcs w/ 1 cup rice", [("burger steak", 150, 200, 250, 220), ("rice", 150, 160, 180, 158)]),
    ("n19", "isang banana cue, isang basong buko juice", [("banana cue", 100, 120, 150, 120), ("buko juice", 230, 250, 280, 240)]),
    ("n20", "1 pack skyflakes and 1 glass milk", [("skyflakes", 20, 25, 30, 25), ("milk", 230, 240, 250, 244)]),
    ("n21", "laing 1 cup, dalawang tasa't kalahating kanin", [("laing", 180, 200, 240, 200), ("kanin", 380, 400, 420, 395)]),
    ("n22", "sampung pirasong fishball na may sweet and sour sauce",
     [("fishball", 70, 90, 110, 80), ("sweet and sour sauce", 15, 30, 40, AI)]),
    # A second group, written after the first group showed what was missing.
    ("n23", "dalawang tasang ginisang repolyo sa hapunan", [("ginisang repolyo", 250, 300, 340, AI)]),
    ("n24", "1 bowl sinigang na hipon na may 1 1/2 cups kanin",
     [("sinigang na hipon", 300, 350, 420, 400), ("kanin", 220, 240, 260, 237)]),
    ("n25", "3 kutsinta, 2 slice ng ham at isang basong gatas",
     [("kutsinta", 80, 100, 120, 105), ("ham", 40, 56, 70, 56), ("gatas", 220, 240, 250, 244)]),
    ("n26", "half cup giniling tapos apat na lumpiang shanghai", [("giniling", 90, 110, 130, 100),
                                                                 ("lumpiang shanghai", 70, 90, 110, 80)]),
    ("n27", "pork tocino 100 grams, 1 cup garlic rice, 1 fried egg",
     [("pork tocino", 100, 100, 100, 100), ("garlic rice", 150, 170, 200, 150), ("fried egg", 45, 50, 60, 55)]),
    ("n28", "one large banana and 2 tablespoons peanut butter",
     [("banana", 120, 136, 150, AI), ("peanut butter", 28, 32, 36, 32)]),
    ("n29", "1.5 kg pakwan", [("pakwan", 1400, 1500, 1500, 1500)]),
    ("n30", "5 pirasong kwek-kwek, 10 fish balls at 1 baso ng sago gulaman",
     [("kwek-kwek", 80, 100, 120, 90), ("fish balls", 60, 80, 100, 80), ("sago gulaman", 200, 250, 300, 300)]),
    ("n31", "dalawang tasa ng lugaw saka isang nilagang itlog",
     [("lugaw", 400, 480, 520, 510), ("nilagang itlog", 45, 50, 60, 50)]),
    ("n32", "kare-kare 1 cup, kanin 2 cups, bagoong 1 kutsarita",
     [("kare-kare", 200, 240, 280, 240), ("kanin", 300, 320, 350, 316), ("bagoong", 4, 5, 8, 5)]),
    ("n33", "a glass of iced tea with two slices of pizza",
     [("iced tea", 230, 250, 300, 240), ("pizza", 180, 214, 260, 214)]),
    ("n34", "2 order ng palabok", [("palabok", 500, 600, 700, AI)]),
]


@pytest.mark.parametrize("text, lines", [m[1:] for m in MEALS], ids=[m[0] for m in MEALS])
def test_new_typed_meals(db, monkeypatch, text, lines):
    monkeypatch.setattr(embed, "embed_query", lambda name: None)
    seed(db, vectors=None)
    got = service.read_items(db, [ReadFood(n, [], low, likely, high) for n, low, likely, high, _ in lines], text)
    want = [(n, likely if grams == AI else grams) for n, _, likely, _, grams in lines]
    assert [(i["read_name"], round(i["grams_likely"])) for i, _ in got] == want
    for (i, _), (_, low, _, high, grams) in zip(got, lines, strict=True):
        if grams == AI:
            assert (i["grams_low"], i["grams_high"]) == (low, high)
