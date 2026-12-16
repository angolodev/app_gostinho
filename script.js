let clientes = [];
let itensPedido = [];

window.onload = function() {
  const agora = new Date();
  const venc = new Date();
  venc.setDate(agora.getDate() + 7); // Padrão 7 dias igual ao pedido original

  // Gera número do pedido automático: PEDIDO AAAA-MMDDHHMM
  const ano = agora.getFullYear();
  const mes = String(agora.getMonth() + 1).padStart(2, '0');
  const dia = String(agora.getDate()).padStart(2, '0');
  const hora = String(agora.getHours()).padStart(2, '0');
  const min = String(agora.getMinutes()).padStart(2, '0');
  document.getElementById('outPedNumero').innerText = `PEDIDO ${ano}-${mes}${dia}${hora}${min}`;

  document.getElementById('pedData').innerText = agora.toLocaleDateString('pt-BR');
  document.getElementById('outBolDataDoc').innerText = agora.toLocaleDateString('pt-BR');
  document.getElementById('dataVencimento').value = venc.toISOString().split('T')[0];

  gerarPixAutomatico();
};

// 1. Leitura Robusta do CSV de Clientes (Suporta UTF-8 e Excel Windows)
function carregarCSV(input) {
  const file = input.files && input.files[0];
  if (!file) return;

  const reader = new FileReader();
  reader.onload = function(event) {
    let texto = event.target.result;
    // Se houver caracteres corrompidos de acento (Excel ANSI), relê em ISO-8859-1
    if (texto.includes('\uFFFD')) {
      const readerAnsi = new FileReader();
      readerAnsi.onload = function(e2) {
        processarTextoCSV(e2.target.result);
      };
      readerAnsi.readAsText(file, 'ISO-8859-1');
      return;
    }
    processarTextoCSV(texto);
  };
  reader.readAsText(file, 'UTF-8');
}

function parseLinhaCSV(linha, sep) {
  const res = [];
  let cur = '';
  let aspas = false;
  for (let i = 0; i < linha.length; i++) {
    const ch = linha[i];
    if (ch === '"') {
      aspas = !aspas;
    } else if (ch === sep && !aspas) {
      res.push(cur.trim());
      cur = '';
    } else {
      cur += ch;
    }
  }
  res.push(cur.trim());
  return res;
}

function processarTextoCSV(textoBruto) {
  const texto = textoBruto.replace(/^\uFEFF/, '');
  const linhas = texto.split(/\r?\n/).filter(l => l.trim() !== '');
  if (linhas.length < 2) {
    alert('Arquivo CSV vazio ou inválido.');
    return;
  }

  const sep = linhas[0].includes(';') ? ';' : ',';
  clientes = [];

  for (let i = 1; i < linhas.length; i++) {
    const cols = parseLinhaCSV(linhas[i], sep);
    // Layout: 0=Código legado | 1=Cliente | 2=CPF/CNPJ | 3=Telefone | 4=Endereço
    const nome = cols[1] || cols[0] || '';
    const doc  = cols[2] || '';
    const tel  = cols[3] || '';
    const end  = cols[4] || '';

    if (nome) {
      clientes.push({ nome, doc, tel, end });
    }
  }

  clientes.sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
  popularSelectClientes(clientes);
  document.getElementById('statusCsv').innerText = `✓ ${clientes.length} clientes carregados!`;
}

function popularSelectClientes(lista) {
  const select = document.getElementById('clientSelect');
  select.innerHTML = `<option value="">-- Selecione um cliente (${lista.length}) --</option>`;
  lista.forEach((cli, index) => {
    const opt = document.createElement('option');
    opt.value = index;
    opt.textContent = cli.nome;
    select.appendChild(opt);
  });
}

function filtrarClientes() {
  const termo = document.getElementById('clientSearch').value.toLowerCase();
  const filtrados = clientes.filter(c =>
    c.nome.toLowerCase().includes(termo) || c.doc.toLowerCase().includes(termo)
  );
  popularSelectClientes(filtrados);
}

function selecionarCliente() {
  const select = document.getElementById('clientSelect');
  const nomeSelecionado = select.options[select.selectedIndex]?.text;
  const cli = clientes.find(c => c.nome === nomeSelecionado);
  if (!cli) return;

  document.getElementById('cliNome').value = cli.nome;
  document.getElementById('cliDoc').value = cli.doc;
  document.getElementById('cliTel').value = cli.tel;
  document.getElementById('cliEnd').value = cli.end;
  atualizarDocumentos();
}

