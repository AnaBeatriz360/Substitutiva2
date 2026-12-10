const API_URL = 'https://substitutiva2.onrender.com';

let paginaAtual = 1;
const limitePorPagina = 4;

function criarElemento(tag, classe, texto) {
  const el = document.createElement(tag);
  if (classe) el.className = classe;
  if (texto !== undefined) el.textContent = texto;
  return el;
}

async function carregarDestaquesESelect() {
  const resp = await fetch(`${API_URL}/atividades?limite=50`);
  const json = await resp.json();
  const atividades = json.dados || [];

  const containerDestaques = document.getElementById('lista-destaques');
  containerDestaques.replaceChildren();

  const destaques = atividades.filter(a => a.destaque === 1);
  for (const item of destaques) {
    const card = criarElemento('div', 'card');
    card.appendChild(criarElemento('span', 'card-tag', item.tipo));
    card.appendChild(criarElemento('h4', '', item.titulo));

    const desc = criarElemento('p', '', item.descricao);
    desc.style.cssText = 'color: var(--text-muted); font-size: 0.9rem; margin: 8px 0;';
    card.appendChild(desc);

    card.appendChild(criarElemento('small', '', `🎙️ ${item.palestrante} • 🕒 ${item.data_hora}`));
    containerDestaques.appendChild(card);
  }

  const selectInsc = document.getElementById('insc-atividade');
  selectInsc.replaceChildren();
  selectInsc.appendChild(criarElemento('option', '', 'Selecione a palestra ou oficina...'));
  selectInsc.firstChild.value = '';

  for (const a of atividades) {
    const opt = criarElemento('option', '', `${a.titulo} (${a.data_hora})`);
    opt.value = a.id;
    selectInsc.appendChild(opt);
  }
}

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
  lista.replaceChildren();

  if (!json.dados || json.dados.length === 0) {
    const vazio = criarElemento('p', '', 'Nenhuma atividade encontrada com esses filtros.');
    vazio.style.color = 'var(--text-muted)';
    lista.appendChild(vazio);
  } else {
    for (const item of json.dados) {
      const row = criarElemento('div', 'atividade-item');
      const info = document.createElement('div');

      info.appendChild(criarElemento('span', 'card-tag', item.tipo));
      info.appendChild(criarElemento('h4', '', item.titulo));

      const desc = criarElemento('p', '', item.descricao);
      desc.style.cssText = 'color: var(--text-muted); font-size: 0.92rem;';
      info.appendChild(desc);

      const meta = criarElemento(
        'div',
        'atividade-meta',
        `🎙️ ${item.palestrante} | 🕒 ${item.data_hora} | 📍 ${item.local} | 🎟️ ${item.vagas} vagas`
      );
      info.appendChild(meta);

      const acoes = criarElemento('div', 'atividade-acoes');
      const btnEditar = criarElemento('button', 'btn-secondary', 'Editar');
      btnEditar.type = 'button';
      btnEditar.addEventListener('click', () => prepararEdicao(item));

      const btnExcluir = criarElemento('button', 'btn-danger', 'Excluir');
      btnExcluir.type = 'button';
      btnExcluir.addEventListener('click', () => {
        excluirAtividade(item.id).catch(console.error);
      });

      acoes.appendChild(btnEditar);
      acoes.appendChild(btnExcluir);
      row.appendChild(info);
      row.appendChild(acoes);
      lista.appendChild(row);
    }
  }

  const { paginaAtual: pag, totalPaginas, totalRegistros } = json.paginacao;
  document.getElementById('info-pagina').textContent = `Página ${pag} de ${totalPaginas} (${totalRegistros} registros)`;
  document.getElementById('btn-anterior').disabled = pag <= 1;
  document.getElementById('btn-proxima').disabled = pag >= totalPaginas;
}

document.getElementById('btn-filtrar').addEventListener('click', () => {
  paginaAtual = 1;
  carregarProgramacao().catch(console.error);
});

document.getElementById('btn-anterior').addEventListener('click', () => {
  if (paginaAtual > 1) {
    paginaAtual--;
    carregarProgramacao().catch(console.error);
  }
});

document.getElementById('btn-proxima').addEventListener('click', () => {
  paginaAtual++;
  carregarProgramacao().catch(console.error);
});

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
    await carregarProgramacao();
    await carregarDestaquesESelect();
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

async function excluirAtividade(id) {
  if (!confirm('Deseja realmente excluir esta atividade?')) return;

  const resp = await fetch(`${API_URL}/atividades/${id}`, { method: 'DELETE' });
  if (resp.ok) {
    await carregarProgramacao();
    await carregarDestaquesESelect();
  }
}

carregarDestaquesESelect().catch(console.error);
carregarProgramacao().catch(console.error);