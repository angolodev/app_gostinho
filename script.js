let clientes = [];
let itensPedido = [];

// Inicializa datas padrão (Hoje e Vencimento + 3 dias)
window.onload = function() {
  const hoje = new Date();
  const venc = new Date();
  venc.setDate(hoje.getDate() + 3);

  document.getElementById('pedData').innerText = hoje.toLocaleDateString('pt-BR');
  document.getElementById('outBolDataDoc').innerText = hoje.toLocaleDateString('pt-BR');
  document.getElementById('dataVencimento').value = venc.toISOString().split('T')[0];
  atualizarDocumentos();
};

// 1. Leitura do CSV de Clientes
document.getElementById('csvInput').addEventListener('change', function(e) {
  const file = e.target.files[0];
  if (!file) return;

  const reader = new FileReader();
  reader.onload = function(event) {
    const linhas = event.target.result.split(/\r?\n/);
    clientes = [];
    for (let i = 1; i < linhas.length; i++) {
      if (!linhas[i].trim()) continue;
      const sep = linhas[i].includes(';') ? ';' : ',';
      const cols = linhas[i].split(sep).map(c => c.replace(/^"|"$/g, '').trim());
      if (cols[0]) {
        clientes.push({
          nome: cols[0] || '',
          doc: cols[1] || '',
          end: cols[2] || '',
          tel: cols[3] || ''
        });
      }
    }
    popularSelectClientes(clientes);
  };
  reader.readAsText(file, 'UTF-8');
});

function popularSelectClientes(lista) {
  const select = document.getElementById('clientSelect');
  select.innerHTML = '<option value="">-- Selecione um cliente --</option>';
  lista.forEach((cli, index) => {
    const opt = document.createElement('option');
    opt.value = index;
    opt.textContent = cli.nome + (cli.doc ? ` (${cli.doc})` : '');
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
  const nomeSelecionado = select.options[select.selectedIndex]?.text.split(' (')[0];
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

      // Lista no painel de controle
      const li = document.createElement('li');
      li.innerHTML = `<span>${item.qtd}x ${item.desc} - <strong>R$ ${item.subtotal.toFixed(2).replace('.', ',')}</strong></span>
                      <button type="button" class="btn-rem" onclick="removerItem(${idx})">X</button>`;
      ul.appendChild(li);

      // Tabela no documento de Pedido
      const tr = document.createElement('tr');
      tr.innerHTML = `<td>${item.desc}</td>
                      <td style="text-align:center;">${item.qtd}</td>
                      <td style="text-align:right;">${item.preco.toFixed(2).replace('.', ',')}</td>
                      <td style="text-align:right;">${item.subtotal.toFixed(2).replace('.', ',')}</td>`;
      tbody.appendChild(tr);
    });
  }

  document.getElementById('outPedTotal').innerText = formatarMoeda(total);

  // Atualiza automaticamente o valor da cobrança se não houver um Pix com valor fixo colado
  if (total > 0) {
    document.getElementById('valorCobranca').value = total.toFixed(2);
  }
  atualizarDocumentos();
}

// 3. Extração Automática do Valor do Código Pix (Padrão EMV BR Code)
function extrairValorPix(payload) {
  let i = 0;
  while (i < payload.length - 4) {
    const id = payload.substring(i, i + 2);
    const len = parseInt(payload.substring(i + 2, i + 4), 10);
    if (isNaN(len)) break;
    const val = payload.substring(i + 4, i + 4 + len);
    if (id === '54') {
      return parseFloat(val);
    }
    i += 4 + len;
  }
  return null;
}

function processarPix() {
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

  // Preenche Pedido
  document.getElementById('outPedNome').innerText = nome;
  document.getElementById('outPedDoc').innerText = doc;
  document.getElementById('outPedTel').innerText = tel;
  document.getElementById('outPedEnd').innerText = end;
  document.getElementById('outPedObs').innerText = obs;

  // Preenche Boleto
  document.getElementById('outBolNome').innerText = nome;
  document.getElementById('outBolDoc').innerText = doc;
  document.getElementById('outBolEnd').innerText = end;
  document.getElementById('outBolValor').innerText = formatarMoeda(valor);
  if (obs !== '-') document.getElementById('outBolObs').innerText = obs;

  if (vencInput) {
    const partes = vencInput.split('-');
    document.getElementById('outBolVenc').innerText = `${partes[2]}/${partes[1]}/${partes[0]}`;
  }

  // Gera QR Code Pix
  document.getElementById('outBolPixCodigo').innerText = pixCodigo || 'Aguardando código Pix...';
  if (pixCodigo) {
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
