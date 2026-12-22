"""
Strategy display order for FreqUI dropdowns.

Order follows https://freqtradestrategy.com/ leaderboard Return (high -> low),
tested on Binance spot, 1 Jun 2023 - 30 May 2025. Strategies not in the list
keep alphabetical order after the ranked ones.
"""

# Return ranking from freqtradestrategy.com (highest return first).
FREQTRADESTRATEGY_RETURN_RANK: tuple[str, ...] = (
    "ReinforcedAverageStrategy",  # +126.5%
    "AverageStrategy",  # +123.3%
    "MultiMa",  # +97.8%
    "AwesomeMacd",  # +87.8%
    "CustomStoplossWithPSAR",  # +83.6%
    "UniversalMACD",  # +74.7%
    "Supertrend",  # +68.3%
    "PatternRecognition",  # +62.5%
    "PowerTower",  # +39.8%
    "ADXMomentum",  # +32.5%
    "CombinedBinHAndCluc",  # +27.1%
    "MACDStrategy",  # +22.9%
    "InformativeSample",  # +17.0%
    "SwingHighToSky",  # +8.7%
    "BbandRsi",  # +7.9%
    "Simple",  # -9.4%
    "ClucMay72018",  # -12.6%
    "hlhb",  # -15.1%
    "Diamond",  # -16.3%
    "AdxSmas",  # -16.8%
    "Strategy004",  # -22.2%
    "Quickie",  # -24.7%
    "Strategy002",  # -25.9%
    "Strategy003",  # -39.0%
    "MACDStrategy_crossed",  # -43.5%
    "Strategy001",  # -46.3%
    "HourBasedStrategy",  # -52.5%
    "mabStra",  # -57.4%
    "BinHV27",  # -59.4%
    "CMCWinner",  # -60.2%
    "Strategy005",  # -62.0%
    "TDSequentialStrategy",  # -62.3%
    "Bandtastic",  # -75.1%
    "ASDTSRockwellTrading",  # -79.8%
    "ReinforcedQuickie",  # -79.8%
    "TechnicalExampleStrategy",  # -80.0%
    "SmoothOperator",  # -80.0%
    "TrendRiderStrategy",  # -80.0%
    "EMASkipPump",  # -80.1%
    "MultiRSI",  # -80.2%
    "CofiBitStrategy",  # -80.6%
)

_RANK_INDEX = {name: i for i, name in enumerate(FREQTRADESTRATEGY_RETURN_RANK)}
_UNRANKED = len(FREQTRADESTRATEGY_RETURN_RANK)


def strategy_sort_key(name: str) -> tuple[int, str]:
    """Sort key: freqtradestrategy.com Return rank, then name."""
    return (_RANK_INDEX.get(name, _UNRANKED), name)
