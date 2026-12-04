<?php
/**
 * Telebirr receipt passthrough, PHP version for shared hosting.
 *
 * Same contract as the Node service:
 *   GET /telebirr/receipt/{REF}   Authorization: Bearer <key>   (or X-Api-Key: <key>)
 *     -> Ethio Telecom's status code and HTML, unchanged
 *   GET /health                   -> {"status":"ok"} (no key)
 *
 * The key lives in config.php next to this file (see config.example.php).
 * Requires PHP 7.4+ with the curl extension. The host must have an
 * Ethiopian outbound IP: Ethio Telecom blocks everyone else.
 */

declare(strict_types=1);

const UPSTREAM_URL = 'https://transactioninfo.ethiotelecom.et/receipt';
const UPSTREAM_HOST = 'transactioninfo.ethiotelecom.et';
const REF_PATTERN = '/^[A-Z0-9]{6,20}$/';

$config = is_file(__DIR__ . '/config.php') ? require __DIR__ . '/config.php' : [];
$apiKey = trim((string) ($config['api_key'] ?? getenv('CHEKI_API_KEY') ?: ''));
$timeout = (int) ($config['timeout_seconds'] ?? 15);

function send_json(int $status, array $body): void
{
    http_response_code($status);
    header('Content-Type: application/json; charset=utf-8');
    header('Cache-Control: no-store');
    echo json_encode($body);
    exit;
}

/** The path after this script's folder, e.g. "/telebirr/receipt/ABC123". */
function request_path(): string
{
    $uri = parse_url($_SERVER['REQUEST_URI'] ?? '/', PHP_URL_PATH) ?: '/';
    $base = rtrim(str_replace('\\', '/', dirname($_SERVER['SCRIPT_NAME'] ?? '/')), '/');
    if ($base !== '' && strpos($uri, $base) === 0) {
        $uri = substr($uri, strlen($base));
    }
    $uri = '/' . ltrim((string) $uri, '/');
    return rtrim($uri, '/') ?: '/';
}

/** Apache/CGI often hide the Authorization header; check every place it can land. */
function given_key(): string
{
    $auth = $_SERVER['HTTP_AUTHORIZATION']
        ?? $_SERVER['REDIRECT_HTTP_AUTHORIZATION']
        ?? (function_exists('apache_request_headers') ? (apache_request_headers()['Authorization'] ?? '') : '');
    if (preg_match('/^Bearer\s+(.+)$/i', trim((string) $auth), $m)) {
        return trim($m[1]);
    }
    return trim((string) ($_SERVER['HTTP_X_API_KEY'] ?? ''));
}

$path = request_path();
$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';

if ($path === '/health') {
    send_json(200, ['status' => 'ok']);
}

if (!preg_match('#^/telebirr/receipt/([^/]+)$#', $path, $match)) {
    send_json(404, ['error' => 'Not found.']);
}

if (strlen($apiKey) < 16) {
    send_json(500, ['error' => 'Server key is not configured.']);
}
if (!hash_equals($apiKey, given_key())) {
    send_json(401, ['error' => 'Unauthorized.']);
}
if ($method !== 'GET') {
    send_json(405, ['error' => 'Method not allowed.']);
}

$ref = strtoupper(trim(rawurldecode($match[1])));
if (!preg_match(REF_PATTERN, $ref)) {
    send_json(400, ['error' => 'Invalid receipt code.']);
}

if (!function_exists('curl_init')) {
    send_json(500, ['error' => 'The PHP curl extension is required.']);
}

$ch = curl_init(UPSTREAM_URL . '/' . $ref);
curl_setopt_array($ch, [
    CURLOPT_RETURNTRANSFER => true,
    CURLOPT_FOLLOWLOCATION => false,  // never leave Ethio Telecom
    CURLOPT_CONNECTTIMEOUT => min(10, $timeout),
    CURLOPT_TIMEOUT => $timeout,
    CURLOPT_SSL_VERIFYPEER => true,
    CURLOPT_SSL_VERIFYHOST => 2,
    CURLOPT_HTTPHEADER => ['Accept: text/html,application/xhtml+xml', 'User-Agent: FriendsBingo/1.0'],
]);
$body = curl_exec($ch);
$errno = curl_errno($ch);
$status = (int) curl_getinfo($ch, CURLINFO_RESPONSE_CODE);
$contentType = (string) (curl_getinfo($ch, CURLINFO_CONTENT_TYPE) ?: 'text/html; charset=utf-8');
curl_close($ch);

if ($errno === CURLE_OPERATION_TIMEDOUT) {
    send_json(504, ['error' => 'Telebirr did not answer in time.']);
}
if ($body === false || $status === 0) {
    send_json(502, ['error' => 'Telebirr could not be reached.']);
}
if ($status >= 300 && $status < 400) {
    send_json(502, ['error' => 'Upstream redirected elsewhere.']);
}

http_response_code($status);
header('Content-Type: ' . $contentType);
header('Cache-Control: no-store');
echo $body;
