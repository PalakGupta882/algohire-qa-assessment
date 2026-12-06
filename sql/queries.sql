-- =====================================================================================
-- Part 5: SQL data verification (PostgreSQL)
-- Runs as one script on dbfiddle.uk / db-fiddle.com (PostgreSQL 15+) or locally with `npm run sql`.
-- "Now" is treated as 2026-03-01 00:00. A stay is the half-open range [checkin, checkout):
-- the checkout day is free again, so two bookings overlap when a.checkin < b.checkout AND b.checkin < a.checkout.
-- Real outputs of every query: evidence/sql/query-output.txt
-- =====================================================================================

-- ---------- 0. Schema and data exactly as provided ----------
CREATE TABLE rooms (id INT PRIMARY KEY, room_number TEXT, room_type TEXT, beds INT, price_per_night INT, accessible BOOLEAN);
CREATE TABLE guests (id INT PRIMARY KEY, firstname TEXT, lastname TEXT, email TEXT, phone TEXT, created_at DATE);
CREATE TABLE bookings (id INT PRIMARY KEY, room_id INT, guest_id INT, checkin DATE, checkout DATE, totalprice INT, depositpaid BOOLEAN, status TEXT, created_at TIMESTAMP);
CREATE TABLE payments (id INT PRIMARY KEY, booking_id INT, amount INT, kind TEXT, status TEXT, paid_at TIMESTAMP);
CREATE TABLE messages (id INT PRIMARY KEY, guest_id INT, subject TEXT, created_at TIMESTAMP, is_read BOOLEAN);

INSERT INTO rooms VALUES
(1,'101','Single',1,2500,FALSE),
(2,'102','Double',2,4000,TRUE),
(3,'103','Twin',2,3800,FALSE),
(4,'201','Family',4,6500,TRUE),
(5,'202','Suite',2,NULL,FALSE),
(6,'101','Double',2,4000,FALSE),
(7,'203','Single',1,0,FALSE);

INSERT INTO guests VALUES
(1,'Rahul','Verma','rahul.verma@example.com','9800000001','2026-01-04'),
(2,'Meera','Nair','meera.nair@example.com','9800000002','2026-01-09'),
(3,'Arjun','Mehta','arjun.mehta@example.com',NULL,'2026-01-15'),
(4,'Rahul','Verma','Rahul.Verma@example.com','9800000001','2026-01-20'),
(5,'Fatima','Khan','fatima.khanexample.com','9800000005','2026-02-01'),
(6,'Daniel','Joseph','daniel.joseph@example.com','9800000006','2026-02-11'),
(7,'Priya','Iyer','priya.iyer@example.com','9800000007','2026-02-14'),
(8,'Sameer','Ali','sameer.ali@example.com','9800000008','2026-02-25');

INSERT INTO bookings VALUES
(1,1,1,'2026-03-10','2026-03-14',10000,TRUE,'confirmed','2026-02-01 10:00'),
(2,1,2,'2026-03-12','2026-03-15',7500,TRUE,'confirmed','2026-02-03 11:30'),
(3,2,3,'2026-03-05','2026-03-03',8000,FALSE,'confirmed','2026-02-04 09:15'),
(4,3,4,'2026-03-20','2026-03-20',3800,FALSE,'confirmed','2026-02-06 16:00'),
(5,4,6,'2026-02-10','2026-02-13',19500,TRUE,'confirmed','2026-02-20 12:00'),
(6,9,7,'2026-03-08','2026-03-09',2500,TRUE,'confirmed','2026-02-15 08:45'),
(7,2,42,'2026-03-18','2026-03-21',12000,TRUE,'confirmed','2026-02-16 14:20'),
(8,4,2,'2026-03-25','2026-03-28',21000,TRUE,'Confirmed','2026-02-18 19:05'),
(9,3,8,'2026-03-12','2026-03-14',7600,TRUE,'cancelled','2026-02-22 07:40'),
(10,2,1,'2026-04-02','2026-04-04',8000,FALSE,'confirmed','2026-02-26 21:10'),
(11,6,6,'2026-03-12','2026-03-13',4000,TRUE,'confirmed','2026-02-27 10:00');