// 2. Seleção de Produto Pré-Cadastrado e Itens do Pedido
function selecionarProdutoPadrao() {
  const val = document.getElementById('prodSelect').value;
  if (!val) return;
  const [sku, desc, preco] = val.split('|');
  document.getElementById('itemSku').value = sku;
  document.getElementById('itemDesc').value = desc;
  document.getElementById('itemPreco').value = preco;
}

function adicionarItem() {
  const sku = document.getElementById('itemSku').value.trim();
  const desc = document.getElementById('itemDesc').value.trim();
  const qtd = parseFloat(document.getElementById('itemQtd').value) || 0;
  const unid = document.getElementById('itemUnid').value.trim() || 'Pacote';
  const preco = parseFloat(document.getElementById('itemPreco').value) || 0;
  const desconto = parseFloat(document.getElementById('itemDescVal').value) || 0;

  if (!desc || qtd <= 0 || preco <= 0) {
    alert('Preencha descrição, quantidade e preço unitário.');
    return;
  }

  const subtotal = Math.max(0, (qtd * preco) - desconto);
  itensPedido.push({ sku, desc, qtd, unid, preco, desconto, subtotal });

  document.getElementById('prodSelect').value = '';
  document.getElementById('itemSku').value = '';
  document.getElementById('itemDesc').value = '';
  document.getElementById('itemQtd').value = '1';
  document.getElementById('itemPreco').value = '';
  document.getElementById('itemDescVal').value = '0';

  renderizarItens();
}

function removerItem(index) {
  itensPedido.splice(index, 1);
  renderizarItens();
}

function renderizarItens() {
  const ul = document.getElementById('listaItensControl');
  const tbody = document.getElementById('outPedItens');
  ul.innerHTML = '';
  tbody.innerHTML = '';

  let total = 0;

  if (itensPedido.length === 0) {
    tbody.innerHTML = '<tr><td colspan="5" style="text-align:center; color:#888; padding:18px;">Nenhum produto adicionado</td></tr>';
  } else {
    itensPedido.forEach((item, idx) => {
      total += item.subtotal;

      const li = document.createElement('li');
      li.innerHTML = `<span>${item.qtd} ${item.unid} — ${item.desc} <strong>(${formatarMoeda(item.subtotal)})</strong></span>
                      <button type="button" class="btn-rem" onclick="removerItem(${idx})">X</button>`;
      ul.appendChild(li);

      const descTexto = item.desconto > 0 ? formatarMoeda(item.desconto) : '—';
      const skuHtml = item.sku ? `<span class="ped-sku">${item.sku}</span>` : '';

      const tr = document.createElement('tr');
      tr.innerHTML = `<td><strong>${item.desc}</strong>${skuHtml}</td>
                      <td style="text-align:center;">${item.qtd} ${item.unid}</td>
                      <td style="text-align:right;">${formatarMoeda(item.preco)}</td>
                      <td style="text-align:right;">${descTexto}</td>
                      <td style="text-align:right;"><strong>${formatarMoeda(item.subtotal)}</strong></td>`;
      tbody.appendChild(tr);
    });
  }

  document.getElementById('outPedTotal').innerText = formatarMoeda(total);
  document.getElementById('valorCobranca').value = total > 0 ? total.toFixed(2) : '';
  gerarPixAutomatico();
}

// 3. Gerador Oficial de Payload Pix (EMV BR Code + CRC16)
function formatarCampoEMV(id, valor) {
  return `${id}${valor.length.toString().padStart(2, '0')}${valor}`;
}

function calcularCRC16(payload) {
  let crc = 0xFFFF;
  for (let i = 0; i < payload.length; i++) {
    crc ^= payload.charCodeAt(i) << 8;
    for (let j = 0; j < 8; j++) {
      crc = ((crc & 0x8000) !== 0) ? ((crc << 1) ^ 0x1021) : (crc << 1);
    }
  }
  return (crc & 0xFFFF).toString(16).toUpperCase().padStart(4, '0');
}

function montarPayloadPix(chave, nomeRecebedor, cidade, valor, txid = 'GOSTINHO') {
  const gui = formatarCampoEMV('00', 'br.gov.bcb.pix');
  const key = formatarCampoEMV('01', chave.trim());
  const merchantAccount = formatarCampoEMV('26', gui + key);

  let payload = formatarCampoEMV('00', '01') +
                merchantAccount +
                formatarCampoEMV('52', '0000') +
                formatarCampoEMV('53', '986');

  if (valor && valor > 0) {
    payload += formatarCampoEMV('54', valor.toFixed(2));
  }

  payload += formatarCampoEMV('58', 'BR') +
             formatarCampoEMV('59', nomeRecebedor.substring(0, 25)) +
             formatarCampoEMV('60', cidade.substring(0, 15)) +
             formatarCampoEMV('62', formatarCampoEMV('05', txid)) +
             '6304';

  return payload + calcularCRC16(payload);
}

