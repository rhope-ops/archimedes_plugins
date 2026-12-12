from hypothesis import given, strategies as st
from unittest import mock

from src import rates_client


@given(st.floats(min_value=0, max_value=1e9), st.floats(min_value=0.01, max_value=100))
def test_convert_property(amount, rate):
    with mock.patch.object(rates_client, "fetch_rates", return_value={"USD": rate}):
        assert rates_client.convert(amount, "EUR", "USD") == round(amount * rate, 2)


@given(st.dictionaries(st.text(min_size=3, max_size=3), st.floats(0.01, 100), min_size=1))
def test_cache_property(rates):
    rates_client._CACHE.clear()
    with mock.patch("urllib.request.urlopen") as op:
        op.return_value.__enter__.return_value.read.return_value = b"{}"
        rates_client._CACHE["EUR"] = (10**12, rates)
        assert rates_client.fetch_rates("EUR") == rates