INSERT INTO payments VALUES
(1,1,10000,'charge','captured','2026-02-01 10:02'),
(2,2,7500,'charge','captured','2026-02-03 11:31'),
(3,2,7500,'charge','captured','2026-02-03 11:31'),
(4,5,19500,'charge','captured','2026-02-20 12:01'),
(5,8,25000,'charge','captured','2026-02-18 19:06'),
(6,9,7600,'charge','captured','2026-02-22 07:41'),
(7,15,4000,'charge','captured','2026-02-24 13:00'),
(8,11,4000,'charge','failed','2026-02-27 10:01'),
(9,6,2500,'charge','captured','2026-02-15 08:40');

INSERT INTO messages VALUES
(1,2,'Late check-in','2026-02-03 12:00',TRUE),
(2,1,'Parking','2026-02-02 09:00',FALSE),
(3,99,'Refund request','2026-02-23 18:30',FALSE),
(4,8,'Cancellation','2026-02-22 07:45',TRUE);


-- =====================================================================================
-- 1. Required queries
-- =====================================================================================

-- Q1: Every room with its number of confirmed bookings and total booked value; LEFT JOIN keeps rooms with none (0), LOWER() also counts the 'Confirmed' row.
SELECT r.id AS room_id, r.room_number, r.room_type,
       COUNT(b.id)                    AS confirmed_bookings,
       COALESCE(SUM(b.totalprice), 0) AS total_booked_value
FROM rooms r
LEFT JOIN bookings b ON b.room_id = r.id AND LOWER(TRIM(b.status)) = 'confirmed'
GROUP BY r.id, r.room_number, r.room_type
ORDER BY r.id;

-- Q1b: Same query with an exact status match, to show what a case-sensitive report would miss (room 4 drops from 2 bookings to 1).
SELECT r.id AS room_id, COUNT(b.id) AS confirmed_exact_match, COALESCE(SUM(b.totalprice), 0) AS value_exact_match
FROM rooms r
LEFT JOIN bookings b ON b.room_id = r.id AND b.status = 'confirmed'
GROUP BY r.id
ORDER BY r.id;

-- Q2: Guests with more than one booking (any status), using GROUP BY and HAVING on the guest id.
SELECT g.id AS guest_id, g.firstname, g.lastname, g.email, COUNT(b.id) AS bookings
FROM guests g
JOIN bookings b ON b.guest_id = g.id
GROUP BY g.id, g.firstname, g.lastname, g.email
HAVING COUNT(b.id) > 1
ORDER BY bookings DESC, g.id;

-- Q2b: The same per real person (case-insensitive email): guest ids 1 and 4 are one person with 3 bookings, which Q2 cannot see.
SELECT LOWER(g.email) AS person_email, STRING_AGG(DISTINCT g.id::TEXT, ',') AS guest_ids, COUNT(b.id) AS bookings
FROM guests g
JOIN bookings b ON b.guest_id = g.id
GROUP BY LOWER(g.email)
HAVING COUNT(b.id) > 1
ORDER BY bookings DESC;

-- Q3: Rooms free for the nights of 12 and 13 March (stay 2026-03-12 to the morning of 2026-03-14); any non-cancelled booking that overlaps blocks the room.
SELECT r.id AS room_id, r.room_number, r.room_type, r.price_per_night
FROM rooms r
WHERE NOT EXISTS (
  SELECT 1 FROM bookings b
  WHERE b.room_id = r.id
    AND LOWER(TRIM(b.status)) <> 'cancelled'
    AND b.checkin  < DATE '2026-03-14'
    AND b.checkout > DATE '2026-03-12')
ORDER BY r.id;

-- Q3b: The same check by physical room number: '101' is two room ids (1 and 6), so a guest put in "free" room id 6 would walk into a booked room.
SELECT r.room_number,
       BOOL_AND(NOT EXISTS (
         SELECT 1 FROM bookings b JOIN rooms r2 ON r2.id = b.room_id
         WHERE r2.room_number = r.room_number
           AND LOWER(TRIM(b.status)) <> 'cancelled'
           AND b.checkin < DATE '2026-03-14' AND b.checkout > DATE '2026-03-12')) AS free_12_to_14_march
FROM rooms r
GROUP BY r.room_number
ORDER BY r.room_number;

