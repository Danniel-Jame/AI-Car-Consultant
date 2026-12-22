"""LightGBM LambdaRank trainer for LTR rerank model.

Trains a LambdaMART model with NDCG@3 objective (we only return top-3 candidates).
Saves model to disk + writes evaluation metrics.

Why LambdaRank with NDCG?
- LTR is about *ordering*, not absolute scores. Classification/regression would
  miss this. LambdaRank directly optimizes pairwise ordering using NDCG gain.
- We care about top-3 because that's what the API returns → NDCG@3 is the right
  metric.

Trains with early stopping on a held-out validation set (15% of queries).
"""

from __future__ import annotations

import json
from dataclasses import dataclass
from pathlib import Path

import numpy as np

from src.services.ltr.features import FEATURE_NAMES


@dataclass
class TrainConfig:
    """Hyperparameters for LightGBM LambdaRank."""

    objective: str = "lambdarank"
    metric: str = "ndcg"
    ndcg_eval_at: tuple[int, ...] = (1, 3, 5)
    boosting_type: str = "gbdt"
    learning_rate: float = 0.05
    num_leaves: int = 31
    min_data_in_leaf: int = 20
    feature_fraction: float = 0.9
    bagging_fraction: float = 0.8
    bagging_freq: int = 5
    lambda_l1: float = 0.1
    lambda_l2: float = 0.1
    max_depth: int = -1
    num_boost_round: int = 500
    early_stopping_rounds: int = 30
    label_gain: tuple[int, ...] = (0, 1, 3, 7, 15)  # non-linear gain per relevance level
    val_fraction: float = 0.15
    seed: int = 42


@dataclass
class TrainResult:
    """Training output metrics."""

    best_iteration: int
    best_ndcg_at_3: float
    train_ndcg_at_3: float
    val_ndcg_at_1: float
    val_ndcg_at_3: float
    val_ndcg_at_5: float
    feature_importance: dict[str, float]
    num_train_queries: int
    num_val_queries: int


def _split_dataset(
    rows: list[dict],
    group_sizes: list[int],
    val_fraction: float,
    seed: int,
) -> tuple[list[dict], list[int], list[dict], list[int]]:
    """Random split queries (not rows) into train/val sets."""
    rng = np.random.default_rng(seed)
    n_queries = len(group_sizes)
    n_val = max(1, int(n_queries * val_fraction))

    # Shuffle query indices
    query_indices = np.arange(n_queries)
    rng.shuffle(query_indices)
    val_indices = set(query_indices[:n_val].tolist())

    train_rows, train_groups = [], []
    val_rows, val_groups = [], []
    cursor = 0

    for qid, size in enumerate(group_sizes):
        chunk = rows[cursor : cursor + size]
        cursor += size
        if qid in val_indices:
            val_rows.extend(chunk)
            val_groups.append(size)
        else:
            train_rows.extend(chunk)
            train_groups.append(size)

    return train_rows, train_groups, val_rows, val_groups


