#!/usr/bin/env python3
"""Schema validator.  python validate.py <file.json> [--kind staged|wrapped]"""
import argparse
import json
import sys

from pydantic import ValidationError

from schema import StagedMonth, Wrapped


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("path")
    ap.add_argument("--kind", choices=["staged", "wrapped"], help="default: guessed from the file")
    a = ap.parse_args()
    data = json.load(open(a.path, encoding="utf-8"))
    kind = a.kind or ("wrapped" if "meta" in data else "staged")
    model = Wrapped if kind == "wrapped" else StagedMonth
    try:
        obj = model.model_validate(data)
    except ValidationError as e:
        print(f"INVALID ({kind}): {e.error_count()} error(s)")
        for err in e.errors()[:15]:
            print("  ", ".".join(map(str, err["loc"])), "-", err["msg"])
        return 1
    n = len(obj.tweets)
    print(f"OK ({kind}): {n} tweets")
    return 0


if __name__ == "__main__":
    sys.exit(main())
