const hoje = new Date();
document.getElementById('viewIssueDate').textContent = hoje.toLocaleDateString('pt-BR');
document.getElementById('dueDate').valueAsDate = hoje;

let listaClientes = [];
let qrImagemManual = false;

function normalizarTexto(txt) {
  return (txt || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
}

// 1. Leitura e Filtro da Planilha CSV de Clientes
document.getElementById('csvInput').addEventListener('change', function(event) {
  const file = event.target.files[0];
  if (!file) return;

  const reader = new FileReader();
  reader.onload = function(e) {
    const texto = e.target.result;
    processarCSV(texto);
    try { localStorage.setItem('clientesCSV', texto); } catch (err) {}
  };
  reader.readAsText(file, 'UTF-8');
});

function renderizarOpcoesClientes(filtro = "") {
  const select = document.getElementById('clientSelect');
  const termo = normalizarTexto(filtro.trim());
  select.innerHTML = '<option value="">-- Selecione um cliente --</option>';

  listaClientes.forEach((cliente, index) => {
    const nomeNorm = normalizarTexto(cliente.nome);
    const docNorm = normalizarTexto(cliente.doc);
    if (!termo || nomeNorm.includes(termo) || docNorm.includes(termo)) {
      const opt = document.createElement('option');
      opt.value = index;
      opt.textContent = cliente.doc ? `${cliente.nome} (${cliente.doc})` : cliente.nome;
      select.appendChild(opt);
    }
  });
}

function filtrarClientes() {
  const termo = document.getElementById('clientSearch').value;
  renderizarOpcoesClientes(termo);
}

function processarCSV(texto) {
  const linhas = texto.split(/\r?\n/).filter(l => l.trim() !== "");
  if (linhas.length < 2) return;

  const separador = linhas[0].includes(';') ? ';' : ',';
  const cabecalho = linhas[0].split(separador).map(c =>
    normalizarTexto(c.trim().replace(/^"|"$/g, ''))
  );

  const idxNome = cabecalho.findIndex(c => c === 'cliente' || c.includes('nome'));
  const idxDoc = cabecalho.findIndex(c => c === 'cpf/cnpj' || c.includes('cpf') || c.includes('cnpj'));
  const idxEnd = cabecalho.findIndex(c => c === 'endereco' || c.includes('end'));
  const idxSit = cabecalho.findIndex(c => c === 'situacao');

  listaClientes = [];

  for (let i = 1; i < linhas.length; i++) {
    const cols = linhas[i].split(separador).map(c => c.trim().replace(/^"|"$/g, ''));
    const nome = idxNome >= 0 ? cols[idxNome] : "";
    const doc = idxDoc >= 0 ? cols[idxDoc] : "";
    const end = idxEnd >= 0 ? cols[idxEnd] : "";
    const situacao = idxSit >= 0 ? cols[idxSit].toLowerCase() : "ativo";

    if (nome && !situacao.includes('inativ')) {
      listaClientes.push({ nome, doc, end });
    }
  }

  listaClientes.sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
  renderizarOpcoesClientes();
}

function selecionarCliente() {
  const idx = document.getElementById('clientSelect').value;
  if (idx === "") return;
  const cliente = listaClientes[idx];
  document.getElementById('payerName').value = cliente.nome || "";
  document.getElementById('payerDoc').value = cliente.doc || "";
  document.getElementById('payerAddress').value = cliente.end || "";
  atualizar();
}

// 2. Upload de Logotipo
document.getElementById('logoInput').addEventListener('change', function(event) {
  const file = event.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = function(e) {
    const img = document.getElementById('logoPreview');
    img.src = e.target.result;
    img.style.display = 'block';
    try { localStorage.setItem('logoData', e.target.result); } catch (err) {}
  };
  reader.readAsDataURL(file);
});

// 3. Upload de Imagem do QR Code do Banco (opcional)
document.getElementById('qrFileInput').addEventListener('change', function(event) {
  const file = event.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = function(e) {
    const qrImg = document.getElementById('qrImage');
    qrImg.src = e.target.result;
    qrImg.style.display = 'block';
    document.getElementById('qrPlaceholder').style.display = 'none';
    qrImagemManual = true;
  };
  reader.readAsDataURL(file);
});

// 4. Atualização do Código Pix do Banco e QR Code
document.getElementById('bankPixCode').addEventListener('input', function() {
  qrImagemManual = false;
  atualizarPixBanco();
});

function atualizarPixBanco() {
  const codigo = document.getElementById('bankPixCode').value.trim();
  const qrImg = document.getElementById('qrImage');
  const qrPlaceholder = document.getElementById('qrPlaceholder');

  if (codigo) {
    document.getElementById('viewPayload').textContent = codigo;
    if (!qrImagemManual) {
      const proto = String.fromCharCode(104, 116, 116, 112, 115, 58, 47, 47);
      const host = "api." + "qrserver." + "com";
      const path = "/v1/" + "create-qr-code/?size=160x160&data=";
      qrImg.src = proto + host + path + encodeURIComponent(codigo);
      qrImg.style.display = 'block';
      qrPlaceholder.style.display = 'none';
    }
  } else {
    document.getElementById('viewPayload').textContent = "Cole o código Pix Copia e Cola do seu banco no formulário...";
    if (!qrImagemManual) {
      qrImg.style.display = 'none';
      qrPlaceholder.style.display = 'block';
    }
  }
}


// 5. Atualização Geral dos Campos
function atualizar() {
  const pixKey = document.getElementById('pixKey').value;
  const merchantName = document.getElementById('merchantName').value;
  const merchantCity = document.getElementById('merchantCity').value;
  const merchantDoc = document.getElementById('merchantDoc').value;
  const amount = document.getElementById('amount').value;
  const dueDate = document.getElementById('dueDate').value;
  const payerName = document.getElementById('payerName').value;
  const payerDoc = document.getElementById('payerDoc').value;
  const payerAddress = document.getElementById('payerAddress').value;
  const description = document.getElementById('description').value;

  try {
    localStorage.setItem('pixKey', pixKey);
    localStorage.setItem('merchantName', merchantName);
    localStorage.setItem('merchantCity', merchantCity);
    localStorage.setItem('merchantDoc', merchantDoc);
  } catch (err) {}

  document.getElementById('viewMerchant').textContent = merchantName || "Nome do Recebedor";
  document.getElementById('viewMerchantDoc').textContent = merchantDoc || "-";
  document.getElementById('viewPixKey').textContent = pixKey || "-";

  if (dueDate) {
    const partes = dueDate.split('-');
    document.getElementById('viewDueDate').textContent = `${partes[2]}/${partes[1]}/${partes[0]}`;
  } else {
    document.getElementById('viewDueDate').textContent = "--/--/----";
  }

  const valorNum = parseFloat(amount);
  document.getElementById('viewAmount').textContent = !isNaN(valorNum)
    ? valorNum.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
    : "R$ 0,00";

  document.getElementById('viewPayerName').textContent = payerName || "Nome do Cliente";
  document.getElementById('viewPayerDoc').textContent = payerDoc ? ` - CPF/CNPJ: ${payerDoc}` : "";
  document.getElementById('viewPayerAddress').textContent = payerAddress || "";
  document.getElementById('viewDescription').textContent = description || "Pagamento referente a produtos/serviços.";
}

function limparCliente() {
  document.getElementById('clientSearch').value = "";
  renderizarOpcoesClientes();
  document.getElementById('clientSelect').value = "";
  document.getElementById('amount').value = "";
  document.getElementById('payerName').value = "";
  document.getElementById('payerDoc').value = "";
  document.getElementById('payerAddress').value = "";
  document.getElementById('description').value = "";
  document.getElementById('bankPixCode').value = "";
  document.getElementById('qrFileInput').value = "";
  qrImagemManual = false;
  atualizar();
  atualizarPixBanco();
}

document.querySelectorAll('.controls input, .controls textarea').forEach(el => {
  if (el.type !== 'file' && el.id !== 'bankPixCode' && el.id !== 'clientSearch') {
    el.addEventListener('input', atualizar);
  }
});

// Carrega dados e planilha CSV salvos anteriormente
try {
  if (localStorage.getItem('pixKey')) document.getElementById('pixKey').value = localStorage.getItem('pixKey');
  if (localStorage.getItem('merchantName')) document.getElementById('merchantName').value = localStorage.getItem('merchantName');
  if (localStorage.getItem('merchantCity')) document.getElementById('merchantCity').value = localStorage.getItem('merchantCity');
  if (localStorage.getItem('merchantDoc')) document.getElementById('merchantDoc').value = localStorage.getItem('merchantDoc');
  if (localStorage.getItem('logoData')) document.getElementById('logoPreview').src = localStorage.getItem('logoData');
  if (localStorage.getItem('clientesCSV')) processarCSV(localStorage.getItem('clientesCSV'));
} catch (err) {}

atualizar();
atualizarPixBanco();
