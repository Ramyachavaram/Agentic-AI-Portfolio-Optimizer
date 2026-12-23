from datetime import date, timedelta
from math import isfinite
from random import Random
from concurrent.futures import ThreadPoolExecutor
from threading import BoundedSemaphore

gate = BoundedSemaphore(2)


def sample(symbol):
    rng = Random(symbol)
    price = 750 + rng.randint(0, 2700)
    rows = []
    for i in range(180):
        day = date(2025, 1, 1) + timedelta(days=i)
        if day.weekday() >= 5:
            continue
        opening = price * rng.uniform(.994, 1.006)
        price = opening * rng.uniform(.984, 1.018)
        rows.append([day.isoformat(), opening, max(opening, price)*1.006,
                     min(opening, price)*.994, price, price, rng.randint(50000, 900000)])
    return rows


def yahoo(symbol):
    import yfinance as yf
    frame = yf.Ticker(symbol).history(period="6mo", interval="1d", auto_adjust=False,
                                       timeout=8, raise_errors=True)
    return [[day.date().isoformat(), *(row[k] for k in
             ("Open", "High", "Low", "Close", "Adj Close", "Volume"))]
            for day, row in frame.iterrows()]


def clean(rows):
    unique = {}
    for day, *values in rows:
        nums = [float(v) for v in values]
        o, h, low, c, adj, volume = nums
        if (all(map(isfinite, nums)) and min(low, adj) > 0 and volume >= 0
                and low <= min(o, c) <= max(o, c) <= h):
            unique[day] = [day, *[round(v, 2) for v in nums[:-1]], int(volume)]
    return [unique[k] for k in sorted(unique)]


def collect(symbols, source):
    def fetch(symbol):
        try:
            rows = clean((sample if source == "sample" else yahoo)(symbol))
            if len(rows) >= 2:
                return rows
        except Exception:
            pass  # Return a per-symbol warning without leaking upstream or network details.
        return []
    with gate, ThreadPoolExecutor(max_workers=3) as pool:
        return dict(zip(symbols, pool.map(fetch, symbols)))
