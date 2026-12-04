import unittest
from main import Request,summary,health
class AnalyticsTest(unittest.TestCase):
    def test_separate_groups(self):
        base={"dataset":"spot","grade":"M30","unit":"INR/q","price":5000,"date":"2025-01-01"}
        out=summary(Request(records=[base,dict(base,price=5100),dict(base,grade="S30")]))
        self.assertFalse(out["model_generated"])
        self.assertEqual(len(out["groups"]),2)
        self.assertEqual(out["groups"][0]["mean"],5050)
        self.assertFalse(health()["model_connected"])
if __name__=="__main__":unittest.main()
