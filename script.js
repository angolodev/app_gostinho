let clientes = [];
let itensPedido = [];

window.onload = function() {
  const hoje = new Date();
  const venc = new Date();
  venc.setDate(hoje.getDate() + 3);

  const elPedData = document.getElementById('pedData');
  const elBolData = document.getElementById('outBolDataDoc');
  const elVenc = document.getElementById('dataVencimento');

  if (elPedData) elPedData.innerText = hoje.toLocaleDateString('pt-BR');
  if (elBolData) elBolData.innerText = hoje.toLocaleDateString('pt-BR');
  if (elVenc) elVenc.value = venc.toISOString().split('T')[0];

  gerarPixAutomatico();
};

// Função segura para separar colunas de CSV com aspas
function parseLinhaCSV(linha, sep) {
  const resultado = [];
  let atual = '';
  let dentroAspas = false;

  for (let i = 0; i < linha.length; i++) {
    const char = linha[i];
    if (char === '"') {
      dentroAspas = !dentroAspas;
    } else if (char === sep && !dentroAspas) {
      resultado.push(atual.trim());
      atual = '';
    } else {
      atual += char;
    }
  }
  resultado.push(atual.trim());
  return resultado;
}

// 1. Leitura do CSV de Clientes
document.getElementById('csvInput').addEventListener('change', function(e) {
  const file = e.target.files[0];
  if (!file) return;

  const reader = new FileReader();
  reader.onload = function(event) {
    const texto = event.target.result.replace(/^\uFEFF/, '');
    const linhas = texto.split(/\r?\n/);
    if (linhas.length < 2) {
      alert('O arquivo CSV parece estar vazio.');
      return;
    }

    const sep = linhas[0].includes(';') ? ';' : ',';
    clientes = [];

    for (let i = 1; i < linhas.length; i++) {
      if (!linhas[i].trim()) continue;
      const cols = parseLinhaCSV(linhas[i], sep);

      // Colunas: 0=Código legado | 1=Cliente | 2=CPF/CNPJ | 3=Telefone | 4=Endereço
      const nome = cols[1] || '';
      const doc  = cols[2] || '';
      const tel  = cols[3] || '';
      const end  = cols[4] || '';

      if (nome) {
        clientes.push({ nome, doc, tel, end });
      }
    }

    clientes.sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
    popularSelectClientes(clientes);
    alert(`${clientes.length} clientes carregados com sucesso!`);
  };
  reader.readAsText(file, 'UTF-8');
});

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
  const filtrados = clientes.filter(c => c.nome.toLowerCase().includes(termo));
  popularSelectClientes(filtrados);
}

function selecionarCliente() {
  const select = document.getElementById('clientSelect');
  const nomeSelecionado = select.options[select.selectedIndex]?.text;
  const cli = clientes.find(c => c.nome === nomeSelecionado);
  if (!cli) return;

  document.getElementById('cliNome').value = cli.nome;
  document.getElementById('cliDoc').value = cli.doc;
  document.getElementById('cliEnd').value = cli.end;
  document.getElementById('cliTel').value = cli.tel;
  atualizarDocumentos();
}

// 2. Gerenciamento de Itens do Pedido
function adicionarItem() {
  const desc = document.getElementById('itemDesc').value.trim();
  const qtd = parseFloat(document.getElementById('itemQtd').value) || 0;
  const preco = parseFloat(document.getElementById('itemPreco').value) || 0;

  if (!desc || qtd <= 0 || preco <= 0) {
    alert('Preencha descrição, quantidade e valor unitário.');
    return;
  }

  itensPedido.push({ desc, qtd, preco, subtotal: qtd * preco });
  document.getElementById('itemDesc').value = '';
  document.getElementById('itemQtd').value = '1';
  document.getElementById('itemPreco').value = '';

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
    tbody.innerHTML = '<tr><td colspan="4" style="text-align:center; color:#777;">Nenhum item adicionado</td></tr>';
  } else {
    itensPedido.forEach((item, idx) => {
      total += item.subtotal;

      const li = document.createElement('li');
      li.innerHTML = `<span>${item.qtd}x ${item.desc} - <strong>R$ ${item.subtotal.toFixed(2).replace('.', ',')}</strong></span>
                      <button type="button" class="btn-rem" onclick="removerItem(${idx})">X</button>`;
      ul.appendChild(li);

      const tr = document.createElement('tr');
      tr.innerHTML = `<td>${item.desc}</td>
                      <td style="text-align:center;">${item.qtd}</td>
                      <td style="text-align:right;">${item.preco.toFixed(2).replace('.', ',')}</td>
                      <td style="text-align:right;">${item.subtotal.toFixed(2).replace('.', ',')}</td>`;
      tbody.appendChild(tr);
    });
  }

  document.getElementById('outPedTotal').innerText = formatarMoeda(total);
  document.getElementById('valorCobranca').value = total > 0 ? total.toFixed(2) : '';
  gerarPixAutomatico();
}

