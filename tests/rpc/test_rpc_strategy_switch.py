"""Tests for strategy switch RPC path (review3 §5.1)."""

from __future__ import annotations

import json
from copy import deepcopy

import pytest
import rapidjson

from freqtrade.configuration.runtime_overrides import (
    apply_strategy_selection,
    clear_strategy_override,
    get_state_override,
    get_strategy_override,
    set_strategy_override,
)
from freqtrade.enums import RunMode, State
from freqtrade.rpc import RPC, RPCException
from tests.conftest import CURRENT_TEST_STRATEGY, get_patched_freqtradebot


@pytest.fixture(autouse=True)
def _clear_override():
    clear_strategy_override()
    yield
    clear_strategy_override()


def test_strategy_override_is_single_use():
    # T4: reuse the SAME args dict across two reloads (as Worker._init does).
    set_strategy_override("SwitchMe")
    assert get_strategy_override() == "SwitchMe"

    config: dict = {"strategy": "FromFile"}
    args: dict = {}
    apply_strategy_selection(config, args)
    assert config["strategy"] == "SwitchMe"
    assert "strategy" not in args
    assert get_strategy_override() is None

    config2: dict = {"strategy": "EditedOnDisk"}
    apply_strategy_selection(config2, args)
    assert config2["strategy"] == "EditedOnDisk"

    # With CLI --strategy pinned: 1st reload uses override, 2nd restores CLI priority.
    cli_args: dict = {"strategy": "CliStrat"}
    set_strategy_override("SwitchMe2")
    cfg_a: dict = {"strategy": "FromFile"}
    apply_strategy_selection(cfg_a, cli_args)
    assert cfg_a["strategy"] == "SwitchMe2"
    assert cli_args["strategy"] == "CliStrat"

    cfg_b: dict = {"strategy": "FromFile"}
    apply_strategy_selection(cfg_b, cli_args)
    assert cfg_b["strategy"] == "CliStrat"


def test_rpc_switch_strategy_rejects_futures_on_spot(default_conf, mocker, tmp_path):
    conf = deepcopy(default_conf)
    conf["strategy"] = CURRENT_TEST_STRATEGY
    conf["trading_mode"] = "spot"
    cfg_path = tmp_path / "config.json"
    cfg_path.write_text(
        json.dumps({"strategy": CURRENT_TEST_STRATEGY, "exchange": {"name": "binance"}}),
        encoding="utf-8",
    )
    conf["config_files"] = [str(cfg_path)]

    ftbot = get_patched_freqtradebot(mocker, conf)
    ftbot.state = State.RUNNING
    rpc = RPC(ftbot)

    with pytest.raises(RPCException, match="Strategy switch rejected"):
        rpc._rpc_switch_strategy("StrategyTestV3Futures")

    assert ftbot.state == State.RUNNING
    assert get_strategy_override() is None
    on_disk = json.loads(cfg_path.read_text(encoding="utf-8"))
    assert on_disk["strategy"] == CURRENT_TEST_STRATEGY


