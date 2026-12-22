import unittest
from validate_trivia_bank import validate
def row(i=1):
    return dict(prompt=f"Synthetic prompt number {i}",options=["A","B","C","D"],correct_option=1,explanation="A synthetic explanation",source_url="https://example.com/source",category="Test",era="classic" if i<=310 else "modern",reviewed_at="2026-12-22T12:00:00Z")
class TestBank(unittest.TestCase):
    def test_launch(self):self.assertEqual(validate([row(i) for i in range(1,366)],launch=True),dict(classic=310,modern=55))
    def test_duplicate(self):
        with self.assertRaises(ValueError):validate([row(),row()])
    def test_existing(self):
        with self.assertRaises(ValueError):validate([row()],["  SYNTHETIC prompt number 1  "])
    def test_answer_and_options(self):
        for changes in [{"correct_option":True},{"correct_option":5},{"options":["A"," a ","B","C"]},{"source_url":"http://example.com"},{"reviewed_at":"2026-12-22"}]:
            with self.subTest(changes=changes),self.assertRaises(ValueError):validate([{**row(),**changes}])
    def test_short_launch(self):
        with self.assertRaises(ValueError):validate([row()],launch=True)
if __name__=="__main__":unittest.main()
