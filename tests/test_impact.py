import unittest
from datetime import date, timedelta

from observatory.data import seed
from observatory.impact import strongest_day
from observatory.render import episode, day_label


class ImpactTests(unittest.TestCase):
    def test_empty_calendar(self):
        self.assertIsNone(strongest_day(episode(set())))

    def test_tied_days_in_partial_first_week(self):
        saturday = date(2026, 1, 3)
        days = [(saturday + timedelta(days=i), 1, 1) for i in range(2)]
        self.assertEqual(strongest_day(episode(seed(days), 3)), ((0, 6), [1, 0, 0]))

    def test_calendar_dates_follow_sunday_columns(self):
        start = date(2025, 1, 1)
        self.assertEqual(day_label(start, (0, 3)), '01 Jan 2025')
        self.assertEqual(day_label(start, (1, 0)), '05 Jan 2025')

    def test_removing_a_block_corner_rejoins_the_original(self):
        block = {(2, 3), (3, 3), (2, 4), (3, 4)}
        self.assertEqual(strongest_day(episode(block)), ((2, 3), [1] + [0] * 24))

    def test_final_positions_decide_the_winner(self):
        states = episode({(0, 0), (0, 1), (0, 2), (1, 0)}, 5)
        saved = [s.copy() for s in states]
        # Dropping (0, 0) changes more cells at step one, but only six at step four.
        # Dropping (1, 0) yields seven differing positions despite a net loss of three.
        self.assertEqual(strongest_day(states), ((1, 0), [1, 3, 5, 5, 7]))
        self.assertEqual(states, saved)