def test_rpc_switch_strategy_persists_atomically_and_reloads(default_conf, mocker, tmp_path):
    conf = deepcopy(default_conf)
    conf["strategy"] = CURRENT_TEST_STRATEGY
    conf["initial_state"] = "running"
    conf["timeframe"] = "5m"

    primary = tmp_path / "config.json"
    secrets = tmp_path / "secrets.json"
    primary.write_text(
        rapidjson.dumps(
            {
                "strategy": CURRENT_TEST_STRATEGY,
                "timeframe": "5m",
                "exchange": {"name": "binance", "pair_whitelist": ["ETH/BTC"]},
            }
        ),
        encoding="utf-8",
    )
    # Last-loaded override file (config_files[0]) must NOT be mutated by strategy switch.
    secrets.write_text(
        rapidjson.dumps({"exchange": {"key": "secret-value"}}),
        encoding="utf-8",
    )
    conf["config_files"] = [str(secrets), str(primary)]

    ftbot = get_patched_freqtradebot(mocker, conf)
    ftbot.state = State.PAUSED
    rpc = RPC(ftbot)

    res = rpc._rpc_switch_strategy(CURRENT_TEST_STRATEGY, timeframe="15m")
    assert res["strategy"] == CURRENT_TEST_STRATEGY
    assert res["timeframe"] == "15m"
    assert res["strategy_timeframe"] == "5m"
    assert res["timeframe_overridden"] is True
    assert res["previous_state"] == "PAUSED"
    # T3: preserve PAUSED state across reload even when initial_state=running.
    assert res["reload_state"] == "PAUSED"
    assert get_state_override() == "paused"
    assert res["persisted"] is True
    assert ftbot.state == State.RELOAD_CONFIG
    assert get_strategy_override() == CURRENT_TEST_STRATEGY

    primary_raw = rapidjson.loads(primary.read_text(encoding="utf-8"))
    secrets_raw = rapidjson.loads(secrets.read_text(encoding="utf-8"))
    assert primary_raw["strategy"] == CURRENT_TEST_STRATEGY
    assert primary_raw["timeframe"] == "15m"
    assert "key" not in primary_raw.get("exchange", {})
    assert secrets_raw == {"exchange": {"key": "secret-value"}}


def test_rpc_switch_strategy_rejects_shadowed_overlay_without_mutating(
    default_conf, mocker, tmp_path
):
    """T2: never mutate overlay/shared files; reject before writing if merged config diverges."""
    conf = deepcopy(default_conf)
    conf["strategy"] = CURRENT_TEST_STRATEGY
    primary = tmp_path / "config.json"
    overlay = tmp_path / "overlay.json"
    primary.write_text(
        rapidjson.dumps({"strategy": CURRENT_TEST_STRATEGY, "timeframe": "5m"}),
        encoding="utf-8",
    )
    overlay.write_text(rapidjson.dumps({"timeframe": "1h"}), encoding="utf-8")
    conf["config_files"] = [str(overlay), str(primary)]

    ftbot = get_patched_freqtradebot(mocker, conf)
    ftbot.state = State.RUNNING
    rpc = RPC(ftbot)

    with pytest.raises(RPCException, match="shadowed by another config file"):
        rpc._rpc_switch_strategy(CURRENT_TEST_STRATEGY, timeframe="15m")
    assert ftbot.state == State.RUNNING
    assert rapidjson.loads(primary.read_text(encoding="utf-8"))["timeframe"] == "5m"
    assert rapidjson.loads(overlay.read_text(encoding="utf-8"))["timeframe"] == "1h"


def test_rpc_switch_strategy_preserves_symlink_and_mode(default_conf, mocker, tmp_path):
    """T2/N13: atomic write follows symlink target and preserves file permissions."""
    import stat

    conf = deepcopy(default_conf)
    conf["strategy"] = CURRENT_TEST_STRATEGY
    real_cfg = tmp_path / "real_config.json"
    link_cfg = tmp_path / "config.json"
    real_cfg.write_text(
        rapidjson.dumps({"strategy": CURRENT_TEST_STRATEGY, "timeframe": "5m"}),
        encoding="utf-8",
    )
    real_cfg.chmod(0o644)
    link_cfg.symlink_to(real_cfg)
    conf["config_files"] = [str(link_cfg)]

    ftbot = get_patched_freqtradebot(mocker, conf)
    rpc = RPC(ftbot)
    res = rpc._rpc_switch_strategy(CURRENT_TEST_STRATEGY, timeframe="15m")
    assert res["persisted"] is True
    assert link_cfg.is_symlink()
    assert stat.S_IMODE(real_cfg.stat().st_mode) == 0o644
    assert rapidjson.loads(real_cfg.read_text(encoding="utf-8"))["timeframe"] == "15m"


def test_rpc_switch_strategy_rejects_without_config_when_tf_set(default_conf, mocker):
    conf = deepcopy(default_conf)
    conf["strategy"] = CURRENT_TEST_STRATEGY
    conf.pop("config_files", None)

    ftbot = get_patched_freqtradebot(mocker, conf)
    rpc = RPC(ftbot)

    with pytest.raises(RPCException, match="No writable config file"):
        rpc._rpc_switch_strategy(CURRENT_TEST_STRATEGY, timeframe="15m")
    assert ftbot.state != State.RELOAD_CONFIG


