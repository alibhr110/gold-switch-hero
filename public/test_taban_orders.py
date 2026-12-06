"""آزمون سفارش‌ها بدون اتصال به کارگزاری یا ارسال معامله واقعی."""
import ast
import importlib.util
from pathlib import Path
import sys
import threading
import types
import unittest

BOT_PATH = Path(__file__).with_name("taban_bot.py")
sys.path.insert(0, str(BOT_PATH.parent))
SPEC = importlib.util.spec_from_file_location("taban_bot_under_test", BOT_PATH)
assert SPEC and SPEC.loader
bot_module = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(bot_module)


class BotOrderTests(unittest.TestCase):
    def session(self, quantities, rounds=2, cancellation=True):
        tree = ast.parse(Path(__file__).with_name("taban_bot.py").read_text())
        nodes = [node for node in tree.body if isinstance(node, ast.ClassDef)
                 and node.name == "BrokerSession"]
        scope = {
            "DRY_RUN": False, "MAX_FILL_ROUNDS": rounds,
            "REORDER_WAIT_SECONDS": 10,
            "time": types.SimpleNamespace(sleep=lambda seconds: None),
            "resolve_isin": lambda symbol: "TEST",
            "ladder": lambda symbol, side, quantity: [(99, quantity)],
        }
        exec(compile(ast.Module(body=nodes, type_ignores=[]), "bot", "exec"), scope)
        session = scope["BrokerSession"].__new__(scope["BrokerSession"])
        session.lock = threading.Lock()
        session.label = "آزمون"
        values = iter(quantities)
        session.holding_qty = lambda symbol: next(values)
        sent, canceled = [], []

        def send(isin, side, price, quantity):
            sent.append(quantity)
            return str(len(sent)), None

        session.send_one = send
        session.cancel_order = lambda order_id: canceled.append(order_id) or cancellation
        return session, sent, canceled

    def order(self, session):
        return session.place({"symbol": "عیار", "side": "buy", "quantity": 137,
                              "price": 100, "position_before": 20,
                              "source": "bot:initial"}, [], 1)

    def test_actual_volume_and_fill_during_cancellation(self):
        session, sent, canceled = self.session([80, 90, 157])
        self.order(session)
        self.assertEqual(sent, [137, 67])
        self.assertEqual(canceled, ["1"])

    def test_invalid_snapshot_cancels_then_waits_for_valid_quantity(self):
        session, sent, canceled = self.session([None, 20, 20])
        self.order(session)
        self.assertEqual(canceled, ["1"])
        self.assertEqual(sent, [137, 137])

    def test_invalid_snapshot_never_authorizes_replacement(self):
        session, sent, canceled = self.session([None], rounds=1)
        self.order(session)
        self.assertEqual(canceled, ["1"])
        self.assertEqual(sent, [137])

    def test_failed_cancellation_never_authorizes_replacement(self):
        session, sent, canceled = self.session([20], rounds=1, cancellation=False)
        self.order(session)
        self.assertEqual(canceled, ["1"])
        self.assertEqual(sent, [137])

    def test_absent_symbol_in_valid_portfolio_is_zero(self):
        session, _, _ = self.session([])
        namespace = session.holding_qty.__globals__
        # تابع اصلی، بدون جایگزین آزمون، از کلاس خوانده می‌شود.
        original = type(session).holding_qty
        original.__globals__.update({"_tse_norm": lambda value: value,
                                     "find_rows": lambda payload: payload["Data"]})
        session.urls = {"portfolio": "test"}
        session.get = lambda url: types.SimpleNamespace(
            status_code=200, json=lambda: {"IsSuccessfull": True, "Data": []})
        self.assertEqual(original(session, "عیار"), 0)


class PortfolioValueTests(unittest.TestCase):
    def test_market_value_uses_last_trade_not_average_purchase(self):
        holding = bot_module.portfolio_holding({
            "SymbolFa": "عیار", "RemainQuantity": 10,
            "AveragePrice": 100, "LastTradePrice": 130,
            "TotalRemainPrice": 1000,
        })
        self.assertEqual(holding["marketPrice"], 130)
        self.assertEqual(holding["value"], 1300)
        self.assertEqual(holding["averagePrice"], 100)
        self.assertEqual(holding["costValue"], 1000)

    def test_purchase_cost_is_not_used_as_market_value(self):
        holding = bot_module.portfolio_holding({
            "SymbolFa": "عیار", "RemainQuantity": 10,
            "AveragePrice": 100, "TotalRemainPrice": 1000,
        })
        self.assertIsNone(holding["marketPrice"])
        self.assertIsNone(holding["value"])
        self.assertEqual(holding["costValue"], 1000)


class BrokerOrderIdTests(unittest.TestCase):
    def setUp(self):
        self.previous_dry_run = bot_module.DRY_RUN
        bot_module.DRY_RUN = False

    def tearDown(self):
        bot_module.DRY_RUN = self.previous_dry_run

    def session_with_response(self, payload):
        session = bot_module.BrokerSession.__new__(bot_module.BrokerSession)
        session.label = "آزمون"
        session.urls = {"order": "test"}
        session.post = lambda url, body: types.SimpleNamespace(status_code=200, json=lambda: payload)
        return session

    def test_order_id_inside_data_list_is_accepted(self):
        session = self.session_with_response({"IsSuccessfull": True, "Data": [{"OrderId": 12345}]})
        self.assertEqual(session.send_one("TEST", "buy", 100, 10), ("12345", None))

    def test_success_without_order_id_requires_manual_check(self):
        session = self.session_with_response({"IsSuccessfull": True, "Data": []})
        broker_id, error = session.send_one("TEST", "buy", 100, 10)
        self.assertIsNone(broker_id)
        self.assertIn("UNCERTAIN:", error)


if __name__ == "__main__":
    unittest.main()
