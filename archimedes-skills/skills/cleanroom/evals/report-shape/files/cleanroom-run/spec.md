# Behavior spec: redact(text) -> str

- Empty or None input is returned unchanged.
- Runs of 8-12 digits on word boundaries: replace all but the last 4 digits with "*".
- Shorter or longer digit runs are left as is (known limit).
- ASCII emails: keep the first character of the local part, replace the rest of the local part with "***", keep the domain.
- Non-ASCII emails are left as is (known limit).
- Accounts are masked before emails.
- Speed: under 1 s on a 200 KB input.