def train_model(
    rows: list[dict],
    group_sizes: list[int],
    config: TrainConfig | None = None,
    verbose: bool = True,
) -> tuple[object, TrainResult]:
    """Train LightGBM LambdaRank model and return (booster, result)."""
    import lightgbm as lgb

    config = config or TrainConfig()

    # Split dataset
    train_rows, train_groups, val_rows, val_groups = _split_dataset(
        rows, group_sizes, config.val_fraction, config.seed
    )

    # Prepare arrays
    x_train = np.array([row["features"] for row in train_rows], dtype=np.float64)
    y_train = np.array([row["label"] for row in train_rows], dtype=np.int32)

    x_val = np.array([row["features"] for row in val_rows], dtype=np.float64) if val_rows else None
    y_val = np.array([row["label"] for row in val_rows], dtype=np.int32) if val_rows else None

    # Train
    train_data = lgb.Dataset(
        x_train, label=y_train, group=train_groups, feature_name=list(FEATURE_NAMES)
    )

    valid_sets: list = [train_data]
    valid_names: list[str] = ["train"]
    if x_val is not None and len(val_groups) > 0:
        val_data = lgb.Dataset(
            x_val, label=y_val, group=val_groups,
            feature_name=list(FEATURE_NAMES), reference=train_data,
        )
        valid_sets.append(val_data)
        valid_names.append("val")

    params = {
        "objective": config.objective,
        "metric": config.metric,
        "ndcg_eval_at": list(config.ndcg_eval_at),
        "boosting_type": config.boosting_type,
        "learning_rate": config.learning_rate,
        "num_leaves": config.num_leaves,
        "min_data_in_leaf": config.min_data_in_leaf,
        "feature_fraction": config.feature_fraction,
        "bagging_fraction": config.bagging_fraction,
        "bagging_freq": config.bagging_freq,
        "lambda_l1": config.lambda_l1,
        "lambda_l2": config.lambda_l2,
        "max_depth": config.max_depth,
        "label_gain": list(config.label_gain),
        "verbose": -1,
        "seed": config.seed,
    }

    callbacks = [
        lgb.early_stopping(stopping_rounds=config.early_stopping_rounds, verbose=verbose),
        lgb.log_evaluation(period=50 if verbose else 0),
    ] if verbose else [lgb.early_stopping(stopping_rounds=config.early_stopping_rounds, verbose=False)]

    booster = lgb.train(
        params,
        train_data,
        num_boost_round=config.num_boost_round,
        valid_sets=valid_sets,
        valid_names=valid_names,
        callbacks=callbacks,
    )

    # Extract metrics
    best_iter = booster.best_iteration
    best_score = booster.best_score.get("val", {}).get(config.metric, {})
    # best_score may be dict {ndcg@1, ndcg@3, ...} or scalar
    if isinstance(best_score, dict):
        best_ndcg_at_3 = float(best_score.get(f"{config.metric}@3", 0.0))
    else:
        best_ndcg_at_3 = float(best_score)

    train_pred = booster.predict(x_train, num_iteration=best_iter)
    val_pred = booster.predict(x_val, num_iteration=best_iter) if x_val is not None else None

    train_ndcg = _compute_ndcg_at_k(train_rows, train_pred, 3)
    val_ndcg = {}
    for k in config.ndcg_eval_at:
        if val_pred is not None:
            val_ndcg[k] = _compute_ndcg_at_k(val_rows, val_pred, k)

    # Feature importance (gain-based)
    importance_gain = booster.feature_importance(importance_type="gain")
    feature_importance = {
        name: float(importance_gain[i])
        for i, name in enumerate(FEATURE_NAMES)
    }
    # Sort by importance
    feature_importance = dict(
        sorted(feature_importance.items(), key=lambda kv: -kv[1])
    )

    result = TrainResult(
        best_iteration=int(best_iter),
        best_ndcg_at_3=best_ndcg_at_3,
        train_ndcg_at_3=float(train_ndcg),
        val_ndcg_at_1=float(val_ndcg.get(1, 0.0)),
        val_ndcg_at_3=float(val_ndcg.get(3, 0.0)),
        val_ndcg_at_5=float(val_ndcg.get(5, 0.0)),
        feature_importance=feature_importance,
        num_train_queries=len(train_groups),
        num_val_queries=len(val_groups),
    )

    return booster, result


def _compute_ndcg_at_k(rows: list[dict], scores: np.ndarray, k: int) -> float:
    """Compute mean NDCG@k across queries in `rows`."""
    # Group by query
    ndcg_values: list[float] = []
    cursor = 0
    by_query: dict[int, list[tuple[int, float]]] = {}
    for row in rows:
        by_query.setdefault(row["query_id"], []).append((row["label"], scores[cursor]))
        cursor += 1

    for items in by_query.values():
        # Sort by predicted score (descending), take top k
        ranked = sorted(items, key=lambda x: -x[1])[:k]
        # DCG@k
        dcg = sum(rel / np.log2(i + 2) for i, (rel, _) in enumerate(ranked))
        # IDCG@k (sort by true relevance desc, take top k)
        ideal = sorted(items, key=lambda x: -x[0])[:k]
        idcg = sum(rel / np.log2(i + 2) for i, (rel, _) in enumerate(ideal))
        if idcg > 0:
            ndcg_values.append(dcg / idcg)
        else:
            ndcg_values.append(1.0)

    return float(np.mean(ndcg_values)) if ndcg_values else 0.0


