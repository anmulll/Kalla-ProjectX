<?php

return [
    // Siapa pun bisa masuk sebagai Kepala ICT saat mode demo aktif, jadi mode ini tidak pernah menyala di production.
    'demo' => env('DEMO_MODE', false) && env('APP_ENV') !== 'production',
    'demo_password' => env('DEMO_PASSWORD'),
    // Alamat proxy atau load balancer di depan aplikasi, dipisah koma, supaya alamat pengunjung dan HTTPS terbaca benar.
    'trusted_proxies' => env('TRUSTED_PROXIES'),
    // Realisasi, dalam persen anggaran, yang mulai dikabarkan ke Kepala ICT. Dikabarkan lagi saat melewati anggaran.
    'budget_warning_percent' => 90,
    // Tugas yang terhambat selama ini, dalam hari, dikabarkan ke Kepala ICT.
    'blocked_days' => 3,
    // Tugas berjalan yang tidak dikabarkan selama ini, dalam hari, dimintakan kabar.
    'news_days' => 7,
    // Target di halaman Kinerja. Tiga yang pertama persen, paling sedikit. approval_days hari, paling lama, juga jarak antara pengingatnya.
    'kpi' => ['on_time' => 90, 'plan' => 95, 'budget' => 95, 'approval_days' => 3],
];
