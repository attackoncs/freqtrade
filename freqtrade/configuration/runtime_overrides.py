"""Runtime overrides that survive config reload within the same process."""

from __future__ import annotations

from typing import Any


_strategy_override: str | None = None


def set_strategy_override(strategy: str | None) -> None:
    """Remember strategy chosen via API/UI until process exit."""
    global _strategy_override
    _strategy_override = strategy


def get_strategy_override() -> str | None:
    return _strategy_override


def apply_strategy_selection(config: dict[str, Any], args: dict[str, Any]) -> None:
    """
    Resolve which strategy to run.

    Priority:
    1. Runtime override (FreqUI / API switch)
    2. CLI --strategy when set
    3. config.json "strategy"
    """
    override = get_strategy_override()
    if override:
        args["strategy"] = override
        config["strategy"] = override
        return

    if args.get("strategy") or not config.get("strategy"):
        config.update({"strategy": args.get("strategy")})
