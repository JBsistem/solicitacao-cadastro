import { initializeApp } from 'https://www.gstatic.com/firebasejs/10.13.0/firebase-app.js';
import { getFirestore, collection, addDoc, query, orderBy, onSnapshot, deleteDoc, doc, serverTimestamp } from 'https://www.gstatic.com/firebasejs/10.13.0/firebase-firestore.js';

const firebaseConfig = {
  apiKey: "AIzaSyAosPtVsayOSnpNGtFA_MzyjXl95fb_wW8",
  authDomain: "solicitacao-cadastro.firebaseapp.com",
  projectId: "solicitacao-cadastro",
  storageBucket: "solicitacao-cadastro.appspot.com",
  messagingSenderId: "1097564638343",
  appId: "1:1097564638343:web:a3b96a2a718bfad03c7c22"
};

const useFirebase = Boolean(firebaseConfig && firebaseConfig.projectId && !firebaseConfig.projectId.includes('seu-projeto'));

const comissaoMap = {
  2: { letra: 'A', adicional: '0,6' },
  2.5: { letra: 'B', adicional: '0,75' },
  3: { letra: 'C', adicional: '0,9' },
  4: { letra: 'D', adicional: '1,2' },
  5: { letra: 'E', adicional: '1,5' },
  6: { letra: 'F', adicional: '1,8' },
  7: { letra: 'G', adicional: '2,1' },
  8: { letra: 'H', adicional: '2,4' },
};

let app;
let db;

if (!useFirebase) {
  console.error('Firebase não configurado corretamente. Atualize as chaves em script.js antes de usar.');
} else {
  app = initializeApp(firebaseConfig);
  db = getFirestore(app);
  console.log('Firebase inicializado:', firebaseConfig.projectId, 'useFirebase=', useFirebase);
  console.log('Firestore pronto:', { app, db });
}

function parseList(value) {
  return value
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
}

function escapeHtml(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function formatDate(timestamp) {
  if (!timestamp) {
    return 'Data indisponível';
  }

  const date = timestamp.toDate ? timestamp.toDate() : new Date(timestamp);
  return date.toLocaleString('pt-BR');
}

async function uploadFile(file) {
  if (!useFirebase) {
    throw new Error('Firebase não está configurado. Não é possível fazer upload de planilha.');
  }

  try {
    const base64 = await readFileAsDataUrl(file);
    console.log('Arquivo convertido para base64:', file.name);
    return { attachmentUrl: base64, fileName: file.name };
  } catch (error) {
    console.error('Erro ao ler arquivo:', error);
    throw new Error('Não foi possível ler a planilha.');
  }
}

function readFileAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

async function deleteSolicitacao(id) {
  if (!id) {
    return;
  }

  const confirmed = window.confirm('Deseja marcar esta solicitação como finalizada e removê-la da lista?');
  if (!confirmed) {
    return;
  }

  try {
    if (useFirebase) {
      await deleteDoc(doc(db, 'solicitacoes', id));
    } else {
      window.alert('Firebase não configurado corretamente. Não é possível excluir solicitações.');
    }
  } catch (error) {
    console.error(error);
    window.alert('Não foi possível finalizar a solicitação.');
  }
}

async function sendNotificationEmail(payload, attachmentInfo = {}) {
  const bodyLines = [
    'Olá,',
    '',
    'Foi recebida uma nova solicitação de cadastro.',
    '',
    'Dados da solicitação:',
    `- Comprador: ${payload.comprador || '-'}`,
    `- Código do fornecedor: ${payload.codigoFornecedor || '-'}`,
    `- Comissão: ${payload.comissao ?? '-'}`,
    `- Letra: ${payload.letra || '-'}`,
    `- Adicional: ${payload.adicional || '-'}`,
    `- Margem de lucro atacado: ${payload.margemAtacado ?? '-'}`,
    `- Margem de lucro varejo: ${payload.margemVarejo ?? '-'}`,
    `- Embalagem de venda: ${payload.embalagemVenda || '-'}`,
    `- Embalagem de compra: ${payload.embalagemCompra || '-'}`,
    `- Empresas a liberar: ${(payload.empresasLiberar || []).join(', ') || '-'}`,
    `- Segmentos a liberar: ${(payload.segmentosLiberar || []).join(', ') || '-'}`,
    attachmentInfo.fileName ? `- Planilha anexada: ${attachmentInfo.fileName}` : '- Planilha anexada: Nenhuma',
    '',
    'A solicitação já foi registrada no sistema.',
  ];

  const formData = new URLSearchParams();
  formData.append('_subject', 'Novo cadastro para realizar');
  formData.append('_template', 'table');
  formData.append('_captcha', 'false');
  formData.append('name', payload.comprador || 'Nova solicitação');
  formData.append('message', bodyLines.join('\n'));

  const response = await fetch('https://formsubmit.co/ajax/juan.barboza@grupovaldirsaraiva.com.br', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
      Accept: 'application/json',
    },
    body: formData.toString(),
  });

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`Falha ao enviar e-mail: ${response.status} ${errorText}`);
  }

  return true;
}