def test_rpc_switch_strategy_rejects_during_reload(default_conf, mocker, tmp_path):
    conf = deepcopy(default_conf)
    conf["strategy"] = CURRENT_TEST_STRATEGY
    cfg_path = tmp_path / "config.json"
    cfg_path.write_text(
        rapidjson.dumps({"strategy": CURRENT_TEST_STRATEGY}),
        encoding="utf-8",
    )
    conf["config_files"] = [str(cfg_path)]

    ftbot = get_patched_freqtradebot(mocker, conf)
    ftbot.state = State.RELOAD_CONFIG
    rpc = RPC(ftbot)

    with pytest.raises(RPCException, match="already in progress"):
        rpc._rpc_switch_strategy(CURRENT_TEST_STRATEGY)


def test_rpc_switch_strategy_reads_jsonc(default_conf, mocker, tmp_path):
    conf = deepcopy(default_conf)
    conf["strategy"] = CURRENT_TEST_STRATEGY
    cfg_path = tmp_path / "config.json"
    cfg_path.write_text(
        '{\n  // comment\n  "strategy": "'
        + CURRENT_TEST_STRATEGY
        + '",\n  "timeframe": "5m",\n}\n',
        encoding="utf-8",
    )
    conf["config_files"] = [str(cfg_path)]

    ftbot = get_patched_freqtradebot(mocker, conf)
    rpc = RPC(ftbot)
    res = rpc._rpc_switch_strategy(CURRENT_TEST_STRATEGY, timeframe="15m")
    assert res["persisted"] is True
    loaded = rapidjson.loads(cfg_path.read_text(encoding="utf-8"))
    assert loaded["timeframe"] == "15m"


def test_rpc_switch_strategy_does_not_mutate_exchange_on_reject(default_conf, mocker, tmp_path):
    """T1: pre-validation must not leave live exchange startup candle count mutated."""
    from freqtrade.exceptions import OperationalException

    conf = deepcopy(default_conf)
    conf["strategy"] = CURRENT_TEST_STRATEGY
    conf["original_config"] = deepcopy(default_conf)
    conf["original_config"].pop("stoploss", None)
    cfg_path = tmp_path / "config.json"
    cfg_path.write_text(
        rapidjson.dumps({"strategy": CURRENT_TEST_STRATEGY, "timeframe": "5m"}),
        encoding="utf-8",
    )
    conf["config_files"] = [str(cfg_path)]

    ftbot = get_patched_freqtradebot(mocker, conf)
    ftbot.exchange._startup_candle_count = 7
    ftbot.exchange.required_candle_call_count = 1

    def _mutate_and_fail(trial_cfg):
        ftbot.exchange._startup_candle_count = 999
        ftbot.exchange.required_candle_call_count = 42
        raise OperationalException("too many startup candles")

    mocker.patch.object(ftbot.exchange, "validate_config", side_effect=_mutate_and_fail)
    rpc = RPC(ftbot)

    with pytest.raises(RPCException, match="Strategy switch rejected"):
        rpc._rpc_switch_strategy(CURRENT_TEST_STRATEGY, timeframe="15m")
    assert ftbot.exchange._startup_candle_count == 7
    assert ftbot.exchange.required_candle_call_count == 1


