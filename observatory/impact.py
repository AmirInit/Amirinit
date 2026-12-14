"""Compare the public calendar with runs missing one active day."""
from .life import step


def strongest_day(states):
    """Return the removed day and per-generation differences, or None for no activity."""
    if not states or not states[0]:
        return None

    best = None
    # Sorting by (week, weekday) keeps the earliest day when final scores tie.
    for day in sorted(states[0]):
        edited = states[0] - {day}
        differences = [1]
        for original in states[1:]:
            edited = step(edited)
            differences.append(len(original ^ edited))
        if best is None or differences[-1] > best[1][-1]:
            best = day, differences
    return best
