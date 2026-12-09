const express = require('express');
const cors = require('cors');
const sqlite3 = require('sqlite3').verbose();
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;

const allowedOrigins = (process.env.CORS_ORIGINS || 'http://localhost:5500,http://127.0.0.1:5500').split(',');
app.use(cors({
  origin: function (origin, callback) {
    if (!origin || allowedOrigins.includes(origin) || allowedOrigins.includes('*')) {
      return callback(null, true);
    }
    return callback(new Error('Origem não permitida pelo CORS'));
  }
}));


app.use(express.json());
app.disable('x-powered-by'); // Boa prática de segurança (QSS / SonarQube)

// Conexão com banco SQLite
const dbPath = path.resolve(__dirname, 'eventos.db');
const db = new sqlite3.Database(dbPath);

// Inicialização das tabelas e dados de exemplo
db.serialize(() => {
  db.run(`
    CREATE TABLE IF NOT EXISTS atividades (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      titulo TEXT NOT NULL,
      descricao TEXT NOT NULL,
      tipo TEXT NOT NULL,
      palestrante TEXT NOT NULL,
      data_hora TEXT NOT NULL,
      local TEXT NOT NULL,
      vagas INTEGER NOT NULL DEFAULT 30,
      destaque INTEGER NOT NULL DEFAULT 0
    )
  `);

  db.run(`
    CREATE TABLE IF NOT EXISTS inscricoes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      atividade_id INTEGER NOT NULL,
      nome TEXT NOT NULL,
      email TEXT NOT NULL,
      FOREIGN KEY (atividade_id) REFERENCES atividades(id) ON DELETE CASCADE
    )
  `);

  // Popula dados iniciais se a tabela estiver vazia
  db.get('SELECT COUNT(*) AS total FROM atividades', (err, row) => {
    if (!err && row.total === 0) {
      const stmt = db.prepare(`
        INSERT INTO atividades (titulo, descricao, tipo, palestrante, data_hora, local, vagas, destaque)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `);

      const iniciais = [
        ['Abertura: O Futuro da Engenharia de Software', 'Tendências de IA e arquitetura moderna.', 'Palestra', 'Dra. Helena Costa', '2026-12-16 19:00', 'Auditório Principal', 120, 1],
        ['Oficina de Segurança Web e SonarQube', 'Análise estática e mitigação de vulnerabilidades.', 'Oficina', 'Prof. Marcos Silva', '2026-12-16 20:30', 'Lab de Informática 01', 30, 1],
        ['Bancos de Dados Escaláveis na Prática', 'Otimização de queries, índices e modelagem.', 'Palestra', 'Me. Carlos Andrade', '2026-12-17 19:00', 'Auditório Principal', 100, 1],
        ['Desenvolvimento Ágil com Scrum e Kanban', 'Dinâmica prática de gestão de projetos.', 'Oficina', 'Profa. Juliana Rocha', '2026-12-17 20:30', 'Sala 204 - Bloco B', 40, 0],
        ['Automação Industrial e IoT', 'Integração de sensores e microcontroladores.', 'Palestra', 'Eng. Roberto Lima', '2026-12-18 19:00', 'Auditório Anexo', 80, 0],
        ['Construindo APIs REST Seguras', 'Boas práticas de validação e tratamento de erros.', 'Oficina', 'Prof. Marcos Silva', '2026-12-18 20:30', 'Lab de Informática 02', 30, 0],
        ['Carreira em Tecnologia e Mercado Regional', 'Painel com egressos e recrutadores.', 'Mesa Redonda', 'Convidados Especiais', '2026-12-19 19:00', 'Auditório Principal', 150, 0]
      ];

      for (const item of iniciais) {
        stmt.run(item);
      }
      stmt.finalize();
    }
  });
});

// Sanitização básica para evitar payloads inválidos
function textoValido(valor, maxLen = 200) {
  return typeof valor === 'string' && valor.trim().length > 0 && valor.trim().length <= maxLen;
}

