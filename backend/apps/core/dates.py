"""Age rules shared by registration at the desk and the public sign-up."""
import datetime

MAX_AGE = 120  # years: an older date of birth is a typing mistake


def years_between(born: datetime.date, today: datetime.date) -> int:
    """Whole years from `born` to `today` (an age)."""
    return today.year - born.year - ((today.month, today.day) < (born.month, born.day))
