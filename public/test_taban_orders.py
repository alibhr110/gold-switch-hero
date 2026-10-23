"""آزمون سفارش‌ها بدون اتصال به کارگزاری یا ارسال معامله واقعی."""
import ast
from pathlib import Path
import threading
import types
import unittest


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


if __name__ == "__main__":
    unittest.main()