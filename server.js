const express = require('express');
const http = require('http');
const socketIo = require('socket.io');
const path = require('path');
const fs = require('fs');
const multer = require('multer');

const app = express();
const server = http.createServer(app);
const io = socketIo(server, {
    cors: {
        origin: "*",
        methods: ["GET", "POST"]
    }
});

// --- CONFIGURACIÓN DE MULTER (Subida de Archivos) ---
const UPLOAD_DIR = path.join(__dirname, 'public', 'uploads');
if (!fs.existsSync(UPLOAD_DIR)) {
    // Crea la carpeta si no existe (importante para Render)
    fs.mkdirSync(UPLOAD_DIR, { recursive: true });
}

const storage = multer.diskStorage({
    destination: (req, file, cb) => cb(null, UPLOAD_DIR),
    filename: (req, file, cb) => {
        // Nombre único: timestamp + nombre original
        cb(null, Date.now() + '-' + file.originalname.replace(/\s/g, '_'));
    }
});
const upload = multer({ storage: storage, limits: { fileSize: 5 * 1024 * 1024 } }); // Límite de 5MB

// Servir archivos estáticos (index.html, styles.css, script.js)
app.use(express.static('public'));
// Hacer que las imágenes subidas sean accesibles
app.use('/uploads', express.static(UPLOAD_DIR));


// --- Almacenamiento en Memoria ---
let connectedUsers = {};
let messageHistory = [];
const MAX_MESSAGES = 100;

// --- RUTA: Subida de Imágenes ---
app.post('/upload-image', upload.single('image'), (req, res) => {
    if (!req.file || !req.body.username) {
        return res.status(400).json({ error: 'Faltan datos o archivo.' });
    }

    const imageMessage = {
        id: Date.now() + Math.random(),
        username: req.body.username,
        type: 'image', // Clave para el frontend
        url: '/uploads/' + req.file.filename, // Ruta accesible
        timestamp: new Date(),
        socketId: ''
    };
    
    // Guardar en historial
    messageHistory.push(imageMessage);
    if (messageHistory.length > MAX_MESSAGES) {
        messageHistory.shift();
    }

    // Enviar el mensaje de imagen a través de Socket.io
    io.emit('chat-message', imageMessage);
    
    res.json({ success: true, url: imageMessage.url });
});


// --- Manejar conexiones de WebSocket ---
io.on('connection', (socket) => {
    console.log('Usuario conectado:', socket.id);

    // Enviar historial y lista de usuarios
    socket.emit('message-history', messageHistory);
    socket.emit('users-update', Object.values(connectedUsers));

    // Usuario se une con un nombre
    socket.on('join', (username) => {
        connectedUsers[socket.id] = { id: socket.id, username: username, joinedAt: new Date() };
        
        io.emit('user-joined', { username: username, timestamp: new Date() });
        io.emit('users-update', Object.values(connectedUsers));
    });

    // Recibir mensaje de texto del cliente
    socket.on('chat-message', (data) => {
        const message = {
            id: Date.now() + Math.random(),
            username: data.username,
            type: 'text', // Tipo de mensaje
            text: data.text,
            timestamp: new Date(),
            socketId: socket.id
        };
        
        messageHistory.push(message);
        if (messageHistory.length > MAX_MESSAGES) {
            messageHistory.shift();
        }
        
        io.emit('chat-message', message);
    });

    // Usuario está escribiendo
    socket.on('typing', (username) => {
        socket.broadcast.emit('user-typing', username);
    });

    // Usuario dejó de escribir
    socket.on('stop-typing', () => {
        socket.broadcast.emit('user-stop-typing');
    });

    // Desconexión
    socket.on('disconnect', () => {
        if (connectedUsers[socket.id]) {
            const username = connectedUsers[socket.id].username;
            delete connectedUsers[socket.id];
            
            io.emit('user-left', { username: username, timestamp: new Date() });
            io.emit('users-update', Object.values(connectedUsers));
        }
        console.log('Usuario desconectado:', socket.id);
    });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
    console.log(`Servidor corriendo en puerto ${PORT}`);
});