function gerarPixAutomatico() {
  const chave = document.getElementById('pixChave').value.trim();
  const valor = parseFloat(document.getElementById('valorCobranca').value) || 0;

  if (chave) {
    const brCode = montarPayloadPix(chave, 'GOSTINHO DE MINAS RN', 'PARNAMIRIM', valor);
    document.getElementById('pixCopiaCola').value = brCode;
  }
  atualizarDocumentos();
}

function extrairValorPix(payload) {
  let i = 0;
  while (i < payload.length - 4) {
    const id = payload.substring(i, i + 2);
    const len = parseInt(payload.substring(i + 2, i + 4), 10);
    if (isNaN(len)) break;
    const val = payload.substring(i + 4, i + 4 + len);
    if (id === '54') return parseFloat(val);
    i += 4 + len;
  }
  return null;
}

function processarPixManual() {
  const codigo = document.getElementById('pixCopiaCola').value.trim();
  if (codigo) {
    const valorExtraido = extrairValorPix(codigo);
    if (valorExtraido !== null && !isNaN(valorExtraido)) {
      document.getElementById('valorCobranca').value = valorExtraido.toFixed(2);
    }
  }
  atualizarDocumentos();
}

// 4. Atualização Visual dos Documentos e QR Codes
function formatarMoeda(valor) {
  return valor.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

function atualizarDocumentos() {
  const nome = document.getElementById('cliNome').value || '-';
  const doc = document.getElementById('cliDoc').value || '-';
  const tel = document.getElementById('cliTel').value || '-';
  const end = document.getElementById('cliEnd').value || '-';
  const obs = document.getElementById('obsGeral').value || '-';
  const formaPag = document.getElementById('formaPagamento').value || '-';
  const vendedor = document.getElementById('vendedorNome').value || 'Daniel Angolo';
  const valor = parseFloat(document.getElementById('valorCobranca').value) || 0;
  const vencInput = document.getElementById('dataVencimento').value;
  const pixCodigo = document.getElementById('pixCopiaCola').value.trim();

  // Atualiza Pedido
  document.getElementById('outPedVendedor').innerText = vendedor;
  document.getElementById('outPedNome').innerText = nome;
  document.getElementById('outPedDoc').innerText = doc;
  document.getElementById('outPedTel').innerText = tel;
  document.getElementById('outPedEnd').innerText = end;
  document.getElementById('outPedObs').innerText = obs;
  document.getElementById('outPedFormaPag').innerText = formaPag;

  // Atualiza Boleto
  document.getElementById('outBolNome').innerText = nome;
  document.getElementById('outBolDoc').innerText = doc;
  document.getElementById('outBolEnd').innerText = end;
  document.getElementById('outBolValor').innerText = formatarMoeda(valor);
  if (obs !== '-') document.getElementById('outBolObs').innerText = obs;

  if (vencInput) {
    const p = vencInput.split('-');
    const dataFormatada = `${p[2]}/${p[1]}/${p[0]}`;
    document.getElementById('outPedVenc').innerText = dataFormatada;
    document.getElementById('outBolVenc').innerText = dataFormatada;
  }

  // Atualiza QR Code nos dois documentos
  document.getElementById('outBolPixCodigo').innerText = pixCodigo || 'Aguardando valor ou código Pix...';
  if (pixCodigo && typeof QRious !== 'undefined') {
    new QRious({ element: document.getElementById('qrCanvasPedido'), value: pixCodigo, size: 115, level: 'M' });
    new QRious({ element: document.getElementById('qrCanvas'), value: pixCodigo, size: 135, level: 'M' });
  }
}

// 5. Impressão / Salvar PDF
function gerarSaida(tipo) {
  const docPedido = document.getElementById('docPedido');
  const docBoleto = document.getElementById('docBoleto');
  const quebra = document.getElementById('quebraPagina');

  docPedido.classList.remove('oculto-impressao');
  docBoleto.classList.remove('oculto-impressao');
  quebra.classList.remove('oculto-impressao');

  if (tipo === 'pedido') {
    docBoleto.classList.add('oculto-impressao');
    quebra.classList.add('oculto-impressao');
  } else if (tipo === 'boleto') {
    docPedido.classList.add('oculto-impressao');
    quebra.classList.add('oculto-impressao');
  }

  window.print();
}
