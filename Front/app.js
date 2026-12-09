const API_URL = 'http://localhost:3000/api';

let paginaAtual = 1;
const limitePorPagina = 4;

// Carrega destaques e opções do select de inscrição
async function carregarDestaquesESelect() {
  const resp = await fetch(`${API_URL}/atividades?limite=50`);
  const json = await resp.json();
  const atividades = json.dados || [];

  // Destaques
  const containerDestaques = document.getElementById('lista-destaques');
  const destaques = atividades.filter(a => a.destaque === 1);
  containerDestaques.innerHTML = destaques.map(item => `
    <div class="card">
      <span class="card-tag">${escapeHtml(item.tipo)}</span>
      <h4>${escapeHtml(item.titulo)}</h4>
      <p style="color: var(--text-muted); font-size: 0.9rem; margin: 8px 0;">${escapeHtml(item.descricao)}</p>
      <small>🎙️ ${escapeHtml(item.palestrante)} • 🕒 ${escapeHtml(item.data_hora)}</small>
    </div>
  `).join('');

  // Select do formulário de inscrição
  const selectInsc = document.getElementById('insc-atividade');
  selectInsc.innerHTML = '<option value="">Selecione a palestra ou oficina...</option>' +
    atividades.map(a => `<option value="${a.id}">${escapeHtml(a.titulo)} (${escapeHtml(a.data_hora)})</option>`).join('');
}

// Carrega programação paginada, filtrada e ordenada (DSB2)
async function carregarProgramacao() {
  const busca = document.getElementById('filtro-busca').value;
  const tipo = document.getElementById('filtro-tipo').value;
  const ordenarPor = document.getElementById('ordenar-por').value;
  const ordem = document.getElementById('ordem-direcao').value;

  const params = new URLSearchParams({
    busca,
    tipo,
    ordenarPor,
    ordem,
    pagina: paginaAtual,
    limite: limitePorPagina
  });

  const resp = await fetch(`${API_URL}/atividades?${params.toString()}`);
  const json = await resp.json();
  const lista = document.getElementById('lista-programacao');

  if (!json.dados || json.dados.length === 0) {
    lista.innerHTML = '<p style="color: var(--text-muted);">Nenhuma atividade encontrada com esses filtros.</p>';
  } else {
    lista.innerHTML = json.dados.map(item => `
      <div class="atividade-item">
        <div>
          <span class="card-tag">${escapeHtml(item.tipo)}</span>
          <h4>${escapeHtml(item.titulo)}</h4>
          <p style="color: var(--text-muted); font-size: 0.92rem;">${escapeHtml(item.descricao)}</p>
          <div class="atividade-meta">
            🎙️ <strong>${escapeHtml(item.palestrante)}</strong> | 🕒 ${escapeHtml(item.data_hora)} | 📍 ${escapeHtml(item.local)} | 🎟️ ${item.vagas} vagas
          </div>
        </div>
        <div class="atividade-acoes">
          <button class="btn-secondary" onclick='prepararEdicao(${JSON.stringify(item)})'>Editar</button>
          <button class="btn-danger" onclick="excluirAtividade(${item.id})">Excluir</button>
        </div>
      </div>
    `).join('');
  }

  const { paginaAtual: pag, totalPaginas, totalRegistros } = json.paginacao;
  document.getElementById('info-pagina').textContent = `Página ${pag} de ${totalPaginas} (${totalRegistros} registros)`;
  document.getElementById('btn-anterior').disabled = pag <= 1;
  document.getElementById('btn-proxima').disabled = pag >= totalPaginas;
}

// Previne XSS ao renderizar strings vindas da API
function escapeHtml(str) {
  return String(str)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#039;');
}

// Eventos de Filtro e Paginação
document.getElementById('btn-filtrar').addEventListener('click', () => {
  paginaAtual = 1;
  carregarProgramacao();
});

document.getElementById('btn-anterior').addEventListener('click', () => {
  if (paginaAtual > 1) {
    paginaAtual--;
    carregarProgramacao();
  }
});

