"""Check words/ and data/schedule.json.

The word files are the list of foods. The schedule is the daily order.
This script only reads them.
"""

from __future__ import annotations

import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
ANSWER = re.compile(r"^[a-z]+( [a-z]+)*$")
CATEGORIES = {
    "fruit",
    "vegetable",
    "herb",
    "meat",
    "seafood",
    "dairy",
    "bread",
    "breakfast",
    "sandwich",
    "soup",
    "salad",
    "dish",
    "side",
    "appetizer",
    "dessert",
    "drink",
    "snack",
    "condiment",
    "pantry",
}
SKIP_TOKENS = {"and", "a", "of", "with", "the"}


def spoilers(answer: str, description: str) -> list[str]:
    hits: list[str] = []
    text = description.lower()
    for token in answer.split():
        if token in SKIP_TOKENS:
            continue
        if re.search(rf"\b{re.escape(token)}\b", text):
            hits.append(token)
        if re.search(rf"\b{re.escape(token)}s\b", text):
            hits.append(token + "s")
    return hits


def main() -> None:
    errors: list[str] = []
    words: list[dict[str, str]] = []
    seen: set[str] = set()

    for path in sorted((ROOT / "words").glob("*.json")):
        payload = json.loads(path.read_text(encoding="utf-8"))
        letter = payload.get("letter")
        if letter != path.stem:
            errors.append(f"{path.name} says letter {letter}")
        for word in payload.get("words", []):
            answer = word.get("answer", "")
            word_id = word.get("id", "")
            category = word.get("category", "")
            description = word.get("description", "")
            where = f"{path.name} {answer or word_id}"
            if not ANSWER.fullmatch(answer):
                errors.append(f"{where} is not a plain answer")
            elif word_id != answer.replace(" ", "-"):
                errors.append(f"{where} id should be {answer.replace(' ', '-')}")
            elif answer[0] != path.stem:
                errors.append(f"{where} is in the wrong letter file")
            if answer in seen:
                errors.append(f"duplicate answer {answer}")
            seen.add(answer)
            if category not in CATEGORIES:
                errors.append(f"{where} has unknown category {category}")
            if not description or len(description) > 48:
                errors.append(f"{where} description must be 1 to 48 characters")
            leaked = spoilers(answer, description)
            if leaked:
                errors.append(f"{where} description uses {leaked}")
            words.append(word)

    schedule = json.loads((ROOT / "data" / "schedule.json").read_text(encoding="utf-8"))
    order = schedule.get("order", [])
    ids = {word["id"] for word in words}
    if len(order) != len(set(order)):
        errors.append("schedule repeats a food")
    missing = [word_id for word_id in order if word_id not in ids]
    if missing:
        errors.append(f"schedule uses foods that are not in words/: {missing}")
    unscheduled = sorted(ids - set(order))
    if unscheduled:
        errors.append(f"foods missing from the schedule: {unscheduled}")

    if errors:
        for error in errors:
            print(error)
        raise SystemExit(f"{len(errors)} problems")

    print(f"{len(words)} foods, and every one is on the schedule")


if __name__ == "__main__":
    main()