// ==========================================
// DSB2: CONSULTA COM PAGINAÇÃO, FILTROS E ORDENAÇÃO
// ==========================================
app.get('/api/atividades', (req, res) => {
  const {
    tipo = '',
    busca = '',
    ordenarPor = 'data_hora',
    ordem = 'ASC',
    pagina = '1',
    limite = '5'
  } = req.query;

  // Whitelist de ordenação (evita SQL Injection no ORDER BY)
  const colunasPermitidas = {
    data_hora: 'data_hora',
    titulo: 'titulo',
    palestrante: 'palestrante',
    vagas: 'vagas'
  };
  const colunaOrdenacao = colunasPermitidas[ordenarPor] || 'data_hora';
  const direcaoOrdenacao = ordem.toUpperCase() === 'DESC' ? 'DESC' : 'ASC';

  const pageNum = Math.max(1, Number.parseInt(pagina, 10) || 1);
  const limitNum = Math.min(50, Math.max(1, Number.parseInt(limite, 10) || 5));
  const offset = (pageNum - 1) * limitNum;

  const condicoes = [];
  const params = [];

  if (tipo && tipo !== 'Todos') {
    condicoes.push('tipo = ?');
    params.push(tipo.trim());
  }

  if (busca && busca.trim() !== '') {
    condicoes.push('(titulo LIKE ? OR palestrante LIKE ? OR descricao LIKE ?)');
    const termo = `%${busca.trim()}%`;
    params.push(termo, termo, termo);
  }

  const whereClause = condicoes.length > 0 ? `WHERE ${condicoes.join(' AND ')}` : '';

  const countSql = `SELECT COUNT(*) AS total FROM atividades ${whereClause}`;
  db.get(countSql, params, (err, countRow) => {
    if (err) {
      return res.status(500).json({ erro: 'Erro ao contar atividades.' });
    }

    const totalRegistros = countRow.total;
    const totalPaginas = Math.max(1, Math.ceil(totalRegistros / limitNum));

    const dataSql = `
      SELECT id, titulo, descricao, tipo, palestrante, data_hora, local, vagas, destaque
      FROM atividades
      ${whereClause}
      ORDER BY ${colunaOrdenacao} ${direcaoOrdenacao}
      LIMIT ? OFFSET ?
    `;

    db.all(dataSql, [...params, limitNum, offset], (queryErr, rows) => {
      if (queryErr) {
        return res.status(500).json({ erro: 'Erro ao buscar atividades.' });
      }

      return res.json({
        dados: rows,
        paginacao: {
          paginaAtual: pageNum,
          limite: limitNum,
          totalRegistros,
          totalPaginas
        }
      });
    });
  });
});

// ==========================================
// BD2: INCLUSÃO, ALTERAÇÃO E EXCLUSÃO
// ==========================================
app.post('/api/atividades', (req, res) => {
  const { titulo, descricao, tipo, palestrante, data_hora, local, vagas, destaque } = req.body;

  if (!textoValido(titulo, 120) || !textoValido(descricao, 500) || !textoValido(tipo, 50) ||
      !textoValido(palestrante, 100) || !textoValido(data_hora, 30) || !textoValido(local, 100)) {
    return res.status(400).json({ erro: 'Preencha todos os campos obrigatórios corretamente.' });
  }

  const numVagas = Math.max(1, Number.parseInt(vagas, 10) || 30);
  const isDestaque = destaque ? 1 : 0;

  const sql = `
    INSERT INTO atividades (titulo, descricao, tipo, palestrante, data_hora, local, vagas, destaque)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `;

  db.run(
    sql,
    [titulo.trim(), descricao.trim(), tipo.trim(), palestrante.trim(), data_hora.trim(), local.trim(), numVagas, isDestaque],
    function (err) {
      if (err) {
        return res.status(500).json({ erro: 'Erro ao cadastrar atividade.' });
      }
      return res.status(201).json({ id: this.lastID, mensagem: 'Atividade cadastrada com sucesso!' });
    }
  );
});

