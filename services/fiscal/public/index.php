<?php
declare(strict_types=1);
header('Content-Type: application/json; charset=utf-8');
if ($_SERVER['REQUEST_METHOD'] !== 'POST') { http_response_code(405); echo json_encode(['error' => 'Método não permitido.']); exit; }
$token = getenv('FISCAL_SERVICE_TOKEN') ?: '';
$received = $_SERVER['HTTP_X_FISCAL_TOKEN'] ?? '';
if ($token === '' || !hash_equals($token, $received)) { http_response_code(401); echo json_encode(['error' => 'Serviço fiscal não autorizado.']); exit; }
$payload = json_decode(file_get_contents('php://input') ?: '', true);
$allowed = ['nfce', 'nfe', 'nfse'];
if (!is_array($payload) || !in_array($payload['documentType'] ?? '', $allowed, true)) { http_response_code(400); echo json_encode(['error' => 'Documento fiscal inválido.']); exit; }
if ((int) ($payload['amountCents'] ?? 0) <= 0) { http_response_code(400); echo json_encode(['error' => 'Valor fiscal inválido.']); exit; }
echo json_encode(['status' => 'queued', 'environment' => 'homologation', 'documentType' => $payload['documentType'], 'message' => 'Documento aceito para processamento fiscal gratuito. A transmissão oficial exige certificado, CSC e configuração tributária do estabelecimento.']);
