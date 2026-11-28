<?php
ob_start();

// ---- Core output & error handlers (compatible with PHP 7.4 - 8.4) -----------

function json_out(int $status, $payload): void {
    while (ob_get_level() > 0) {
        ob_end_clean();
    }
    http_response_code($status);
    header('Content-Type: application/json; charset=utf-8');
    if ($status !== 204) {
        echo json_encode($payload, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    }
    exit;
}

set_exception_handler(function (Throwable $e): void {
    json_out(500, ['error' => 'Lỗi máy chủ PHP: ' . $e->getMessage()]);
});

register_shutdown_function(function (): void {
    $err = error_get_last();
    if ($err && in_array($err['type'], [E_ERROR, E_PARSE, E_CORE_ERROR, E_COMPILE_ERROR], true)) {
        $file = basename((string)($err['file'] ?? 'php'));
        $line = (int)($err['line'] ?? 0);
        json_out(500, ['error' => "Lỗi cú pháp PHP trong {$file} (dòng {$line}): " . ($err['message'] ?? '')]);
    }
});

if (($_SERVER['REQUEST_METHOD'] ?? 'GET') === 'OPTIONS') {
    while (ob_get_level() > 0) {
        ob_end_clean();
    }
    header('Access-Control-Allow-Origin: *');
    header('Access-Control-Allow-Headers: Content-Type, Authorization, X-App-Password, X-Bot-Api-Secret-Token');
    header('Access-Control-Allow-Methods: GET, POST, PUT, DELETE, OPTIONS');
    http_response_code(204);
    exit;
}

function starts_with_str(string $haystack, string $needle): bool {
    return $needle === '' || strpos($haystack, $needle) === 0;
}

function contains_str(string $haystack, string $needle): bool {
    return $needle === '' || strpos($haystack, $needle) !== false;
}

$configPath = __DIR__ . '/config.php';
if (!is_file($configPath)) {
    json_out(503, ['error' => 'Chưa có file api/config.php trên hosting. Hãy kiểm tra thư mục htdocs/api/.']);
}
try {
    $config = require $configPath;
} catch (Throwable $e) {
    json_out(500, ['error' => 'Lỗi cú pháp trong api/config.php (dòng ' . $e->getLine() . '): ' . $e->getMessage()]);
}
if (!is_array($config)) {
    json_out(500, ['error' => 'File api/config.php không hợp lệ (phải có câu lệnh return [ ... ];)']);
}
$tzName = (string)($config['timezone'] ?? 'Asia/Ho_Chi_Minh');

// ---- Database & schema helpers ----------------------------------------------

function db(array $cfg): PDO {
    static $pdo = null;
    if ($pdo !== null) {
        return $pdo;
    }
    $host = trim((string)($cfg['db_host'] ?? ''));
    $name = trim((string)($cfg['db_name'] ?? ''));
    $user = trim((string)($cfg['db_user'] ?? ''));
    $pass = (string)($cfg['db_pass'] ?? '');
    if (
        $host === '' || starts_with_str($host, 'DIEN_') ||
        $name === '' || starts_with_str($name, 'DIEN_') ||
        $user === '' || starts_with_str($user, 'DIEN_') ||
        starts_with_str($pass, 'DIEN_')
    ) {
        json_out(503, ['error' => 'Chưa điền thông tin MySQL (db_host, db_name, db_user, db_pass) trong file htdocs/api/config.php']);
    }
    $dsn = sprintf('mysql:host=%s;port=%d;dbname=%s;charset=utf8mb4', $host, (int)($cfg['db_port'] ?? 3306), $name);
    try {
        $pdo = new PDO($dsn, $user, $pass, [
            PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
            PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
        ]);
        $pdo->exec("SET time_zone = '+00:00'");
        return $pdo;
    } catch (PDOException $e) {
        $code = (int)($e->errorInfo[1] ?? $e->getCode());
        if ($code === 1045) {
            json_out(500, ['error' => 'Sai MySQL Username hoặc Password trong file htdocs/api/config.php']);
        }
        if ($code === 1044 || $code === 1049) {
            json_out(500, ['error' => "Không tìm thấy database '{$name}'. Kiểm tra lại db_name trong htdocs/api/config.php"]);
        }
        if ($code === 2002) {
            json_out(500, ['error' => "Không kết nối được MySQL Host '{$host}'. Kiểm tra lại db_host trong htdocs/api/config.php"]);
        }
        json_out(500, ['error' => 'Không kết nối được MySQL. Kiểm tra lại thông tin trong htdocs/api/config.php']);
    }
}

function ensure_schema(PDO $pdo): void {
    $pdo->exec(
        "CREATE TABLE IF NOT EXISTS `appointments` (
          `id` INT NOT NULL AUTO_INCREMENT,
          `title` VARCHAR(255) NOT NULL,
          `starts_at` DATETIME NOT NULL,
          `location` VARCHAR(255) DEFAULT NULL,
          `notes` TEXT DEFAULT NULL,
          `remind_minutes` INT NOT NULL DEFAULT 30,
          `reminded_at` DATETIME DEFAULT NULL,
          `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
          PRIMARY KEY (`id`),
          KEY `idx_starts_at` (`starts_at`)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci"
    );
    $pdo->exec(
        "CREATE TABLE IF NOT EXISTS `notes` (
          `id` INT NOT NULL AUTO_INCREMENT,
          `title` VARCHAR(255) NOT NULL,
          `content` TEXT DEFAULT NULL,
          `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
          `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
          PRIMARY KEY (`id`)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci"
    );
}

// ---- Request & formatting helpers -------------------------------------------

function read_json_body(): array {
    $raw = file_get_contents('php://input');
    if ($raw === false || trim($raw) === '') {
        return [];
    }
    $decoded = json_decode($raw, true);
    if (!is_array($decoded)) {
        json_out(400, ['error' => 'JSON không hợp lệ']);
    }
    return $decoded;
}

function to_iso(?string $sqlUtc): ?string {
    if ($sqlUtc === null || $sqlUtc === '') {
        return null;
    }
    $dt = new DateTimeImmutable($sqlUtc, new DateTimeZone('UTC'));
    return $dt->format('Y-m-d\TH:i:s.000\Z');
}

function parse_iso($val, string $field, bool $required = false): ?string {
    if ($val === null || $val === '') {
        if ($required) {
            json_out(400, ['error' => "$field là bắt buộc", 'field' => $field]);
        }
        return null;
    }
    if (!is_string($val)) {
        json_out(400, ['error' => "$field phải là thời gian ISO 8601", 'field' => $field]);
    }
    try {
        $dt = new DateTimeImmutable($val);
        return $dt->setTimezone(new DateTimeZone('UTC'))->format('Y-m-d H:i:s');
    } catch (Throwable $e) {
        json_out(400, ['error' => "$field phải là thời gian ISO 8601", 'field' => $field]);
        return null;
    }
}

function clean_text(array $body, string $field, bool $required = false, int $max = 255): ?string {
    if (!array_key_exists($field, $body) || $body[$field] === null || $body[$field] === '') {
        if ($required) {
            json_out(400, ['error' => "$field là bắt buộc", 'field' => $field]);
        }
        return null;
    }
    if (!is_string($body[$field])) {
        json_out(400, ['error' => "$field phải là chuỗi", 'field' => $field]);
    }
    $t = trim($body[$field]);
    if ($required && $t === '') {
        json_out(400, ['error' => "$field là bắt buộc", 'field' => $field]);
    }
    if (mb_strlen($t) > $max) {
        json_out(400, ['error' => "$field tối đa $max ký tự", 'field' => $field]);
    }
    return $t === '' ? null : $t;
}

function clean_minutes(array $body, string $field): ?int {
    if (!array_key_exists($field, $body) || $body[$field] === null) {
        return null;
    }
    $v = $body[$field];
    if (!is_int($v) || $v < 0 || $v > 10080) {
        json_out(400, ['error' => "$field phải là số phút từ 0 đến 10080", 'field' => $field]);
    }
    return $v;
}

function map_appointment(array $r): array {
    return [
        'id' => (int)$r['id'],
        'title' => $r['title'],
        'startsAt' => to_iso($r['starts_at']),
        'location' => $r['location'],
        'notes' => $r['notes'],
        'remindMinutes' => (int)$r['remind_minutes'],
        'remindedAt' => to_iso($r['reminded_at']),
    ];
}

function map_note(array $r): array {
    return [
        'id' => (int)$r['id'],
        'title' => $r['title'],
        'content' => $r['content'],
        'createdAt' => to_iso($r['created_at']),
        'updatedAt' => to_iso($r['updated_at']),
    ];
}

function like_pattern(string $q): string {
    return '%' . str_replace(['\\', '%', '_'], ['\\\\', '\\%', '\\_'], $q) . '%';
}

function strip_vn(string $str): string {
    $str = mb_strtolower(trim($str), 'UTF-8');
    $map = [
        'à'=>'a','á'=>'a','ạ'=>'a','ả'=>'a','ã'=>'a','â'=>'a','ầ'=>'a','ấ'=>'a','ậ'=>'a','ẩ'=>'a','ẫ'=>'a','ă'=>'a','ằ'=>'a','ắ'=>'a','ặ'=>'a','ẳ'=>'a','ẵ'=>'a',
        'è'=>'e','é'=>'e','ẹ'=>'e','ẻ'=>'e','ẽ'=>'e','ê'=>'e','ề'=>'e','ế'=>'e','ệ'=>'e','ể'=>'e','ễ'=>'e',
        'ì'=>'i','í'=>'i','ị'=>'i','ỉ'=>'i','ĩ'=>'i',
        'ò'=>'o','ó'=>'o','ọ'=>'o','ỏ'=>'o','õ'=>'o','ô'=>'o','ồ'=>'o','ố'=>'o','ộ'=>'o','ổ'=>'o','ỗ'=>'o','ơ'=>'o','ờ'=>'o','ớ'=>'o','ợ'=>'o','ở'=>'o','ỡ'=>'o',
        'ù'=>'u','ú'=>'u','ụ'=>'u','ủ'=>'u','ũ'=>'u','ư'=>'u','ừ'=>'u','ứ'=>'u','ự'=>'u','ử'=>'u','ữ'=>'u',
        'ỳ'=>'y','ý'=>'y','ỵ'=>'y','ỷ'=>'y','ỹ'=>'y','đ'=>'d',
    ];
    return strtr($str, $map);
}

// ---- Zalo Bot Platform helpers ----------------------------------------------

function zalo_call(string $token, string $method, array $payload, int $timeoutSec = 8): ?array {
    $token = trim($token);
    if ($token === '' || starts_with_str($token, 'DIEN_') || !function_exists('curl_init')) {
        return null;
    }
    $ch = curl_init("https://bot-api.zaloplatforms.com/bot{$token}/{$method}");
    curl_setopt_array($ch, [
        CURLOPT_POST => true,
        CURLOPT_HTTPHEADER => ['Content-Type: application/json'],
        CURLOPT_POSTFIELDS => json_encode($payload, JSON_UNESCAPED_UNICODE),
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_TIMEOUT => $timeoutSec,
    ]);
    $raw = curl_exec($ch);
    curl_close($ch);
    if (!is_string($raw) || $raw === '') {
        return null;
    }
    $decoded = json_decode($raw, true);
    return is_array($decoded) ? $decoded : null;
}

function zalo_send(string $token, string $chatId, string $text): bool {
    $clean = trim($text);
    if ($clean === '') {
        return false;
    }
    if (mb_strlen($clean) > 2000) {
        $clean = mb_substr($clean, 0, 1999) . '…';
    }
    $res = zalo_call($token, 'sendMessage', ['chat_id' => $chatId, 'text' => $clean]);
    return is_array($res) && ($res['ok'] ?? false) === true;
}

function format_local_dt(string $sqlUtc, string $tzName): string {
    $dt = new DateTimeImmutable($sqlUtc, new DateTimeZone('UTC'));
    return $dt->setTimezone(new DateTimeZone($tzName))->format('H:i d/m/Y');
}

function search_all(PDO $pdo, string $q): array {
    $p = like_pattern($q);
    $ns = $pdo->prepare('SELECT * FROM notes WHERE title LIKE ? OR content LIKE ? ORDER BY updated_at DESC LIMIT 20');
    $ns->execute([$p, $p]);
    $as = $pdo->prepare('SELECT * FROM appointments WHERE title LIKE ? OR notes LIKE ? OR location LIKE ? ORDER BY starts_at DESC LIMIT 20');
    $as->execute([$p, $p, $p]);
    return [
        'notes' => array_map('map_note', $ns->fetchAll()),
        'appointments' => array_map('map_appointment', $as->fetchAll()),
    ];
}

function handle_zalo_update(PDO $pdo, array $cfg, array $update, string $tzName): void {
    $result = $update['result'] ?? null;
    if (!is_array($result) || ($result['event_name'] ?? '') !== 'message.text.received') {
        return;
    }
    $chatId = (string)($result['message']['chat']['id'] ?? '');
    $text = trim((string)($result['message']['text'] ?? ''));
    $token = (string)($cfg['zalo_bot_token'] ?? '');
    if ($chatId === '' || $text === '' || $token === '') {
        return;
    }
    if (preg_match('/^\/?id$/i', $text)) {
        zalo_send($token, $chatId, "🆔 Chat ID của bạn: {$chatId}");
        return;
    }
    $owner = trim((string)($cfg['zalo_owner_chat_id'] ?? ''));
    if ($owner === '') {
        zalo_send($token, $chatId, 'Bot chưa cấu hình chủ sở hữu. Gửi "id" để lấy Chat ID rồi điền vào zalo_owner_chat_id trong api/config.php.');
        return;
    }
    if ($chatId !== $owner) {
        zalo_send($token, $chatId, 'Xin lỗi, đây là bot riêng tư.');
        return;
    }

    $norm = strip_vn($text);
    $tz = new DateTimeZone($tzName);
    $utc = new DateTimeZone('UTC');
    if (in_array($norm, ['help', '/help', '/start', '?', 'huong dan', 'menu'], true)) {
        $reply = "🤖 Hướng dẫn dùng bot:\n• \"hôm nay\" – lịch hẹn hôm nay\n• \"ngày mai\" – lịch hẹn ngày mai\n• \"lịch\" – lịch 7 ngày tới\n• \"ghi chú\" – 5 ghi chú mới nhất\n• \"tìm <từ khóa>\" – tra cứu\n• \"id\" – xem Chat ID";
    } elseif (contains_str($norm, 'hom nay') || contains_str($norm, 'ngay mai')) {
        $offset = contains_str($norm, 'ngay mai') ? 1 : 0;
        $label = $offset === 1 ? 'ngày mai' : 'hôm nay';
        $start = (new DateTimeImmutable('today', $tz))->modify("+{$offset} day")->setTimezone($utc)->format('Y-m-d H:i:s');
        $end = (new DateTimeImmutable('today', $tz))->modify('+' . ($offset + 1) . ' day')->setTimezone($utc)->format('Y-m-d H:i:s');
        $st = $pdo->prepare('SELECT * FROM appointments WHERE starts_at >= ? AND starts_at < ? ORDER BY starts_at ASC LIMIT 50');
        $st->execute([$start, $end]);
        $rows = $st->fetchAll();
        if (!$rows) {
            $reply = "📅 {$label} không có lịch hẹn nào.";
        } else {
            $lines = ["📅 Lịch hẹn {$label}:"];
            foreach ($rows as $r) {
                $loc = $r['location'] ? " (📍 {$r['location']})" : '';
                $lines[] = '• ' . format_local_dt($r['starts_at'], $tzName) . ' – ' . $r['title'] . $loc;
            }
            $reply = implode("\n", $lines);
        }
    } elseif (in_array($norm, ['lich', 'hen', 'lich hen', 'sap toi'], true)) {
        $end = (new DateTimeImmutable('today', $tz))->modify('+7 day')->setTimezone($utc)->format('Y-m-d H:i:s');
        $st = $pdo->prepare('SELECT * FROM appointments WHERE starts_at >= UTC_TIMESTAMP() AND starts_at < ? ORDER BY starts_at ASC LIMIT 10');
        $st->execute([$end]);
        $rows = $st->fetchAll();
        $lines = $rows ? ['📅 Lịch hẹn sắp tới:'] : ['📅 7 ngày tới không có lịch hẹn nào.'];
        foreach ($rows as $r) {
            $lines[] = '• ' . format_local_dt($r['starts_at'], $tzName) . ' – ' . $r['title'];
        }
        $reply = implode("\n", $lines);
    } elseif (in_array($norm, ['ghi chu', 'note', 'notes'], true)) {
        $rows = $pdo->query('SELECT * FROM notes ORDER BY updated_at DESC, id DESC LIMIT 5')->fetchAll();
        $lines = $rows ? ['📝 Ghi chú mới nhất:'] : ['📝 Bạn chưa có ghi chú nào.'];
        foreach ($rows as $r) {
            $lines[] = '• ' . $r['title'] . ($r['content'] ? ': ' . mb_substr($r['content'], 0, 180) : '');
        }
        $reply = implode("\n", $lines);
    } else {
        $kw = preg_replace('/^\/?(?:tìm|tim)(?:\s+(?:kiếm|kiem))?\s+/iu', '', $text) ?? $text;
        $kw = trim($kw);
        $found = search_all($pdo, $kw);
        if (!$found['notes'] && !$found['appointments']) {
            $reply = "🔎 Không tìm thấy kết quả cho \"{$kw}\". Gõ \"hướng dẫn\" để xem các lệnh.";
        } else {
            $lines = ["🔎 Kết quả cho \"{$kw}\":"];
            foreach (array_slice($found['notes'], 0, 5) as $n) {
                $lines[] = '• ' . $n['title'] . ($n['content'] ? ': ' . mb_substr($n['content'], 0, 180) : '');
            }
            foreach (array_slice($found['appointments'], 0, 5) as $a) {
                $dt = (new DateTimeImmutable($a['startsAt']))->setTimezone($tz)->format('H:i d/m/Y');
                $lines[] = "• {$dt} – {$a['title']}";
            }
            $reply = implode("\n", $lines);
        }
    }
    zalo_send($token, $chatId, $reply);
}

function run_due_reminders(PDO $pdo, array $cfg, string $tzName): int {
    $owner = trim((string)($cfg['zalo_owner_chat_id'] ?? ''));
    $token = trim((string)($cfg['zalo_bot_token'] ?? ''));
    if ($owner === '' || $token === '' || starts_with_str($token, 'DIEN_')) {
        return 0;
    }
    $rows = $pdo->query(
        "SELECT * FROM appointments
         WHERE reminded_at IS NULL
           AND starts_at > UTC_TIMESTAMP() - INTERVAL 5 MINUTE
           AND starts_at - INTERVAL remind_minutes MINUTE <= UTC_TIMESTAMP()
         ORDER BY starts_at ASC LIMIT 20"
    )->fetchAll();
    $sent = 0;
    $mark = $pdo->prepare('UPDATE appointments SET reminded_at = UTC_TIMESTAMP() WHERE id = ?');
    foreach ($rows as $r) {
        $msg = "⏰ Nhắc hẹn: {$r['title']}\n🕒 " . format_local_dt($r['starts_at'], $tzName);
        if (!empty($r['location'])) {
            $msg .= "\n📍 {$r['location']}";
        }
        if (!empty($r['notes'])) {
            $msg .= "\n📝 {$r['notes']}";
        }
        if (zalo_send($token, $owner, $msg)) {
            $mark->execute([(int)$r['id']]);
            $sent++;
        }
    }
    return $sent;
}

// ---- Routing ----------------------------------------------------------------

$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
$route = $_GET['_route'] ?? null;
if (!is_string($route) || $route === '') {
    $uriPath = parse_url($_SERVER['REQUEST_URI'] ?? '/', PHP_URL_PATH) ?: '/';
    $route = preg_replace('#^.*?/api(?:/index\.php)?#', '', $uriPath) ?: '/';
}
$route = '/' . trim($route, '/');

if ($method === 'GET' && $route === '/health') {
    json_out(200, ['status' => 'ok', 'runtime' => 'php']);
}

if ($method === 'POST' && $route === '/zalo/webhook') {
    $secret = (string)($config['zalo_webhook_secret'] ?? '');
    $given = (string)($_SERVER['HTTP_X_BOT_API_SECRET_TOKEN'] ?? '');
    if ($secret === '' || !hash_equals($secret, $given)) {
        json_out(403, ['message' => 'Unauthorized']);
    }
    $pdo = db($config);
    ensure_schema($pdo);
    handle_zalo_update($pdo, $config, read_json_body(), $tzName);
    json_out(200, ['message' => 'Success']);
}

// Password authentication (accepts either Authorization: Bearer or X-App-Password)
$expectedPw = (string)($config['app_password'] ?? '');
if ($expectedPw === '' || starts_with_str($expectedPw, 'DIEN_')) {
    json_out(503, ['error' => 'Chưa đặt mật khẩu app_password trong file htdocs/api/config.php']);
}
$authHeader = (string)($_SERVER['HTTP_AUTHORIZATION'] ?? $_SERVER['REDIRECT_HTTP_AUTHORIZATION'] ?? '');
$givenPw = starts_with_str($authHeader, 'Bearer ')
    ? substr($authHeader, 7)
    : (string)($_SERVER['HTTP_X_APP_PASSWORD'] ?? '');
if (!hash_equals($expectedPw, $givenPw)) {
    json_out(401, ['error' => 'Sai mật khẩu']);
}

$pdo = db($config);

if ($method === 'GET' && $route === '/auth/check') {
    ensure_schema($pdo);
    json_out(200, ['ok' => true]);
}

// Appointments
if ($route === '/appointments' && $method === 'GET') {
    $upcoming = ($_GET['upcoming'] ?? '') === '1';
    $sql = $upcoming
        ? 'SELECT * FROM appointments WHERE starts_at >= UTC_TIMESTAMP() - INTERVAL 1 HOUR ORDER BY starts_at ASC LIMIT 500'
        : 'SELECT * FROM appointments ORDER BY starts_at ASC LIMIT 500';
    json_out(200, array_map('map_appointment', $pdo->query($sql)->fetchAll()));
}

if ($route === '/appointments' && $method === 'POST') {
    $b = read_json_body();
    $title = clean_text($b, 'title', true);
    $startsAt = parse_iso($b['startsAt'] ?? null, 'startsAt', true);
    $location = clean_text($b, 'location');
    $notes = clean_text($b, 'notes', false, 5000);
    $remind = clean_minutes($b, 'remindMinutes') ?? 30;
    $st = $pdo->prepare('INSERT INTO appointments (title, starts_at, location, notes, remind_minutes) VALUES (?, ?, ?, ?, ?)');
    $st->execute([$title, $startsAt, $location, $notes, $remind]);
    $id = (int)$pdo->lastInsertId();
    $row = $pdo->prepare('SELECT * FROM appointments WHERE id = ?');
    $row->execute([$id]);
    json_out(201, map_appointment($row->fetch()));
}

if (preg_match('#^/appointments/([1-9]\d{0,9})$#', $route, $m)) {
    $id = (int)$m[1];
    if ($method === 'PUT') {
        $b = read_json_body();
        $sets = [];
        $vals = [];
        if (array_key_exists('title', $b)) {
            $sets[] = 'title = ?';
            $vals[] = clean_text($b, 'title', true);
        }
        if (array_key_exists('startsAt', $b)) {
            $sets[] = 'starts_at = ?';
            $vals[] = parse_iso($b['startsAt'], 'startsAt', true);
            $sets[] = 'reminded_at = NULL';
        }
        if (array_key_exists('location', $b)) {
            $sets[] = 'location = ?';
            $vals[] = clean_text($b, 'location');
        }
        if (array_key_exists('notes', $b)) {
            $sets[] = 'notes = ?';
            $vals[] = clean_text($b, 'notes', false, 5000);
        }
        if (array_key_exists('remindMinutes', $b)) {
            $sets[] = 'remind_minutes = ?';
            $vals[] = clean_minutes($b, 'remindMinutes');
            $sets[] = 'reminded_at = NULL';
        }
        $check = $pdo->prepare('SELECT * FROM appointments WHERE id = ?');
        $check->execute([$id]);
        if (!$check->fetch()) {
            json_out(404, ['error' => 'Không tìm thấy']);
        }
        if ($sets) {
            $vals[] = $id;
            $pdo->prepare('UPDATE appointments SET ' . implode(', ', $sets) . ' WHERE id = ?')->execute($vals);
        }
        $check->execute([$id]);
        json_out(200, map_appointment($check->fetch()));
    }
    if ($method === 'DELETE') {
        $st = $pdo->prepare('DELETE FROM appointments WHERE id = ?');
        $st->execute([$id]);
        if ($st->rowCount() === 0) {
            json_out(404, ['error' => 'Không tìm thấy']);
        }
        json_out(204, null);
    }
}

// Notes
if ($route === '/notes' && $method === 'GET') {
    json_out(200, array_map('map_note', $pdo->query('SELECT * FROM notes ORDER BY updated_at DESC, id DESC LIMIT 500')->fetchAll()));
}

if ($route === '/notes' && $method === 'POST') {
    $b = read_json_body();
    $title = clean_text($b, 'title', true);
    $content = clean_text($b, 'content', false, 20000);
    $st = $pdo->prepare('INSERT INTO notes (title, content) VALUES (?, ?)');
    $st->execute([$title, $content]);
    $id = (int)$pdo->lastInsertId();
    $row = $pdo->prepare('SELECT * FROM notes WHERE id = ?');
    $row->execute([$id]);
    json_out(201, map_note($row->fetch()));
}

if (preg_match('#^/notes/([1-9]\d{0,9})$#', $route, $m)) {
    $id = (int)$m[1];
    if ($method === 'PUT') {
        $b = read_json_body();
        $sets = [];
        $vals = [];
        if (array_key_exists('title', $b)) {
            $sets[] = 'title = ?';
            $vals[] = clean_text($b, 'title', true);
        }
        if (array_key_exists('content', $b)) {
            $sets[] = 'content = ?';
            $vals[] = clean_text($b, 'content', false, 20000);
        }
        $check = $pdo->prepare('SELECT * FROM notes WHERE id = ?');
        $check->execute([$id]);
        if (!$check->fetch()) {
            json_out(404, ['error' => 'Không tìm thấy']);
        }
        if ($sets) {
            $vals[] = $id;
            $pdo->prepare('UPDATE notes SET ' . implode(', ', $sets) . ' WHERE id = ?')->execute($vals);
        }
        $check->execute([$id]);
        json_out(200, map_note($check->fetch()));
    }
    if ($method === 'DELETE') {
        $st = $pdo->prepare('DELETE FROM notes WHERE id = ?');
        $st->execute([$id]);
        if ($st->rowCount() === 0) {
            json_out(404, ['error' => 'Không tìm thấy']);
        }
        json_out(204, null);
    }
}

// Search
if ($route === '/search' && $method === 'GET') {
    $q = trim((string)($_GET['q'] ?? ''));
    if ($q === '') {
        json_out(400, ['error' => 'Thiếu từ khóa', 'field' => 'q']);
    }
    json_out(200, search_all($pdo, mb_substr($q, 0, 100)));
}

// Lightweight sync endpoint when running solely on InfinityFree without Railway:
// sends due reminders and checks 1 pending Zalo getUpdates message while the app is open.
if ($route === '/zalo/tick' && $method === 'POST') {
    $reminded = run_due_reminders($pdo, $config, $tzName);
    $token = trim((string)($config['zalo_bot_token'] ?? ''));
    if ($token !== '' && !starts_with_str($token, 'DIEN_') && empty($config['zalo_webhook_secret'])) {
        $upd = zalo_call($token, 'getUpdates', ['timeout' => '1'], 4);
        if (is_array($upd) && ($upd['ok'] ?? false) === true && isset($upd['result'])) {
            handle_zalo_update($pdo, $config, $upd, $tzName);
        }
    }
    json_out(200, ['reminded' => $reminded]);
}

json_out(404, ['error' => 'Không tìm thấy endpoint']);