app.put('/api/atividades/:id', (req, res) => {
  const id = Number.parseInt(req.params.id, 10);
  if (!Number.isInteger(id) || id <= 0) {
    return res.status(400).json({ erro: 'ID inválido.' });
  }

  const { titulo, descricao, tipo, palestrante, data_hora, local, vagas, destaque } = req.body;

  if (!textoValido(titulo, 120) || !textoValido(descricao, 500) || !textoValido(tipo, 50) ||
      !textoValido(palestrante, 100) || !textoValido(data_hora, 30) || !textoValido(local, 100)) {
    return res.status(400).json({ erro: 'Dados inválidos para atualização.' });
  }

  const numVagas = Math.max(1, Number.parseInt(vagas, 10) || 30);
  const isDestaque = destaque ? 1 : 0;

  const sql = `
    UPDATE atividades
    SET titulo = ?, descricao = ?, tipo = ?, palestrante = ?, data_hora = ?, local = ?, vagas = ?, destaque = ?
    WHERE id = ?
  `;

  db.run(
    sql,
    [titulo.trim(), descricao.trim(), tipo.trim(), palestrante.trim(), data_hora.trim(), local.trim(), numVagas, isDestaque, id],
    function (err) {
      if (err) {
        return res.status(500).json({ erro: 'Erro ao atualizar atividade.' });
      }
      if (this.changes === 0) {
        return res.status(404).json({ erro: 'Atividade não encontrada.' });
      }
      return res.json({ mensagem: 'Atividade atualizada com sucesso!' });
    }
  );
});

app.delete('/api/atividades/:id', (req, res) => {
  const id = Number.parseInt(req.params.id, 10);
  if (!Number.isInteger(id) || id <= 0) {
    return res.status(400).json({ erro: 'ID inválido.' });
  }

  db.run('DELETE FROM atividades WHERE id = ?', [id], function (err) {
    if (err) {
      return res.status(500).json({ erro: 'Erro ao excluir atividade.' });
    }
    if (this.changes === 0) {
      return res.status(404).json({ erro: 'Atividade não encontrada.' });
    }
    return res.json({ mensagem: 'Atividade excluída com sucesso!' });
  });
});

// ==========================================
// INSCRIÇÕES DO EVENTO
// ==========================================
app.post('/api/inscricoes', (req, res) => {
  const { atividade_id, nome, email } = req.body;
  const ativId = Number.parseInt(atividade_id, 10);

  if (!Number.isInteger(ativId) || ativId <= 0 || !textoValido(nome, 100) || !textoValido(email, 120) || !email.includes('@')) {
    return res.status(400).json({ erro: 'Informe nome, e-mail válido e selecione uma atividade.' });
  }

  db.run(
    'INSERT INTO inscricoes (atividade_id, nome, email) VALUES (?, ?, ?)',
    [ativId, nome.trim(), email.trim()],
    function (err) {
      if (err) {
        return res.status(500).json({ erro: 'Erro ao registrar inscrição.' });
      }
      return res.status(201).json({ id: this.lastID, mensagem: 'Inscrição confirmada!' });
    }
  );
});

app.get('/api/inscricoes', (req, res) => {
  const sql = `
    SELECT i.id, i.nome, i.email, a.titulo AS atividade
    FROM inscricoes i
    JOIN atividades a ON a.id = i.atividade_id
    ORDER BY i.id DESC
  `;
  db.all(sql, [], (err, rows) => {
    if (err) {
      return res.status(500).json({ erro: 'Erro ao listar inscrições.' });
    }
    return res.json(rows);
  });
});

app.listen(PORT, () => {
  console.log(`Servidor rodando em http://localhost:${PORT}`);
});