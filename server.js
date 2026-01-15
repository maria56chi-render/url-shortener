const express = require('express');
const { v4: uuidv4 } = require('uuid');
const multer = require('multer');
const path = require('path');
const fs = require('fs');

const app = express();
const PORT = process.env.PORT || 3000;

// Middleware
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(express.static('public'));

// Configurar multer para subir archivos
const storage = multer.diskStorage({
    destination: (req, file, cb) => {
        const uploadDir = 'public/uploads';
        if (!fs.existsSync(uploadDir)) {
            fs.mkdirSync(uploadDir, { recursive: true });
        }
        cb(null, uploadDir);
    },
    filename: (req, file, cb) => {
        const uniqueName = `${Date.now()}-${uuidv4()}${path.extname(file.originalname)}`;
        cb(null, uniqueName);
    }
});

const upload = multer({ 
    storage: storage,
    limits: { fileSize: 50 * 1024 * 1024 } // 50MB limit
});

// Base de datos simple con archivo JSON
const DB_FILE = path.join(__dirname, 'database.json');

function loadDB() {
    if (!fs.existsSync(DB_FILE)) {
        const initialDB = { links: {} };
        fs.writeFileSync(DB_FILE, JSON.stringify(initialDB, null, 2));
        return initialDB;
    }
    try {
        const data = fs.readFileSync(DB_FILE, 'utf8');
        return JSON.parse(data);
    } catch (error) {
        return { links: {} };
    }
}

function saveDB(db) {
    fs.writeFileSync(DB_FILE, JSON.stringify(db, null, 2));
}

// Rutas API

// Crear nuevo enlace
app.post('/api/links', upload.fields([
    { name: 'image', maxCount: 1 },
    { name: 'video', maxCount: 1 }
]), (req, res) => {
    try {
        const { url1, url2, text } = req.body;
        
        if (!url1 || !url2) {
            return res.status(400).json({ error: 'URL 1 y URL 2 son requeridas' });
        }

        const db = loadDB();
        const id = uuidv4().substring(0, 8); // ID corto de 8 caracteres
        
        let linkData = {
            id,
            url1,
            url2,
            text: text || '',
            createdAt: new Date().toISOString()
        };

        // Procesar imagen subida
        if (req.files && req.files.image) {
            linkData.image = `/uploads/${req.files.image[0].filename}`;
        } else if (req.body.imageUrl) {
            linkData.image = req.body.imageUrl;
        }

        // Procesar video subido
        if (req.files && req.files.video) {
            linkData.video = `/uploads/${req.files.video[0].filename}`;
        } else if (req.body.videoUrl) {
            linkData.video = req.body.videoUrl;
        }

        db.links[id] = linkData;
        saveDB(db);

        res.json({ success: true, id, link: linkData });
    } catch (error) {
        console.error('Error creating link:', error);
        res.status(500).json({ error: 'Error al crear el enlace' });
    }
});

// Obtener todos los enlaces
app.get('/api/links', (req, res) => {
    try {
        const db = loadDB();
        const links = Object.values(db.links).sort((a, b) => 
            new Date(b.createdAt) - new Date(a.createdAt)
        );
        res.json(links);
    } catch (error) {
        res.status(500).json({ error: 'Error al obtener los enlaces' });
    }
});

// Obtener un enlace específico
app.get('/api/links/:id', (req, res) => {
    try {
        const db = loadDB();
        const link = db.links[req.params.id];
        if (!link) {
            return res.status(404).json({ error: 'Enlace no encontrado' });
        }
        res.json(link);
    } catch (error) {
        res.status(500).json({ error: 'Error al obtener el enlace' });
    }
});

// Actualizar un enlace
app.put('/api/links/:id', upload.fields([
    { name: 'image', maxCount: 1 },
    { name: 'video', maxCount: 1 }
]), (req, res) => {
    try {
        const db = loadDB();
        const id = req.params.id;
        
        if (!db.links[id]) {
            return res.status(404).json({ error: 'Enlace no encontrado' });
        }

        const { url1, url2, text, imageUrl } = req.body;
        
        db.links[id] = {
            ...db.links[id],
            url1: url1 || db.links[id].url1,
            url2: url2 || db.links[id].url2,
            text: text !== undefined ? text : db.links[id].text,
            updatedAt: new Date().toISOString()
        };

        // Procesar imagen subida
        if (req.files && req.files.image) {
            // Eliminar imagen anterior si existe
            if (db.links[id].image && db.links[id].image.startsWith('/uploads/')) {
                const oldPath = path.join(__dirname, 'public', db.links[id].image);
                if (fs.existsSync(oldPath)) {
                    fs.unlinkSync(oldPath);
                }
            }
            db.links[id].image = `/uploads/${req.files.image[0].filename}`;
        } else if (imageUrl) {
            db.links[id].image = imageUrl;
        }

        // Procesar video subido
        if (req.files && req.files.video) {
            if (db.links[id].video && db.links[id].video.startsWith('/uploads/')) {
                const oldPath = path.join(__dirname, 'public', db.links[id].video);
                if (fs.existsSync(oldPath)) {
                    fs.unlinkSync(oldPath);
                }
            }
            db.links[id].video = `/uploads/${req.files.video[0].filename}`;
        } else if (req.body.videoUrl) {
            db.links[id].video = req.body.videoUrl;
        }

        saveDB(db);
        res.json({ success: true, link: db.links[id] });
    } catch (error) {
        console.error('Error updating link:', error);
        res.status(500).json({ error: 'Error al actualizar el enlace' });
    }
});

// Eliminar un enlace
app.delete('/api/links/:id', (req, res) => {
    try {
        const db = loadDB();
        const id = req.params.id;
        
        if (!db.links[id]) {
            return res.status(404).json({ error: 'Enlace no encontrado' });
        }

        // Eliminar archivos subidos
        if (db.links[id].image && db.links[id].image.startsWith('/uploads/')) {
            const imagePath = path.join(__dirname, 'public', db.links[id].image);
            if (fs.existsSync(imagePath)) {
                fs.unlinkSync(imagePath);
            }
        }

        if (db.links[id].video && db.links[id].video.startsWith('/uploads/')) {
            const videoPath = path.join(__dirname, 'public', db.links[id].video);
            if (fs.existsSync(videoPath)) {
                fs.unlinkSync(videoPath);
            }
        }

        delete db.links[id];
        saveDB(db);
        res.json({ success: true });
    } catch (error) {
        res.status(500).json({ error: 'Error al eliminar el enlace' });
    }
});

// Servir la página del enlace acortado
app.get('/:id', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'link-page.html'));
});

// Página principal
app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

app.listen(PORT, () => {
    console.log(`Servidor corriendo en http://localhost:${PORT}`);
});
