# Ocha Lidya Rental Web Store

## Scope
This is a static Vercel frontend with a read-only public catalog endpoint. It runs separately from Baileys and does not access bot JSONL storage.

## Catalog
GET /api/store/plans publishes defaults verified from src/rental/catalog.js:

| Plan | Price | Duration | Daily quota | Group members |
| --- | ---: | ---: | ---: | ---: |
| Mini | Rp5.000 | 30 days | 120 | 50 |
| Standard | Rp10.000 | 30 days | 350 | 200 |
| Pro | Rp20.000 | 30 days | 1,000 | 1,000 |

Owner-adjusted plans are held in private runtime JSONL and are not exposed. Update api/store/plans.js intentionally if public display pricing changes.

## Checkout and payment
Plan CTAs open WhatsApp with a selected-plan message. Customers then use the existing private .sewa checkout. Group-admin validation, order persistence, payment-method selection, payment evidence and owner approval remain in the bot. No public endpoint marks an order paid or activates a tenant.

## Deployment
The Vercel project root is repository root. This deployment does not start the WhatsApp bot and requires no bot credentials.

## Support contact
web-store/app.js contains the public WhatsApp support contact. Verify its authorization before advertising the URL.