async function handleSubmit(event) {
  event.preventDefault();

  const form = event.currentTarget;
  const message = document.getElementById('form-message');
  const fileInput = document.getElementById('planilha');

const comissaoValue = Number(form.comissao.value);
    const comissaoData = comissaoMap[comissaoValue] || { letra: '', adicional: '' };

    const payload = {
      comprador: form.comprador.value.trim(),
      codigoFornecedor: form.codigoFornecedor.value.trim(),
      comissao: comissaoValue,
      letra: comissaoData.letra,
      adicional: comissaoData.adicional,
      margemAtacado: Number(form.margemAtacado.value),
      margemVarejo: form.margemVarejo.value ? Number(form.margemVarejo.value) : null,
      embalagemVenda: form.embalagemVenda.value.trim(),
      embalagemCompra: form.embalagemCompra.value.trim(),
      empresasLiberar: parseList(form.empresasLiberar.value),
      segmentosLiberar: parseList(form.segmentosLiberar.value),
      createdAt: serverTimestamp(),
    };

if (!payload.comprador || !payload.codigoFornecedor || !payload.comissao) {
    message.textContent = 'Preencha os campos obrigatórios antes de enviar.';
    return;
  }

  message.textContent = 'Enviando solicitação...';

  try {
    console.log('Enviando solicitação para Firebase...', payload);
    const file = fileInput.files[0];
    let attachmentInfo = {};

    if (file) {
      attachmentInfo = await uploadFile(file);
    }

    const item = {
      ...payload,
      ...attachmentInfo,
    };

    if (!useFirebase) {
      throw new Error('Firebase não configurado corretamente. Não é possível salvar solicitações.');
    }

    const docRef = await addDoc(collection(db, 'solicitacoes'), item);
    console.log('Solicitação salva no Firestore com ID:', docRef.id);

    try {
      await sendNotificationEmail(payload, attachmentInfo);
      console.log('E-mail de notificação enviado com sucesso.');
    } catch (emailError) {
      console.error('Erro ao enviar e-mail de notificação:', emailError);
    }

    form.reset();
    message.textContent = 'Solicitação enviada com sucesso!';
  } catch (error) {
    console.error('Erro ao enviar solicitação:', error);
    message.textContent = `Não foi possível enviar a solicitação. ${error.message}`;
  }
}

function renderSolicitacoes(items) {
  const container = document.getElementById('solicitacoes-list');

  if (!container) {
    return;
  }

  const storedItems = items || [];

  if (!storedItems.length) {
    container.innerHTML = '<div class="empty-state">Nenhuma solicitação cadastrada ainda.</div>';
    return;
  }

  container.innerHTML = storedItems
    .map(
      (item) => `
        <article class="request-card">
          <div class="request-header">
            <div class="request-title-wrapper">
              <h3>${escapeHtml(item.comprador || 'Sem comprador')}</h3>
              <span class="request-date">${escapeHtml(formatDate(item.createdAt))}</span>
            </div>
          </div>

          <div class="meta-grid">
                  <div class="meta-item">Código: ${escapeHtml(item.codigoFornecedor || '-')}</div>
            <div class="meta-item">Comissão: ${escapeHtml(item.comissao ?? '-')}</div>
            <div class="meta-item">Letra: ${escapeHtml(item.letra || '-')}</div>
            <div class="meta-item">Adicional: ${escapeHtml(item.adicional || '-')}</div>
            <div class="meta-item">Atacado: ${escapeHtml(item.margemAtacado ?? '-')}</div>
            <div class="meta-item">Varejo: ${escapeHtml(item.margemVarejo ?? '-')}</div>
            <div class="meta-item">Venda: ${escapeHtml(item.embalagemVenda || '-')}</div>
            <div class="meta-item">Compra: ${escapeHtml(item.embalagemCompra || '-')}</div>
          </div>

          <p><strong>Empresas a liberar:</strong> ${escapeHtml((item.empresasLiberar || []).join(', ') || '-')}</p>
          <p><strong>Segmentos a liberar:</strong> ${escapeHtml((item.segmentosLiberar || []).join(', ') || '-')}</p>

          ${item.attachmentUrl ? `<a class="download-link" href="${item.attachmentUrl}" target="_blank" rel="noopener">Baixar planilha${item.fileName ? ` (${escapeHtml(item.fileName)})` : ''}</a>` : '<span class="download-link disabled">Sem planilha anexada</span>'}
          <div class="actions">
            <button class="delete-btn" type="button" data-id="${escapeHtml(item.id || '')}">Solicitação finalizada</button>
          </div>
        </article>
      `
    )
    .join('');

  container.querySelectorAll('.delete-btn').forEach((button) => {
    button.addEventListener('click', () => deleteSolicitacao(button.getAttribute('data-id')));
  });
}

function loadSolicitacoes() {
  if (!useFirebase) {
    const container = document.getElementById('solicitacoes-list');
    if (container) {
      container.innerHTML = '<div class="empty-state">Firebase não configurado. Verifique as chaves em script.js.</div>';
    }
    return;
  }

  const q = query(collection(db, 'solicitacoes'), orderBy('createdAt', 'desc'));
  onSnapshot(
    q,
    (snapshot) => {
      const items = snapshot.docs.map((docItem) => ({ id: docItem.id, ...docItem.data() }));
      console.log('Snapshot recebido com', items.length, 'documentos');
      renderSolicitacoes(items);
    },
    (error) => {
      console.error('Erro ao carregar solicitações:', error);
      const container = document.getElementById('solicitacoes-list');
      if (container) {
        container.innerHTML = '<div class="empty-state">Erro ao carregar solicitações. Veja o console para mais detalhes.</div>';
      }
    }
  );
}

document.addEventListener('DOMContentLoaded', () => {
  const form = document.getElementById('solicitacao-form');
  const comissaoSelect = document.getElementById('comissao');
  const letraInput = document.getElementById('letra');
  const adicionalInput = document.getElementById('adicional');

  if (comissaoSelect) {
    comissaoSelect.addEventListener('change', () => {
      const value = Number(comissaoSelect.value);
      const data = comissaoMap[value] || { letra: '', adicional: '' };
      if (letraInput) letraInput.value = data.letra;
      if (adicionalInput) adicionalInput.value = data.adicional;
    });
  }

  if (form) {
    form.addEventListener('submit', handleSubmit);
  }

  loadSolicitacoes();
});