def save_model(booster, result: TrainResult, output_dir: Path) -> Path:
    """Save trained model + metadata to disk."""
    output_dir.mkdir(parents=True, exist_ok=True)
    model_path = output_dir / "ltr_model.txt"
    meta_path = output_dir / "ltr_training_report.json"

    booster.save_model(str(model_path))

    report = {
        "best_iteration": result.best_iteration,
        "best_ndcg_at_3": result.best_ndcg_at_3,
        "train_ndcg_at_3": result.train_ndcg_at_3,
        "val_ndcg_at_1": result.val_ndcg_at_1,
        "val_ndcg_at_3": result.val_ndcg_at_3,
        "val_ndcg_at_5": result.val_ndcg_at_5,
        "num_train_queries": result.num_train_queries,
        "num_val_queries": result.num_val_queries,
        "feature_importance": result.feature_importance,
        "feature_names": list(FEATURE_NAMES),
    }
    with open(meta_path, "w", encoding="utf-8") as f:
        json.dump(report, f, ensure_ascii=False, indent=2)

    return model_path


def load_model(model_path: Path):
    """Load trained LightGBM model from disk."""
    import lightgbm as lgb
    return lgb.Booster(model_file=str(model_path))


def main():
    """CLI: train LTR model from saved dataset."""
    import argparse

    from src.services.ltr.dataset import load_dataset

    parser = argparse.ArgumentParser()
    parser.add_argument("--dataset", type=str, default="ml/data/training/ltr_dataset.jsonl")
    parser.add_argument("--output", type=str, default="ml/data/models/ltr")
    parser.add_argument("--queries", type=int, default=None,
                        help="If set, regenerate dataset with N queries first")
    args = parser.parse_args()

    if args.queries:
        # Regenerate dataset
        from sqlalchemy import create_engine
        from sqlalchemy.orm import sessionmaker

        from src.config import get_settings
        from src.repositories.catalog import CatalogRepository
        from src.services.ltr.dataset import generate_dataset, save_dataset

        settings = get_settings()
        engine = create_engine(settings.database_url)
        session_local = sessionmaker(bind=engine)

        with session_local() as session:
            repo = CatalogRepository(session)
            variants = repo.list_active_variants()
            print(f"Generating {args.queries} queries from {len(variants)} variants...")
            rows, groups = generate_dataset(variants, n_queries=args.queries)
            save_dataset(rows, groups, Path(args.dataset).parent)
            print("Dataset regenerated.")

    print(f"Loading dataset {args.dataset}...")
    rows, group_sizes = load_dataset(Path(args.dataset))
    print(f"  {len(rows)} rows, {len(group_sizes)} queries")

    print("Training LightGBM LambdaRank model...")
    booster, result = train_model(rows, group_sizes)

    print()
    print("=" * 60)
    print("TRAINING REPORT")
    print("=" * 60)
    print(f"  Best iteration:        {result.best_iteration}")
    print(f"  Train NDCG@3:          {result.train_ndcg_at_3:.4f}")
    print(f"  Val   NDCG@1:          {result.val_ndcg_at_1:.4f}")
    print(f"  Val   NDCG@3:          {result.val_ndcg_at_3:.4f}")
    print(f"  Val   NDCG@5:          {result.val_ndcg_at_5:.4f}")
    print(f"  Train queries:         {result.num_train_queries}")
    print(f"  Val queries:           {result.num_val_queries}")
    print()
    print("Top 10 features by importance (gain):")
    for name, importance in list(result.feature_importance.items())[:10]:
        print(f"  {name:30s} {importance:>10.2f}")

    save_model(booster, result, Path(args.output))
    print(f"\nModel saved to {args.output}")


if __name__ == "__main__":
    main()