-- Q4: Nights booked per room in March 2026: each confirmed stay is clipped to [1 Mar, 1 Apr), invalid ranges (checkout <= checkin) are left out; CASE because LEAST/GREATEST ignore NULLs.
SELECT r.id AS room_id, r.room_number,
       SUM(CASE WHEN b.id IS NULL THEN 0
                ELSE GREATEST(0, LEAST(b.checkout, DATE '2026-04-01') - GREATEST(b.checkin, DATE '2026-03-01')) END) AS nights_booked_march
FROM rooms r
LEFT JOIN bookings b ON b.room_id = r.id
                    AND LOWER(TRIM(b.status)) = 'confirmed'
                    AND b.checkout > b.checkin
GROUP BY r.id, r.room_number
ORDER BY r.id;

-- Q4b: Distinct occupied nights per room in March (one night counts once): room 1 shows 7 booked nights in Q4 but only 5 real nights, because of the double booking.
SELECT r.id AS room_id, r.room_number, COUNT(DISTINCT n.night) AS distinct_nights_march
FROM rooms r
LEFT JOIN bookings b ON b.room_id = r.id AND LOWER(TRIM(b.status)) = 'confirmed' AND b.checkout > b.checkin
LEFT JOIN LATERAL (SELECT generate_series(GREATEST(b.checkin, DATE '2026-03-01'),
                                          LEAST(b.checkout, DATE '2026-04-01') - 1,
                                          INTERVAL '1 day') AS night
                   WHERE b.id IS NOT NULL) AS n ON TRUE
GROUP BY r.id, r.room_number
ORDER BY r.id;


-- =====================================================================================
-- 2. Data audit: one query per problem. For each: the likely application bug, and the constraint that prevents it.
-- =====================================================================================

-- A01: Bookings for a room that does not exist (booking 6 -> room 9).
--      App bug: room id taken from the request without checking it exists (the website API accepts roomid 999: evidence/compare/CMP-06.txt).
--      Prevent: FOREIGN KEY (room_id) REFERENCES rooms(id).
SELECT b.id AS booking_id, b.room_id, b.checkin, b.checkout, b.status
FROM bookings b LEFT JOIN rooms r ON r.id = b.room_id
WHERE r.id IS NULL;

-- A02: Bookings for a guest that does not exist (booking 7 -> guest 42).
--      App bug: guest row deleted or never committed while the booking was saved (no transaction around guest + booking).
--      Prevent: FOREIGN KEY (guest_id) REFERENCES guests(id), insert guest and booking in one transaction.
SELECT b.id AS booking_id, b.guest_id, b.totalprice, b.status
FROM bookings b LEFT JOIN guests g ON g.id = b.guest_id
WHERE g.id IS NULL;

-- A03: Captured payment for a booking that does not exist (payment 7 -> booking 15, 4000 taken).
--      App bug: payment saved after its booking failed or was rolled back / hard-deleted.
--      Prevent: FOREIGN KEY (booking_id) REFERENCES bookings(id) ON DELETE RESTRICT; payment only after the booking commit.
SELECT p.id AS payment_id, p.booking_id, p.amount, p.status, p.paid_at
FROM payments p LEFT JOIN bookings b ON b.id = p.booking_id
WHERE b.id IS NULL;

-- A04: Message from a guest that does not exist (message 3 -> guest 99, an unread "Refund request").
--      App bug: messages store a free guest id with no lookup; the refund request cannot be answered.
--      Prevent: FOREIGN KEY (guest_id) REFERENCES guests(id).
SELECT m.id AS message_id, m.guest_id, m.subject, m.is_read
FROM messages m LEFT JOIN guests g ON g.id = m.guest_id
WHERE g.id IS NULL;

-- A05: Bookings whose checkout is not after checkin (booking 3: -2 nights, booking 4: 0 nights but charged 3800).
--      App bug: no date-order validation (Restful-booker accepts both: evidence/api/API-26.txt, API-27.txt).
--      Prevent: CHECK (checkout > checkin).
SELECT id AS booking_id, room_id, checkin, checkout, checkout - checkin AS nights, totalprice
FROM bookings
WHERE checkout <= checkin;

