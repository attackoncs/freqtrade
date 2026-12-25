"""Runtime overrides that survive one config reload within the same process."""

from __future__ import annotations

from typing import Any

from freqtrade.enums import TRADE_MODES


_strategy_override: str | None = None
_state_override: str | None = None


def set_strategy_override(strategy: str | None) -> None:
    """
    Remember strategy chosen via API/UI for the next config reload only.

    Cleared when consumed by ``apply_strategy_selection`` so a later manual
    edit of config.json + ``/reload_config`` is not permanently shadowed.
    """
    global _strategy_override
    _strategy_override = strategy


def get_strategy_override() -> str | None:
    return _strategy_override


def set_state_override(state: str | None) -> None:
    """Remember bot state (running/paused/stopped) to preserve across one reload."""
    global _state_override
    _state_override = state.lower() if state else None


def get_state_override() -> str | None:
    return _state_override


def clear_strategy_override() -> None:
    global _strategy_override, _state_override
    _strategy_override = None
    _state_override = None


def consume_strategy_override() -> str | None:
    """Return and clear the one-shot strategy override."""
    global _strategy_override
    override = _strategy_override
    _strategy_override = None
    return override


def consume_state_override() -> str | None:
    """Return and clear the one-shot state override."""
    global _state_override
    override = _state_override
    _state_override = None
    return override


def apply_strategy_selection(config: dict[str, Any], args: dict[str, Any]) -> None:
    """
    Resolve which strategy (and preserved state) to run.

    Priority:
    1. One-shot runtime override (FreqUI / API switch) — consumed here without mutating args
    2. CLI --strategy when set
    3. config.json "strategy"
    """
    # A utility/backtest config load must not consume a pending trading reload.
    trading = "runmode" not in config or config["runmode"] in TRADE_MODES
    override = consume_strategy_override() if trading else None
    if override:
        config["strategy"] = override
    elif args.get("strategy") or not config.get("strategy"):
        config.update({"strategy": args.get("strategy")})

    state_override = consume_state_override() if trading else None
    if state_override:
        config["initial_state"] = state_override
