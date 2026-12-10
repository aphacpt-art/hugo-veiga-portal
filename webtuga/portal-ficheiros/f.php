<?php
// Entrega ficheiros do portal Hugo Veiga só com link assinado e dentro do prazo.
declare(strict_types=1);
$cfg = require __DIR__ . '/config.php';

function falhar(int $codigo, string $msg): void { http_response_code($codigo); header('Content-Type: text/plain; charset=utf-8'); echo $msg; exit; }

$origem = $_SERVER['HTTP_ORIGIN'] ?? '';
if ($origem !== '' && in_array($origem, $cfg['origens'], true)) {
  header('Access-Control-Allow-Origin: ' . $origem);
  header('Vary: Origin');
  header('Access-Control-Allow-Headers: Range');
  header('Access-Control-Expose-Headers: Accept-Ranges, Content-Range, Content-Length, Content-Encoding');
}
if (($_SERVER['REQUEST_METHOD'] ?? '') === 'OPTIONS') { http_response_code(204); exit; }

$a = (string)($_GET['a'] ?? ''); $p = (string)($_GET['p'] ?? ''); $e = (string)($_GET['e'] ?? '');
$d = (string)($_GET['d'] ?? '0'); $n = (string)($_GET['n'] ?? ''); $s = (string)($_GET['s'] ?? '');
$esperada = hash_hmac('sha256', implode('|', [$a, $p, $e, $d, $n]), $cfg['segredo']);
if (!hash_equals($esperada, $s)) falhar(403, 'Link inválido.');
if (!ctype_digit($e) || (int)$e < time()) falhar(410, 'Este link expirou. Volte ao portal e abra o documento de novo.');

$base = realpath($cfg['base']);
if ($base === false) falhar(500, 'Pasta de catálogos não encontrada.');

// ---- Importação a partir do Google Drive (pasta partilhada por link) ----
function obter(string $url, ?string $destino = null): array {
  $ch = curl_init($url);
  $fh = null;
  $op = [CURLOPT_FOLLOWLOCATION => true, CURLOPT_MAXREDIRS => 8, CURLOPT_CONNECTTIMEOUT => 20, CURLOPT_TIMEOUT => 900,
    CURLOPT_USERAGENT => 'Mozilla/5.0 (portal Hugo Veiga)', CURLOPT_SSL_VERIFYPEER => true];
  if ($destino !== null) { $fh = fopen($destino, 'wb'); $op[CURLOPT_FILE] = $fh; } else { $op[CURLOPT_RETURNTRANSFER] = true; }
  curl_setopt_array($ch, $op);
  $corpo = curl_exec($ch);
  $info = ['codigo' => (int)curl_getinfo($ch, CURLINFO_RESPONSE_CODE), 'tipo' => (string)curl_getinfo($ch, CURLINFO_CONTENT_TYPE), 'erro' => curl_error($ch)];
  curl_close($ch);
  if ($fh) fclose($fh);
  return [$destino === null ? (string)$corpo : '', $info];
}
function listarDrive(string $id, string $pasta, string $sub, int $nivel, array &$saida): void {
  if ($nivel > 4) return;
  [$html, $info] = obter('https://drive.google.com/embeddedfolderview?id=' . rawurlencode($id));
  if ($info['codigo'] !== 200) throw new RuntimeException('Não consegui abrir a pasta do Drive (confirme que está partilhada por link).');
  preg_match_all('#id="entry-([\w-]+)".*?href="([^"]+)".*?class="flip-entry-title">(.*?)</div>#s', $html, $m, PREG_SET_ORDER);
  foreach ($m as [, $fid, $href, $titulo]) {
    $titulo = trim(html_entity_decode(strip_tags($titulo), ENT_QUOTES | ENT_HTML5, 'UTF-8'));
    if (strpos($href, '/folders/') !== false) {
      if ($nivel === 0) listarDrive($fid, $titulo, '', 1, $saida);
      else listarDrive($fid, $pasta, trim($sub . ' ' . $titulo), $nivel + 1, $saida);
    } elseif ($nivel > 0 && preg_match('/\.(pdf|xlsx|xls|csv)$/i', $titulo)) {
      $saida[] = ['id' => $fid, 'pasta' => $pasta, 'sub' => $sub, 'nome' => $titulo];
    }
  }
}
if ($a === 'dl') {
  if (!preg_match('/^[\w-]{10,}$/', $p)) falhar(400, 'Pasta inválida.');
  @set_time_limit(300);
  $saida = [];
  try { listarDrive($p, '', '', 0, $saida); } catch (RuntimeException $ex) { falhar(502, $ex->getMessage()); }
  header('Content-Type: application/json; charset=utf-8');
  echo json_encode(['ficheiros' => $saida], JSON_UNESCAPED_UNICODE);
  exit;
}
if ($a === 'dc') {
  // p = id do ficheiro no Drive; n = "<pasta da marca>/<nome do ficheiro>"
  if (!preg_match('/^[\w-]{10,}$/', $p)) falhar(400, 'Ficheiro inválido.');
  $partes = explode('/', $n);
  if (count($partes) !== 2 || $partes[0] === '' || $partes[1] === '' || strpos($n, '..') !== false || !preg_match('/\.(pdf|xlsx|xls|csv)$/i', $partes[1])) falhar(400, 'Destino inválido.');
  $dir = $base . '/' . $partes[0];
  if (!is_dir($dir) && !mkdir($dir, 0755, true)) falhar(500, 'Não consegui criar a pasta.');
  $final = $dir . '/' . $partes[1];
  header('Content-Type: application/json; charset=utf-8');
  if (is_file($final) && filesize($final) > 0) { echo json_encode(['estado' => 'ja_existe']); exit; }
  @set_time_limit(0);
  $tmp = $final . '.parcial';
  [, $info] = obter('https://drive.usercontent.google.com/download?id=' . rawurlencode($p) . '&export=download&confirm=t', $tmp);
  if ($info['codigo'] !== 200 || stripos($info['tipo'], 'text/html') === 0 || filesize($tmp) === 0) {
    @unlink($tmp);
    falhar(502, 'O Drive não entregou o ficheiro (' . $info['codigo'] . ' ' . $info['erro'] . '). Confirme que a pasta está partilhada por link.');
  }
  rename($tmp, $final);
  echo json_encode(['estado' => 'copiado', 'tamanho' => filesize($final)]);
  exit;
}