-- A06: Double bookings: two non-cancelled bookings for the same room id on overlapping nights (bookings 1 and 2, room 1, nights 12-13 March).
--      App bug: availability check and insert are not atomic (race), or the check ignores partial overlaps.
--      Prevent: EXCLUDE USING gist (room_id WITH =, daterange(checkin, checkout) WITH &&) WHERE (status <> 'cancelled' AND checkout > checkin) -- needs btree_gist.
SELECT a.id AS booking_a, b.id AS booking_b, a.room_id,
       GREATEST(a.checkin, b.checkin) AS overlap_from, LEAST(a.checkout, b.checkout) AS overlap_to
FROM bookings a
JOIN bookings b ON a.room_id = b.room_id AND a.id < b.id
WHERE LOWER(a.status) <> 'cancelled' AND LOWER(b.status) <> 'cancelled'
  AND a.checkout > a.checkin AND b.checkout > b.checkin
  AND a.checkin < b.checkout AND b.checkin < a.checkout;

-- A07: Duplicate room numbers ('101' is room 1 Single and room 6 Double); combined with A06 the physical room 101 is sold 3 times for 12 March.
--      App bug: admin "create room" does not check that the number is unique.
--      Prevent: UNIQUE (room_number).
SELECT room_number, COUNT(*) AS rooms_with_this_number, STRING_AGG(id || ':' || room_type, ', ' ORDER BY id) AS room_ids
FROM rooms
GROUP BY room_number
HAVING COUNT(*) > 1;

SELECT r.room_number, b.id AS booking_id, b.room_id, b.guest_id, b.checkin, b.checkout, b.status
FROM bookings b JOIN rooms r ON r.id = b.room_id
WHERE r.room_number = '101' AND LOWER(b.status) <> 'cancelled'
  AND b.checkin <= DATE '2026-03-12' AND b.checkout > DATE '2026-03-12'
ORDER BY b.id;

-- A08: Rooms with no price or a zero price (room 5 NULL, room 7 = 0): bookable for nothing, and NULL breaks every price calculation.
--      App bug: admin form saves an empty or 0 price.
--      Prevent: price_per_night INT NOT NULL CHECK (price_per_night > 0).
SELECT id AS room_id, room_number, room_type, price_per_night
FROM rooms
WHERE price_per_night IS NULL OR price_per_night <= 0;

-- A09: Total price does not equal nights x room price (booking 8 charged 21000 for 3 x 6500 = 19500; bookings 3 and 4 charged for <= 0 nights).
--      App bug: total taken from the client request instead of computed on the server (the website never sends a total; Restful-booker accepts any total).
--      Prevent: compute totalprice in the service (or a trigger) from nights x price; CHECK (totalprice > 0).
SELECT b.id AS booking_id, b.room_id, b.checkout - b.checkin AS nights, r.price_per_night,
       (b.checkout - b.checkin) * r.price_per_night AS expected_total, b.totalprice AS stored_total
FROM bookings b JOIN rooms r ON r.id = b.room_id
WHERE b.totalprice IS DISTINCT FROM (b.checkout - b.checkin) * r.price_per_night
ORDER BY b.id;

-- A10: Status values that are not one of the expected lower-case values ('Confirmed' on booking 8): exact-match reports miss it (see Q1b).
--      App bug: status is free text written by different code paths.
--      Prevent: CHECK (status IN ('confirmed','cancelled')) or a PostgreSQL ENUM type.
SELECT status, COUNT(*) AS bookings, STRING_AGG(id::TEXT, ',') AS booking_ids
FROM bookings
GROUP BY status
ORDER BY status;

-- A11: Duplicate captured charges (payments 2 and 3: booking 2 charged 7500 twice in the same minute).
--      App bug: double click / retry on "Pay" without an idempotency key.
--      Prevent: UNIQUE index on (booking_id) WHERE kind = 'charge' AND status = 'captured', or an idempotency_key UNIQUE column.
SELECT booking_id, amount, kind, paid_at, COUNT(*) AS times_captured, STRING_AGG(id::TEXT, ',') AS payment_ids
FROM payments
WHERE status = 'captured'
GROUP BY booking_id, amount, kind, paid_at
HAVING COUNT(*) > 1;

