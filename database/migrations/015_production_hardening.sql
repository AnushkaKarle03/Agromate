CREATE INDEX IF NOT EXISTS otp_codes_target_channel_created_idx
  ON otp_codes (target, channel, created_at DESC);

CREATE UNIQUE INDEX IF NOT EXISTS bookings_active_same_provider_idx
  ON bookings (farmer_id, provider_id, booking_date, booking_type, COALESCE(machinery_id, 0))
  WHERE status IN ('pending', 'accepted');

CREATE UNIQUE INDEX IF NOT EXISTS bookings_accepted_labourer_date_idx
  ON bookings (provider_id, booking_date)
  WHERE status = 'accepted' AND booking_type = 'labourer';

CREATE UNIQUE INDEX IF NOT EXISTS bookings_accepted_machinery_date_idx
  ON bookings (machinery_id, booking_date)
  WHERE status = 'accepted' AND booking_type = 'machinery' AND machinery_id IS NOT NULL;
