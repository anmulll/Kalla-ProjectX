<?php

return [
    // Siapa pun bisa masuk sebagai direksi saat mode demo aktif, jadi mode ini tidak pernah menyala di production.
    'demo' => env('DEMO_MODE', false) && env('APP_ENV') !== 'production',
    'demo_password' => env('DEMO_PASSWORD'),
];