-- A12: Money captured does not match the booking (booking 2 paid 15000 for 7500, booking 8 paid 25000 for 21000, cancelled booking 9 kept 7600 with no refund).
--      App bug: charge amount not tied to the booking total; cancellation flow does not issue a refund.
--      Prevent: service rule / trigger: SUM(captured) <= totalprice; a refund row required when status becomes 'cancelled'; nightly reconciliation report.
SELECT b.id AS booking_id, b.status, b.totalprice,
       COALESCE(SUM(p.amount) FILTER (WHERE p.status = 'captured' AND p.kind = 'charge'), 0) AS captured,
       COALESCE(SUM(p.amount) FILTER (WHERE p.kind = 'refund'), 0) AS refunded
FROM bookings b LEFT JOIN payments p ON p.booking_id = b.id
GROUP BY b.id, b.status, b.totalprice
HAVING (LOWER(b.status) = 'confirmed' AND COALESCE(SUM(p.amount) FILTER (WHERE p.status = 'captured' AND p.kind = 'charge'), 0) > b.totalprice)
    OR (LOWER(b.status) = 'cancelled' AND COALESCE(SUM(p.amount) FILTER (WHERE p.status = 'captured' AND p.kind = 'charge'), 0)
                                        > COALESCE(SUM(p.amount) FILTER (WHERE p.kind = 'refund'), 0))
ORDER BY b.id;

-- A13: depositpaid = TRUE but no captured payment exists (booking 7: none at all; booking 11: its only charge failed).
--      App bug: flag set when the payment starts, not when it is captured (the website API even lets a guest send depositpaid: true: evidence/compare/CMP-05.txt).
--      Prevent: derive depositpaid from payments (view / trigger) instead of storing a separate flag.
SELECT b.id AS booking_id, b.depositpaid, STRING_AGG(p.id || ':' || p.status, ', ') AS payments
FROM bookings b LEFT JOIN payments p ON p.booking_id = b.id
WHERE b.depositpaid
GROUP BY b.id, b.depositpaid
HAVING COUNT(p.id) FILTER (WHERE p.status = 'captured') = 0
ORDER BY b.id;

-- A14: Payment captured before its booking was created (payment 9 at 08:40, booking 6 created 08:45).
--      App bug: booking created_at set after a retry / client clock used, or payment attached to the wrong booking.
--      Prevent: trigger: payments.paid_at >= bookings.created_at; set created_at with DEFAULT now() on the server.
SELECT p.id AS payment_id, p.booking_id, p.paid_at, b.created_at AS booking_created_at
FROM payments p JOIN bookings b ON b.id = p.booking_id
WHERE p.paid_at < b.created_at;

-- A15: Booking created after the stay had already ended (booking 5 created 20 Feb for 10-13 Feb).
--      App bug: back-dated booking accepted (both APIs accept past dates: evidence/api/API-37.txt, evidence/compare/CMP-04.txt).
--      Prevent: CHECK (checkin >= created_at::date) for guest bookings; admin back-entry as a separate, audited path.
SELECT id AS booking_id, checkin, checkout, created_at
FROM bookings
WHERE created_at::date > checkin;

-- A16: Bookings or messages created before the guest record existed (guest 8 created 25 Feb; booking 9 and message 4 on 22 Feb).
--      App bug: guest created_at overwritten on profile update, or guest re-created after a delete.
--      Prevent: guests.created_at DEFAULT now() and never updated; trigger comparing child created_at to guest created_at.
SELECT 'booking' AS kind, b.id, b.guest_id, b.created_at, g.created_at AS guest_created_at
FROM bookings b JOIN guests g ON g.id = b.guest_id WHERE b.created_at::date < g.created_at
UNION ALL
SELECT 'message', m.id, m.guest_id, m.created_at, g.created_at
FROM messages m JOIN guests g ON g.id = m.guest_id WHERE m.created_at::date < g.created_at
ORDER BY 1, 2;

-- A17: Duplicate guest records for one person (guests 1 and 4: same name and phone, email differs only by case).
--      App bug: email compared case-sensitively when looking up an existing guest.
--      Prevent: UNIQUE INDEX ON guests (LOWER(email)); normalise email to lower case on write.
SELECT LOWER(email) AS email_normalised, COUNT(*) AS guest_rows, STRING_AGG(id::TEXT, ',') AS guest_ids
FROM guests
GROUP BY LOWER(email)
HAVING COUNT(*) > 1;

