<?php

return [
    // Siapa pun bisa masuk sebagai direksi saat mode demo aktif, jadi mode ini tidak pernah menyala di production.
    'demo' => env('DEMO_MODE', false) && env('APP_ENV') !== 'production',
    'demo_password' => env('DEMO_PASSWORD'),
    // Kenaikan dari anggaran awal, dalam persen, yang cukup disetujui Kepala Unit. Di atasnya Direksi ikut memutuskan.
    'budget_limit_percent' => 10,
    // Mundurnya tenggat proyek dari tenggat awal, dalam persen lama proyek, yang cukup disetujui Kepala Unit.
    'schedule_limit_percent' => 10,
    // Realisasi, dalam persen anggaran, yang mulai dikabarkan ke Kepala Unit. Di atas 100 Direksi ikut dikabari.
    'budget_warning_percent' => 90,
    // Tugas yang terhambat selama ini, dalam hari, dikabarkan ke peran ini.
    'blocked_days' => ['kepala_unit' => 3, 'direksi' => 7],
    // Tugas berjalan yang tidak dikabarkan selama ini, dalam hari, dimintakan kabar.
    'news_days' => 7,
    // Target di halaman Kinerja. Tiga yang pertama persen, paling sedikit. approval_days hari, paling lama, juga jarak antara pengingatnya.
    'kpi' => ['on_time' => 90, 'plan' => 95, 'budget' => 95, 'approval_days' => 3],
];
