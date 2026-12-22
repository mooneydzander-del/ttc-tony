-- Instant booking. A standard event that the configured prices cover entirely
-- (package + guest rules + approved add-ons, nothing left to review) can be
-- reserved on the website: the system writes and accepts the quote, holds a
-- truck while the customer signs and pays, and confirms only after a verified
-- deposit. Off by default; Tony switches it on in the Manager.
alter table app.booking_policy add column instant_booking boolean not null default false;
alter table app.bookings add column booked_instantly boolean not null default false;
comment on column app.booking_policy.instant_booking is 'Website reservations without a manual quote, for events the price rules cover completely.';
comment on column app.bookings.booked_instantly is 'Created by instant booking (no manual quote).';