-- A18: Invalid email address (guest 5: 'fatima.khanexample.com' has no @), so confirmations cannot be sent.
--      App bug: no email format validation on that write path.
--      Prevent: CHECK (email ~* '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$').
SELECT id AS guest_id, email
FROM guests
WHERE email IS NULL OR email !~* '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$';

-- A19: Phones that break the website's own rule (required, 11-21 chars): guest 3 has none, and every other stored phone is 10 digits.
--      Note: every stored phone is 10 digits, which the website's own rule (11-21) would also reject: question for the product owner.
--      Prevent: phone TEXT NOT NULL CHECK (length(phone) BETWEEN 10 AND 21), one rule shared by UI and API.
SELECT id AS guest_id, phone, LENGTH(phone) AS phone_length
FROM guests
WHERE phone IS NULL OR LENGTH(phone) NOT BETWEEN 11 AND 21
ORDER BY id;


-- =====================================================================================
-- 3. Constraints that would have prevented the problems (reference DDL).
--    Each statement FAILS on the current data, which proves the data breaks the rule. Run them one at a time.
-- =====================================================================================
-- ALTER TABLE bookings ADD CONSTRAINT fk_booking_room  FOREIGN KEY (room_id)  REFERENCES rooms(id);      -- A01
-- ALTER TABLE bookings ADD CONSTRAINT fk_booking_guest FOREIGN KEY (guest_id) REFERENCES guests(id);     -- A02
-- ALTER TABLE payments ADD CONSTRAINT fk_payment_booking FOREIGN KEY (booking_id) REFERENCES bookings(id); -- A03
-- ALTER TABLE messages ADD CONSTRAINT fk_message_guest FOREIGN KEY (guest_id) REFERENCES guests(id);     -- A04
-- ALTER TABLE bookings ADD CONSTRAINT chk_dates CHECK (checkout > checkin);                             -- A05
-- CREATE EXTENSION IF NOT EXISTS btree_gist;
-- ALTER TABLE bookings ADD CONSTRAINT no_double_booking EXCLUDE USING gist
--   (room_id WITH =, daterange(checkin, checkout) WITH &&) WHERE (LOWER(status) <> 'cancelled' AND checkout > checkin); -- A06
-- ALTER TABLE rooms ADD CONSTRAINT uq_room_number UNIQUE (room_number);                                 -- A07
-- ALTER TABLE rooms ADD CONSTRAINT chk_price CHECK (price_per_night IS NOT NULL AND price_per_night > 0); -- A08
-- ALTER TABLE bookings ADD CONSTRAINT chk_status CHECK (status IN ('confirmed','cancelled'));           -- A10
-- CREATE UNIQUE INDEX uq_one_capture ON payments (booking_id) WHERE kind = 'charge' AND status = 'captured'; -- A11
-- CREATE UNIQUE INDEX uq_guest_email ON guests (LOWER(email));                                          -- A17
-- ALTER TABLE guests ADD CONSTRAINT chk_email CHECK (email ~* '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$'); -- A18
-- ALTER TABLE guests ALTER COLUMN phone SET NOT NULL;                                                   -- A19
-- A09, A12, A13, A14, A16 span two tables: enforce them in the booking/payment service or with triggers, plus a daily reconciliation query (A09, A12, A13).


-- =====================================================================================
-- 4. From data to API: can the Restful-booker API create the same problems? (requests and responses in evidence/api/)
-- =====================================================================================
-- A05 checkout before checkin: POST /booking {checkin 2027-03-05, checkout 2027-03-03} -> 200 OK, booking stored as sent (evidence/api/API-26.txt). YES.
-- A05/A09 zero-night stay charged: POST /booking {checkin = checkout = 2027-03-20, totalprice 150} -> 200 OK (API-27.txt). YES.
-- A09 price not tied to the stay: totalprice -500 -> 200 (API-28.txt); 'abc' -> 200 with totalprice null (API-29.txt); 99.99 -> saved as 99 (API-34.txt). YES.
-- A15 back-dated booking: checkin 2001-01-01 -> 200 (API-37.txt). YES.
-- For comparison, the website's own booking API blocks A05 and A06 (409, evidence/compare/CMP-02/03.txt) but allows A01 (room 999, CMP-06.txt).
