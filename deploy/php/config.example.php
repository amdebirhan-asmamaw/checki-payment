<?php
// Copy to config.php and set a long random key (the same one goes into the
// mini app's CHEKI_API_KEY). Generate one with: openssl rand -hex 32
return [
    'api_key' => 'CHANGE_ME_TO_A_LONG_RANDOM_KEY',
    'timeout_seconds' => 15,
];
