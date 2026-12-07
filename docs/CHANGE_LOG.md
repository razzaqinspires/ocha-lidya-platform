## v1.10.62 — Public rental web store
- Add responsive web store frontend under web-store/ and a read-only Vercel catalog endpoint at api/store/plans.js.
- Use catalog defaults verified from src/rental/catalog.js: Mini Rp5,000 (30 days, 120 daily quota, 50 members), Standard Rp10,000 (30 days, 350 daily quota, 200 members), Pro Rp20,000 (30 days, 1,000 daily quota, 1,000 members).
- Route package CTAs to public WhatsApp support and continue established private .sewa checkout.
- Do not expose runtime JSONL, owner-adjusted private plan configuration, payment verification or subscription activation.
- Keep public web frontend isolated from the Baileys bot runtime.