// 3. Gerador Oficial de Payload Pix (EMV BR Code + CRC16)
function formatarCampoEMV(id, valor) {
  const len = valor.length.toString().padStart(2, '0');
  return `${id}${len}${valor}`;
}

function calcularCRC16(payload) {
  let crc = 0xFFFF;
  for (let i = 0; i < payload.length; i++) {
    crc ^= payload.charCodeAt(i) << 8;
    for (let j = 0; j < 8; j++) {
      if ((crc & 0x8000) !== 0) {
        crc = (crc << 1) ^ 0x1021;
      } else {
        crc <<= 1;
      }
    }
  }
  return (crc & 0xFFFF).toString(16).toUpperCase().padStart(4, '0');
}

function montarPayloadPix(chave, nomeRecebedor, cidade, valor, txid = 'GOSTINHO') {
  const gui = formatarCampoEMV('00', 'br.gov.bcb.pix');
  const key = formatarCampoEMV('01', chave.trim());
  const merchantAccount = formatarCampoEMV('26', gui + key);

  let payload = '';
  payload += formatarCampoEMV('00', '01');
  payload += merchantAccount;
  payload += formatarCampoEMV('52', '0000');
  payload += formatarCampoEMV('53', '986');

  if (valor && valor > 0) {
    payload += formatarCampoEMV('54', valor.toFixed(2));
  }

  payload += formatarCampoEMV('58', 'BR');
  payload += formatarCampoEMV('59', nomeRecebedor.substring(0, 25));
  payload += formatarCampoEMV('60', cidade.substring(0, 15));
  payload += formatarCampoEMV('62', formatarCampoEMV('05', txid));
  payload += '6304';

  return payload + calcularCRC16(payload);
}

function gerarPixAutomatico() {
  const chaveEl = document.getElementById('pixChave');
  const valorEl = document.getElementById('valorCobranca');
  if (!chaveEl || !valorEl) return;

  const chave = chaveEl.value.trim();
  const valor = parseFloat(valorEl.value) || 0;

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

// 4. Atualização Visual dos Documentos e QR Code
function formatarMoeda(valor) {
  return valor.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

function atualizarDocumentos() {
  const nome = document.getElementById('cliNome').value || '-';
  const doc = document.getElementById('cliDoc').value || '-';
  const tel = document.getElementById('cliTel').value || '-';
  const end = document.getElementById('cliEnd').value || '-';
  const obs = document.getElementById('obsGeral').value || '-';
  const valor = parseFloat(document.getElementById('valorCobranca').value) || 0;
  const vencInput = document.getElementById('dataVencimento').value;
  const pixCodigo = document.getElementById('pixCopiaCola').value.trim();

  document.getElementById('outPedNome').innerText = nome;
  document.getElementById('outPedDoc').innerText = doc;
  document.getElementById('outPedTel').innerText = tel;
  document.getElementById('outPedEnd').innerText = end;
  document.getElementById('outPedObs').innerText = obs;

  document.getElementById('outBolNome').innerText = nome;
  document.getElementById('outBolDoc').innerText = doc;
  document.getElementById('outBolEnd').innerText = end;
  document.getElementById('outBolValor').innerText = formatarMoeda(valor);
  if (obs !== '-') document.getElementById('outBolObs').innerText = obs;

  if (vencInput) {
    const partes = vencInput.split('-');
    document.getElementById('outBolVenc').innerText = `${partes[2]}/${partes[1]}/${partes[0]}`;
  }

  document.getElementById('outBolPixCodigo').innerText = pixCodigo || 'Aguardando valor ou código Pix...';
  if (pixCodigo && typeof QRious !== 'undefined') {
    new QRious({
      element: document.getElementById('qrCanvas'),
      value: pixCodigo,
      size: 135,
      level: 'M'
    });
  }
}

// 5. Controle de Impressão / Geração de PDF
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
