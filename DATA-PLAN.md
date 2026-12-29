# Data Plan

## Context provenance
- `https://www.sevenrooms.com/explore/calarestaurant/reservations/create/search/` (user-supplied URL; flow tested live before building, per user instruction to test the flow first)
- `demo aisa banana ka client usi time close ho jaye` (prior user statement; demo must sell: guest flow + host dashboard in one screen journey, visibly labeled demo data)
- `database Sirf postgresql hi zaroori hai ya kuch or bhi lg jaye ga like firebase ya something else free wlaa` (prior user question; artifact includes an owner-facing database comparison panel answering it: PostgreSQL not mandatory, Firebase free tier works, Postgres recommended for transactional availability, this demo runs on built-in SQLite at zero cost)
- Assistant research accepted by user: guests/date/time/slots, seating area, table inventory, availability engine, guest form, occasion, special request, WhatsApp confirmation, admin dashboard, waitlist, walk-in, no-show.

## Tested sources
### SevenRooms Cala reservation page (user-supplied URL)
**Used by**: static venue facts + flow design (no runtime fetch)
**Test command**: `browser.open https://www.sevenrooms.com/explore/calarestaurant/reservations/create/search/`
**Sample output**: "Reservation at Cala Restaurant"; "Coral Towers Retail 9 & 10, Crescent Bay Emaar, Karachi, Sindh 75500"; "+92 300 1302252"; tabs "Reservations, Experiences"; fields "Guests, 2 Guests, Date, Time, All Times"; "Welcome to Cala"; "Before You Dine at Cala"; closed-day notice with "Other dates with availability"; About quote from Leslie Li.
**Processing**: Flow mirrored: guests -> date -> time slots -> seating/experience -> guest details -> confirmation. Address/phone shown verbatim. Closed-day handling becomes availability engine behavior.

### Web search: Cala Restaurant Karachi
**Used by**: hours + positioning
**Test command**: `browser.search "Cala Restaurant Karachi SevenRooms reservations hours address"`
**Sample output**: Hours Mon-Sun 19:00-00:00 (foodiespakistan.pk listing); fine-dining at Coral Towers Shop 9 & 10, Emaar Oceanfront DHA Phase 8.
**Processing**: Dinner slots 7:00 PM-11:30 PM every 30 min derived from 19:00-00:00 hours. Hours labeled as demo-configurable in admin settings copy, not asserted as final.

### Image search: Cala interior (hero)
**Used by**: client hero image, copied into client/src/assets/
**Test command**: `/opt/hatch/bin/image-search "Cala Restaurant Karachi Emaar Crescent Bay fine dining interior" --max-results 6` then curl preflight with cross-origin Referer
**Sample output**: Accepted: https://yaafta.com/files/uploads/restaurants/cala-restaurant-emaar-26c36f.webp (actual Cala cave interior, 200 OK image/webp, 680x453, 61.7KiB). Rejected: hospitalitysnapshots Cala (different Cala), corner.inc (watermark @pk.pakistan), generic oceanfront stock (not Cala).
**Processing**: Bytes copied into artifact-owned assets and imported; displayed at modest size matching source resolution; meaningful alt text.

## Long-term data behavior
- **Refresh policy**: No external refresh. Availability computed server-side from stored reservations + table inventory on every query.
- **Growth**: Reservations, waitlist entries accumulate; demo seed is idempotent and resettable from the host view. Demo rows visibly labeled DEMO.
- **Ordering**: Host list by date then time; slots chronological.
- **Time semantics**: Reservation date is a Karachi local calendar date (YYYY-MM-DD) plus slot label; created_at is an instant rendered viewer-local. Turn time 2 hours blocks overlapping slots for the same table.

## Rejected approaches
- **Tried**: Larger hero from foodiespakistan CDN locator (query-bearing, w=512)
  **Why rejected**: Smaller than the accepted yaafta image and query-bearing; accepted image is the actual Cala interior.
- **Tried**: Runtime fetch of SevenRooms availability
  **Why rejected**: No public API; demo must prove Imran's own engine replaces it. Availability is computed from the artifact database with double-booking prevention.