$alvo = realpath($base . '/' . ltrim($p, '/'));
if ($alvo === false || strpos($alvo, $base . DIRECTORY_SEPARATOR) !== 0 && $alvo !== $base) falhar(404, 'Não encontrado.');

if ($a === 'l') {
  if (!is_dir($alvo)) falhar(404, 'Pasta não encontrada.');
  $lista = [];
  foreach (scandir($alvo) as $f) {
    if ($f[0] === '.' ) continue;
    $c = $alvo . '/' . $f;
    if (is_file($c) && preg_match('/\.(pdf|xlsx|xls|csv)$/i', $f)) $lista[] = ['nome' => $f, 'tamanho' => filesize($c), 'modificado' => filemtime($c)];
  }
  header('Content-Type: application/json; charset=utf-8');
  header('Cache-Control: no-store');
  echo json_encode(['ficheiros' => $lista], JSON_UNESCAPED_UNICODE);
  exit;
}
if ($a !== 'f' || !is_file($alvo)) falhar(404, 'Não encontrado.');

$tipos = ['pdf' => 'application/pdf', 'xlsx' => 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'xls' => 'application/vnd.ms-excel', 'csv' => 'text/csv'];
$ext = strtolower(pathinfo($alvo, PATHINFO_EXTENSION));
$tamanho = filesize($alvo);
$nome = $n !== '' ? $n : basename($alvo);
$nomeAscii = preg_replace('/[^A-Za-z0-9._ -]/', '_', $nome);

header('Content-Type: ' . ($tipos[$ext] ?? 'application/octet-stream'));
header('Accept-Ranges: bytes');
header('Cache-Control: private, max-age=600');
header('X-Content-Type-Options: nosniff');
header('Content-Disposition: ' . ($d === '1' ? 'attachment' : 'inline') . '; filename="' . $nomeAscii . '"; filename*=UTF-8\'\'' . rawurlencode($nome));

$inicio = 0; $fim = $tamanho - 1;
if (isset($_SERVER['HTTP_RANGE']) && preg_match('/bytes=(\d*)-(\d*)/', $_SERVER['HTTP_RANGE'], $m)) {
  if ($m[1] === '' && $m[2] !== '') { $inicio = max(0, $tamanho - (int)$m[2]); }
  else { $inicio = (int)$m[1]; if ($m[2] !== '') $fim = min((int)$m[2], $tamanho - 1); }
  if ($inicio > $fim || $inicio >= $tamanho) { header("Content-Range: bytes */$tamanho"); falhar(416, 'Intervalo inválido.'); }
  http_response_code(206);
  header("Content-Range: bytes $inicio-$fim/$tamanho");
}
header('Content-Length: ' . ($fim - $inicio + 1));
if (($_SERVER['REQUEST_METHOD'] ?? '') === 'HEAD') exit;

@set_time_limit(0);
while (ob_get_level()) ob_end_clean();
$fh = fopen($alvo, 'rb');
fseek($fh, $inicio);
$falta = $fim - $inicio + 1;
while ($falta > 0 && !feof($fh) && !connection_aborted()) {
  $bloco = fread($fh, (int)min(1048576, $falta));
  echo $bloco; flush();
  $falta -= strlen($bloco);
}
fclose($fh);
