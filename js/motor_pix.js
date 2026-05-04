// Função interna que pede os dados e gera o QR Code
async function iniciarFluxoPix(tipoEntrega) {
    
    // 1. Lê o preço da tela
    let precoTexto = document.querySelector('#precoProduto').innerText;
    
    // Limpa tudo que não é número ou vírgula e troca vírgula por ponto
    let valorLimpo = precoTexto.replace(/[^0-9,]/g, '').replace(',', '.');
    
    // CORREÇÃO AQUI: Não multiplicamos mais por 100. 
    // A PayEvo quer o valor FLOAT (ex: 10.00)
    let valorParaApi = parseFloat(valorLimpo); 

    // 2. Coleta dados do cliente (Nome e CPF)
    const steps = ['1', '2'];
    const Queue = Swal.mixin({
        progressSteps: steps,
        confirmButtonText: 'Próximo >',
        confirmButtonColor: 'green',
        allowOutsideClick: false,
        showCancelButton: true,
        cancelButtonText: 'Cancelar'
    });

    // Etapa 1: Dados Pessoais
    const { value: dadosPessoais } = await Queue.fire({
        title: 'Dados para o Pedido',
        text: tipoEntrega, 
        html: `
            <input id="input-nome" class="swal2-input" placeholder="Nome Completo">
            <input id="input-cpf" class="swal2-input" placeholder="CPF (Somente números)">
        `,
        currentProgressStep: 0,
        preConfirm: () => {
            const nome = document.getElementById('input-nome').value;
            const cpf = document.getElementById('input-cpf').value;
            if (!nome || !cpf) { Swal.showValidationMessage('Preencha nome e CPF'); }
            return { nome, cpf };
        }
    });

    if (!dadosPessoais) return;

    // Etapa 2: Contato
    const { value: contato } = await Queue.fire({
        title: 'Onde enviamos o comprovante?',
        html: `
            <input id="input-email" class="swal2-input" placeholder="Seu E-mail">
            <input id="input-zap" class="swal2-input" placeholder="WhatsApp com DDD">
        `,
        currentProgressStep: 1,
        confirmButtonText: 'Gerar Pix Agora 🚀',
        preConfirm: () => {
            const email = document.getElementById('input-email').value;
            const zap = document.getElementById('input-zap').value;
            if (!email || !zap) { Swal.showValidationMessage('Precisamos do contato'); }
            return { email, zap };
        }
    });

    if (!contato) return;

    // 3. Chama o Backend
    Swal.fire({
        title: 'Gerando QR Code...',
        html: 'Aguarde um momento.',
        allowOutsideClick: false,
        didOpen: () => Swal.showLoading()
    });

    try {
        const response = await fetch('../processar_pix.php', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                name: dadosPessoais.nome,
                document: dadosPessoais.cpf,
                email: contato.email,
                tel: contato.zap,
                amount: valorParaApi, // AQUI: Enviamos o valor normal (ex: 10.00)
                env: tipoEntrega
            })
        });

        const resultado = await response.json();

        if (resultado.error) {
            throw new Error(resultado.message || 'Erro desconhecido');
        }

        // 4. Mostra o Pix na tela
        let copiaCola = resultado.qrcode_text || resultado.emv || resultado.qrcode || "Erro ao ler código";
        let imagemQr = resultado.qrcode_url || resultado.image_base64; 

        let htmlPix = `<p style="font-size: 18px;">Valor: <b>${precoTexto}</b></p>`;
        
        if(imagemQr) {
            let srcImg = imagemQr.startsWith('http') ? imagemQr : `data:image/png;base64,${imagemQr}`;
            htmlPix += `<img src="${srcImg}" style="width: 200px; margin: 10px auto;">`;
        } else {
            htmlPix += `<p>Use o Copia e Cola abaixo no seu banco:</p>`;
        }

        htmlPix += `
            <textarea id="pix-code" style="width:100%; height:70px; font-size:11px; margin-top:10px;" readonly>${copiaCola}</textarea>
            <br><br>
            <button onclick="copiarCodigo()" class="swal2-confirm swal2-styled" style="background-color: #28a745;">Copiar Código Pix</button>
        `;

        Swal.fire({
            title: 'Pagamento Pix Gerado! 🎉',
            html: htmlPix,
            showConfirmButton: false,
            showCloseButton: true,
            allowOutsideClick: false
        });

    } catch (erro) {
        console.error(erro);
        Swal.fire('Ops!', 'Não foi possível gerar o Pix. Verifique o console ou o arquivo PHP.', 'error');
    }
}