@pytest.mark.parametrize("state", [State.RUNNING, State.PAUSED, State.STOPPED])
def test_switch_worker_preserves_shared_config_and_state(default_conf, mocker, tmp_path, state):
    from freqtrade.worker import Worker
    from tests.conftest import get_args, patch_freqtradebot

    primary = tmp_path / "config.json"
    shared = tmp_path / "shared.json"
    data = deepcopy(default_conf)
    for key in (
        "datadir",
        "user_data_dir",
        "original_config",
        "runmode",
        "candle_type_def",
        "fiat_display_currency",
        "trading_mode",
        "margin_mode",
        "stoploss",
    ):
        data.pop(key, None)
    data.update(strategy_path=str(tmp_path), initial_state="running", verbosity=0)
    shared.write_text(json.dumps(data))
    primary.write_text(json.dumps({"add_config_files": [shared.name]}))
    (tmp_path / "local.py").write_text(
        "from tests.strategy.strats.strategy_test_v3 import StrategyTestV3 as Base\n"
        "class StrategyTestV3(Base): pass\n"
        "class Good(Base): pass\n"
        "class Bad(Base): stoploss = 0.0\n"
        "class Fixed(Base):\n"
        "    @property\n"
        "    def timeframe(self): return '5m'\n"
    )
    patch_freqtradebot(mocker, default_conf)
    args = get_args(
        ["trade", "--config", str(primary), "--userdir", str(tmp_path), "--db-url", "sqlite://"]
    )
    worker = Worker(args)
    worker.freqtrade.state = state
    rpc = RPC(worker.freqtrade)
    with pytest.raises(RPCException, match="stoploss"):
        rpc._rpc_switch_strategy("Bad", timeframe="15m")

    with pytest.raises(RPCException, match="read-only"):
        rpc._rpc_switch_strategy("Fixed", timeframe="15m")

    rpc._rpc_switch_strategy("Good", timeframe="15m")
    other = {"runmode": RunMode.OTHER, "strategy": "Other"}
    apply_strategy_selection(other, {})
    assert other == {"runmode": RunMode.OTHER, "strategy": "Other"}
    assert shared.read_text() == json.dumps(data)
    assert json.loads(primary.read_text())["strategy"] == "Good"
    worker._reconfigure()
    assert worker.freqtrade.state == state
    assert worker.freqtrade.strategy.get_strategy_name() == "Good"
    assert worker.freqtrade.strategy.timeframe == "15m"

    edited = json.loads(primary.read_text())
    edited["strategy"] = CURRENT_TEST_STRATEGY
    primary.write_text(json.dumps(edited))
    with pytest.raises(RPCException, match="changed"):
        RPC(worker.freqtrade)._rpc_switch_strategy("Good", timeframe="5m")
    assert json.loads(primary.read_text()) == edited
    worker._reconfigure()
    assert worker.freqtrade.strategy.get_strategy_name() == CURRENT_TEST_STRATEGY

    # A state command between switch and reload must not leave a stale override behind.
    rpc = RPC(worker.freqtrade)
    rpc._rpc_switch_strategy("Good", timeframe="15m")
    rpc._rpc_stop()
    assert get_state_override() == "stopped"
    rpc._rpc_pause()
    assert get_state_override() == "paused"
    rpc._rpc_start()
    assert get_state_override() == "running"
    rpc._rpc_stop()
    assert worker.freqtrade.state == State.RELOAD_CONFIG
    worker._reconfigure()
    assert worker.freqtrade.state == State.STOPPED
    assert get_state_override() is get_strategy_override() is None


@pytest.mark.parametrize("failure", ["env", "db", "missing"])
def test_switch_rejects_before_persistence(default_conf, mocker, tmp_path, monkeypatch, failure):
    primary = tmp_path / "config.json"
    primary.write_text(json.dumps({"strategy": CURRENT_TEST_STRATEGY, "timeframe": "5m"}))
    before = primary.read_bytes()
    default_conf["config_files"] = [str(primary)]
    ftbot = get_patched_freqtradebot(mocker, default_conf)
    ftbot.state = State.PAUSED
    if failure == "env":
        monkeypatch.setenv("FREQTRADE__TIMEFRAME", "1h")
    elif failure == "db":
        mocker.patch("freqtrade.rpc.rpc.Trade.get_open_trade_count", side_effect=RuntimeError)
    else:
        ftbot.config["config_files"].insert(0, str(tmp_path / "missing.json"))

    with pytest.raises(RuntimeError if failure == "db" else RPCException):
        RPC(ftbot)._rpc_switch_strategy(CURRENT_TEST_STRATEGY, timeframe="15m")
    assert primary.read_bytes() == before
    assert ftbot.state == State.PAUSED
    assert get_state_override() is get_strategy_override() is None
