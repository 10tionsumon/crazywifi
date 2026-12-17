<?php
// Crazy WIFI — আইপি বিশ্লেষণ (হোস্টিংয়ে www/api/company.php হিসেবে থাকবে)
header('Content-Type: application/json; charset=utf-8');
header('Access-Control-Allow-Origin: *');
header('Cache-Control: no-store');

// এখানে আপনার কোম্পানির পাবলিক আইপি রেঞ্জ (CIDR) দিন। যেমন: '103.100.200.0/24'
$OWN_RANGES = [
    // '103.100.200.0/24',
];

function client_ip() {
    foreach (['HTTP_CF_CONNECTING_IP', 'HTTP_X_FORWARDED_FOR', 'REMOTE_ADDR'] as $k) {
        if (!empty($_SERVER[$k])) {
            $ip = trim(explode(',', $_SERVER[$k])[0]);
            if (filter_var($ip, FILTER_VALIDATE_IP)) return $ip;
        }
    }
    return '';
}
function in_cidr($ip, $cidr) {
    if (strpos($cidr, '/') === false) return $ip === $cidr;
    list($sub, $bits) = explode('/', $cidr);
    $ipl = ip2long($ip); $subl = ip2long($sub);
    if ($ipl === false || $subl === false) return false;
    $bits = (int)$bits;
    $mask = $bits === 0 ? 0 : (-1 << (32 - $bits));
    return ($ipl & $mask) === ($subl & $mask);
}

$ip = client_ip();
$own = false;
foreach ($OWN_RANGES as $r) { if (in_cidr($ip, $r)) { $own = true; break; } }

echo json_encode(['ip' => $ip, 'own_network' => $own], JSON_UNESCAPED_UNICODE);
