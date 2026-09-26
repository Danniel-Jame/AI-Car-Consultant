import argparse
import json
from pathlib import Path

from src.database import get_session_factory
from src.services.catalog_loader import load_catalog_document, read_catalog_document


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="Validate and load a catalog JSON document")
    parser.add_argument("--file", type=Path, default=Path("data/catalog/catalog_normalized.json"))
    parser.add_argument("--dry-run", action="store_true", help="validate and roll back all database writes")
    return parser.parse_args()


def main() -> None:
    args = parse_args()
    document = read_catalog_document(args.file)
    with get_session_factory()() as session:
        counts = load_catalog_document(session, document, dry_run=args.dry_run)
    print(json.dumps({"dry_run": args.dry_run, **counts}, ensure_ascii=False))


if __name__ == "__main__":
    main()
