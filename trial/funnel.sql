SELECT mode,
  SUM(what = 'got') AS got_answers, SUM(CASE WHEN what = 'got' THEN n ELSE 0 END) AS got_sounds,
  SUM(what = 'login_asked') AS login_asked, COUNT(DISTINCT CASE WHEN what = 'signed_in' THEN who END) AS signed_in,
  COUNT(DISTINCT CASE WHEN what = 'got' AND who <> '' THEN who END) AS came_back_signed_in,
  COUNT(DISTINCT CASE WHEN what = 'quota_out' THEN who END) AS quota_out, SUM(what = 'offer') AS offer,
  COUNT(DISTINCT CASE WHEN what = 'pay_open' THEN who END) AS pay_open, COUNT(DISTINCT CASE WHEN what = 'paid' THEN who END) AS paid
FROM events WHERE run LIKE ?1 GROUP BY mode ORDER BY mode;
