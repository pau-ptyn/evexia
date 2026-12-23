from app.foods.seed import seed


def test_needs_sign_in(client):
    assert client.get("/api/foods?q=rice").status_code == 401


def test_search(db, sign_in, make_user):
    seed(db, vectors=None)
    c = sign_in(make_user())
    items = c.get("/api/foods", params={"q": "kanin"}).json()["items"]
    assert items[0]["name"] == "White rice"
    assert set(items[0]) == {"id", "name", "source_label", "kcal_100g", "portions"}
    assert items[0]["portions"][0] == {"label": "1 cup", "grams": 158}
    assert len(items) <= 20
    assert c.get("/api/foods", params={"q": "asdfgh"}).json() == {"items": []}


def test_short_missing_and_long_text(sign_in, make_user):
    c = sign_in(make_user())
    assert c.get("/api/foods?q=a").json() == {"items": []}
    assert c.get("/api/foods").status_code == 422
    assert c.get("/api/foods", params={"q": "a" * 500}).status_code == 422