document.getElementById('btn-proxima').addEventListener('click', () => {
  paginaAtual++;
  carregarProgramacao();
});

// Inscrição no evento
document.getElementById('form-inscricao').addEventListener('submit', async (e) => {
  e.preventDefault();
  const payload = {
    nome: document.getElementById('insc-nome').value,
    email: document.getElementById('insc-email').value,
    atividade_id: document.getElementById('insc-atividade').value
  };

  const resp = await fetch(`${API_URL}/inscricoes`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });

  const data = await resp.json();
  const msg = document.getElementById('msg-inscricao');
  if (resp.ok) {
    msg.style.color = 'var(--success)';
    msg.textContent = data.mensagem;
    e.target.reset();
  } else {
    msg.style.color = 'var(--danger)';
    msg.textContent = data.erro;
  }
});

// CRUD: Inclusão e Alteração (BD2)
document.getElementById('form-atividade').addEventListener('submit', async (e) => {
  e.preventDefault();
  const id = document.getElementById('ativ-id').value;
  const payload = {
    titulo: document.getElementById('ativ-titulo').value,
    palestrante: document.getElementById('ativ-palestrante').value,
    tipo: document.getElementById('ativ-tipo').value,
    data_hora: document.getElementById('ativ-data').value,
    local: document.getElementById('ativ-local').value,
    vagas: document.getElementById('ativ-vagas').value,
    descricao: document.getElementById('ativ-descricao').value,
    destaque: document.getElementById('ativ-destaque').checked
  };

  const url = id ? `${API_URL}/atividades/${id}` : `${API_URL}/atividades`;
  const method = id ? 'PUT' : 'POST';

  const resp = await fetch(url, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });

  const data = await resp.json();
  const msg = document.getElementById('msg-crud');

  if (resp.ok) {
    msg.style.color = 'var(--success)';
    msg.textContent = data.mensagem;
    resetarFormularioCrud();
    carregarProgramacao();
    carregarDestaquesESelect();
  } else {
    msg.style.color = 'var(--danger)';
    msg.textContent = data.erro;
  }
});

function prepararEdicao(item) {
  document.getElementById('ativ-id').value = item.id;
  document.getElementById('ativ-titulo').value = item.titulo;
  document.getElementById('ativ-palestrante').value = item.palestrante;
  document.getElementById('ativ-tipo').value = item.tipo;
  document.getElementById('ativ-data').value = item.data_hora;
  document.getElementById('ativ-local').value = item.local;
  document.getElementById('ativ-vagas').value = item.vagas;
  document.getElementById('ativ-descricao').value = item.descricao;
  document.getElementById('ativ-destaque').checked = item.destaque === 1;

  document.getElementById('titulo-form-crud').textContent = `✏️ Editando Atividade #${item.id}`;
  document.getElementById('btn-salvar-ativ').textContent = 'Atualizar Atividade';
  document.getElementById('btn-cancelar-edicao').classList.remove('hidden');
  document.getElementById('gerenciar').scrollIntoView({ behavior: 'smooth' });
}

function resetarFormularioCrud() {
  document.getElementById('form-atividade').reset();
  document.getElementById('ativ-id').value = '';
  document.getElementById('titulo-form-crud').textContent = '⚙️ Gerenciar Programação (Cadastrar / Editar Atividade)';
  document.getElementById('btn-salvar-ativ').textContent = 'Salvar Atividade';
  document.getElementById('btn-cancelar-edicao').classList.add('hidden');
}

document.getElementById('btn-cancelar-edicao').addEventListener('click', resetarFormularioCrud);

// CRUD: Exclusão (BD2)
async function excluirAtividade(id) {
  if (!confirm('Deseja realmente excluir esta atividade?')) return;

  const resp = await fetch(`${API_URL}/atividades/${id}`, { method: 'DELETE' });
  if (resp.ok) {
    carregarProgramacao();
    carregarDestaquesESelect();
  }
}

// Inicialização
carregarDestaquesESelect();
carregarProgramacao();