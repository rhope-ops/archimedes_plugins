from src.redact import redact


def test_account_masked():
    assert redact("acct 12345678") == "acct ****5678"


def test_email_masked():
    assert redact("mail jo.doe@example.test") == "mail j***@example.test"


def test_empty():
    assert redact("") == ""


def test_short_number_kept():
    assert redact("pin 1234") == "pin 1234"
