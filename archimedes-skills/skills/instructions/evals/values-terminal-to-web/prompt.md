---
tags: [instructions]
max_turns: 10
timeout_seconds: 400
allowed_tools: [Read, Glob, Grep, Skill]
---

Our help desk needs a reply they can paste to a customer who wants to connect a new server to Kestrel Backup. Facts: on the server, the customer runs `kestrel pair` in a terminal. The command prints a 10-character pairing token and then keeps running while it waits. Then, in a browser, on the Kestrel portal, page Devices, they click Add device, type the token into the field Pairing token, and click Link. Linking takes 1 to 3 minutes; the page shows Linking and then Linked. If the customer stops the command or closes the terminal before the page shows Linked, the pairing fails and the token can't be used again. Keep it friendly, they're not admins.
