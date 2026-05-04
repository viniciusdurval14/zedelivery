<?php
// ARQUIVO: public_html/processar_pix.php
// VERSÃO FINAL: Sem multiplicação (Passa o valor exato do JS)

// --- SUAS CHAVES ---
$secretKey = "sk_like_V0oYkxa0NFPgojA2G2zYmqRxcQRre5W9V676gwuLXDNbf05i"; 
$baseUrl   = "https://apiv2.payevo.com.br/functions/v1/transactions";
// -------------------

header('Content-Type: application/json');
header('Access-Control-Allow-Origin: *');

// 1. Recebe dados
$input = json_decode(file_get_contents('php://input'), true);
if (!$input) { echo json_encode(['error'=>true, 'message'=>'JSON vazio']); exit; }

// 2. Tratamento de Dados
$cpfLimpo      = preg_replace('/[^0-9]/', '', $input['document']);
$telefoneLimpo = preg_replace('/[^0-9]/', '', $input['tel']);

// CORREÇÃO AQUI: Não multiplicamos mais por 100 e nem forçamos (int).
// Aceitamos o valor decimal que vem do JS (Ex: 79.90)
$valorFinal = $input['amount']; 

// Força DDI 55 no telefone (Evita erro se o cliente digitar sem)
if (strlen($telefoneLimpo) <= 11) {
    $telefoneComDDI = "55" . $telefoneLimpo;
} else {
    $telefoneComDDI = $telefoneLimpo;
}

// 3. Monta o Payload
$payload = [
    "amount" => $valorFinal, // Envia 79.90 direto
    "paymentMethod" => "PIX",
    "customer" => [
        "name"  => (string)$input['name'],
        "email" => (string)$input['email'],
        "document" => [
            "type"   => "CPF",
            "number" => (string)$cpfLimpo
        ],
        "phone" => (string)$telefoneComDDI
    ],
    // --- LISTA DE ITENS OBRIGATÓRIA ---
    "items" => [
        [
            "title"       => "Pedido Online", 
            "unitPrice"   => $valorFinal, // Envia 79.90 direto
            "quantity"    => 1,
            "externalRef" => "ref_" . time()
        ]
    ]
];

// 4. Autenticação (Basic Auth: KEY + :)
$auth = base64_encode($secretKey . ":");

// 5. Requisição cURL
$ch = curl_init($baseUrl);
curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);
curl_setopt($ch, CURLOPT_POST, true);
curl_setopt($ch, CURLOPT_POSTFIELDS, json_encode($payload));
curl_setopt($ch, CURLOPT_USERAGENT, 'PayEvoClient/1.0');
curl_setopt($ch, CURLOPT_SSL_VERIFYPEER, false);
curl_setopt($ch, CURLOPT_SSL_VERIFYHOST, 0);

curl_setopt($ch, CURLOPT_HTTPHEADER, [
    "Content-Type: application/json",
    "Authorization: Basic " . $auth,
    "accept: application/json"
]);

$response = curl_exec($ch);
$httpCode = curl_getinfo($ch, CURLINFO_HTTP_CODE);
$curlError = curl_error($ch);
curl_close($ch);

// 6. Resposta
if ($curlError) {
    echo json_encode(['error' => true, 'message' => 'Erro Conexão: ' . $curlError]);

} else if ($httpCode >= 200 && $httpCode <= 299) {
    // SUCESSO!
    $res = json_decode($response, true);
    
    // Tenta capturar o QR Code em locais diferentes da resposta
    $qrCodeLink = $res['data']['pix']['qrcode'] ?? $res['pix']['qrcode'] ?? null;
    $paymentId  = $res['data']['id'] ?? $res['id'] ?? null;

    if ($qrCodeLink) {
        echo json_encode([
            "success"      => true,
            "qrCodeText"   => $qrCodeLink,
            "qrCodeBase64" => "", 
            "payment_id"   => $paymentId,
            "is_link"      => (strpos($qrCodeLink, 'http') !== false)
        ]);
    } else {
        echo json_encode(['error' => true, 'message' => 'PayEvo OK, mas sem PIX', 'details' => $res]);
    }

} else {
    // DEBUG: Se der erro, mostra o payload para analisarmos
    echo json_encode([
        'error'       => true, 
        'message'     => "ERRO PAYEVO V2 ($httpCode)", 
        'details'     => json_decode($response) ? json_decode($response) : $response,
        'debug_payload_enviado' => $payload
    ]);
}
?>