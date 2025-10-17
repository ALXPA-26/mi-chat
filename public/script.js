// Conexión con Socket.IO
const socket = io();

// Elementos del DOM
const welcomeModal = document.getElementById('welcomeModal');
const usernameInput = document.getElementById('usernameInput');
const joinBtn = document.getElementById('joinBtn');
const chatContainer = document.getElementById('chatContainer');
const messagesDiv = document.getElementById('messages');
const messageForm = document.getElementById('messageForm');
const messageInput = document.getElementById('messageInput');
const typingIndicator = document.getElementById('typingIndicator');
const usersPanel = document.getElementById('usersPanel');
const usersList = document.getElementById('usersList');
const toggleUsersBtn = document.getElementById('toggleUsers');
const onlineCount = document.getElementById('onlineCount');

// Nuevos elementos para la subida de imagen
const imageUpload = document.getElementById('imageUpload');
const uploadBtn = document.getElementById('uploadBtn');

let currentUsername = '';
let typingTimeout;

// --- Lógica de Unión al Chat ---
joinBtn.addEventListener('click', joinChat);
usernameInput.addEventListener('keypress', (e) => {
    if (e.key === 'Enter') joinChat();
});

function joinChat() {
    const username = usernameInput.value.trim();
    if (username) {
        currentUsername = username;
        socket.emit('join', username);
        welcomeModal.classList.add('hidden');
        chatContainer.classList.remove('hidden');
        messageInput.focus();
    }
}

// --- Lógica de Envío de Texto ---
messageForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const text = messageInput.value.trim();
    
    if (text) {
        socket.emit('chat-message', {
            username: currentUsername,
            text: text
        });
        messageInput.value = '';
        socket.emit('stop-typing');
    }
});

// --- Lógica de Subida de Imagen ---
uploadBtn.addEventListener('click', () => {
    imageUpload.click();
});

imageUpload.addEventListener('change', async (e) => {
    const file = e.target.files[0];
    if (!file || !currentUsername) return;

    // Indicador de carga
    messageInput.placeholder = 'Subiendo imagen... por favor, espera.';
    messageInput.disabled = true;
    
    const formData = new FormData();
    formData.append('image', file);
    formData.append('username', currentUsername); // Incluir el nombre de usuario

    try {
        // Usamos FETCH para enviar el archivo al endpoint de Express/Multer
        const res = await fetch('/upload-image', {
            method: 'POST',
            body: formData
        });

        if (!res.ok) throw new Error('Error de subida HTTP.');
        
        // No necesitamos la respuesta JSON, ya que el servidor emitirá el mensaje por Socket.io
        
    } catch (error) {
        console.error('Error de subida:', error);
        displaySystemMessage('Error al subir la imagen. Inténtalo de nuevo.');
    } finally {
        // Limpiar y restaurar
        messageInput.placeholder = 'Escribe un mensaje...';
        messageInput.disabled = false;
        imageUpload.value = null; // Limpiar el input file
    }
});


// --- Lógica de Escritura ---
let isTyping = false;
messageInput.addEventListener('input', () => {
    if (!isTyping) {
        isTyping = true;
        socket.emit('typing', currentUsername);
    }
    
    clearTimeout(typingTimeout);
    typingTimeout = setTimeout(() => {
        isTyping = false;
        socket.emit('stop-typing');
    }, 1500); // 1.5 segundos
});


// --- Manejo de Mensajes Recibidos ---

// Recibir historial de mensajes
socket.on('message-history', (messages) => {
    messages.forEach(msg => {
        msg.type = msg.type || 'text';
        displayMessage(msg);
    });
    scrollToBottom();
});

// Recibir nuevo mensaje
socket.on('chat-message', (message) => {
    message.type = message.type || 'text';
    displayMessage(message);
    scrollToBottom();
});

// Mostrar mensaje en el chat (soporta texto e imagen)
function displayMessage(message) {
    const messageDiv = document.createElement('div');
    messageDiv.className = `message ${message.username === currentUsername ? 'own' : 'other'}`;
    
    const time = new Date(message.timestamp).toLocaleTimeString('es-MX', {
        hour: '2-digit',
        minute: '2-digit'
    });
    
    let contentHTML = '';

    if (message.type === 'text') {
        contentHTML = escapeHtml(message.text);
    } else if (message.type === 'image') {
        contentHTML = `<img src="${message.url}" alt="Imagen subida por ${message.username}" onclick="window.open(this.src)">`;
    } else {
        return; // Ignorar mensajes desconocidos
    }

    messageDiv.innerHTML = `
        <div class="message-header">${message.username}</div>
        <div class="message-bubble">${contentHTML}</div>
        <div class="message-time">${time}</div>
    `;
    
    messagesDiv.appendChild(messageDiv);
}

// Usuario se unió
socket.on('user-joined', (data) => {
    if (data.username !== currentUsername) {
        displaySystemMessage(`${data.username} se unió al chat`);
    }
});

// Usuario se fue
socket.on('user-left', (data) => {
    displaySystemMessage(`${data.username} abandonó el chat`);
});

// Mostrar mensaje del sistema
function displaySystemMessage(text) {
    const systemDiv = document.createElement('div');
    systemDiv.className = 'system-message';
    systemDiv.textContent = text;
    messagesDiv.appendChild(systemDiv);
    scrollToBottom();
}

// Usuario está escribiendo
socket.on('user-typing', (username) => {
    typingIndicator.querySelector('span').textContent = `${username} está escribiendo`;
    typingIndicator.classList.remove('hidden');
});

// Usuario dejó de escribir
socket.on('user-stop-typing', () => {
    typingIndicator.classList.add('hidden');
});

// Actualizar lista de usuarios
socket.on('users-update', (users) => {
    usersList.innerHTML = '';
    onlineCount.textContent = `${users.length} en línea`;
    
    users.forEach(user => {
        const userItem = document.createElement('div');
        userItem.className = 'user-item';
        
        const initial = user.username.charAt(0).toUpperCase();
        
        userItem.innerHTML = `
            <div class="user-avatar">${initial}</div>
            <div class="user-name">${escapeHtml(user.username)}</div>
        `;
        
        usersList.appendChild(userItem);
    });
});

// Toggle panel de usuarios (para móvil)
toggleUsersBtn.addEventListener('click', () => {
    usersPanel.classList.toggle('visible-mobile');
});

// Utilidades
function scrollToBottom() {
    messagesDiv.scrollTop = messagesDiv.scrollHeight;
}

function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
}

// Auto-focus en input al cargar
window.addEventListener('load', () => {
    usernameInput.focus();
});