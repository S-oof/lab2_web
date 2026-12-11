const fastify = require('fastify');
const fastifyStatic = require('@fastify/static');
const path = require('node:path');
const { mkdir, appendFile } = require('node:fs/promises');
const { randomUUID } = require('node:crypto');

// Створення сервера 
const server = fastify({
    logger: true,
    bodyLimit: 10240 
});

const HOST = '0.0.0.0';
const PORT = 3000;

/* шляхи до каталогів */
const publicDir = path.join(__dirname, 'public');
const dataDir = path.join(__dirname, 'data');
const feedbackFile = path.join(dataDir, 'feedback.jsonl');

// Роздача статичних файлів із public
server.register(fastifyStatic, {
    root: publicDir,
    prefix: '/'
});

function validate(data) {
    if (!data || typeof data !== 'object' || Array.isArray(data)) {
        return 'Некоректний формат даних';
    }

    const limits = {
        name: 100,
        email: 254,
        subject: 150,
        message: 2000
    };

    for (const [field, limit] of Object.entries(limits)) {
        if (typeof data[field] !== 'string' || !data[field].trim()) {
            return `Поле порожнє ${field}`;
        }

        if (data[field].trim().length > limit) {
            return `Довжину поля перевищено ${field}`;
        }
    }

    const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

    if (!emailPattern.test(data.email.trim())) {
        return 'Некоректна електронна пошта';
    }

    // Перевірка додаткового поля вашого варіанта: обов'язкове ціле число rating від 1 до 5
    if (!Number.isInteger(data.rating) || data.rating < 1 || data.rating > 5) {
        return 'Оцінка (rating) має бути цілим числом від 1 до 5';
    }

    return null;
}

// збереження звернення у локальному файлі 
async function saveFeedback(record) {
    await mkdir(dataDir, { recursive: true });

    await appendFile(
        feedbackFile,
        JSON.stringify(record) + '\n',
        'utf8'
    );
}

// Обробка POST-запиту від форми 
server.post('/api/contact', async function (req, reply) {
    const contentType = req.headers['content-type'] || '';

    if (contentType.split(';')[0].trim().toLowerCase() !== 'application/json') {
        return reply.code(400).send({
            ok: false,
            error: 'Очікується формат JSON'
        });
    }

    const data = req.body;
    const error = validate(data);

    // відповідь при некоректних даних
    if (error) {
        return reply.code(400).send({
            ok: false,
            error: error
        });
    }

    // формування запису на сервері
    const record = {
        id: randomUUID(),
        createdAt: new Date().toISOString(),
        name: data.name.trim(),
        email: data.email.trim(),
        subject: data.subject.trim(),
        message: data.message.trim(),
        rating: data.rating
    };

    try {
        await saveFeedback(record);
        // успішне збереження
        return reply.code(201).send({
            ok: true,
            message: 'Звернення збережено',
            id: record.id
        });
    } catch (err) {
        // обробка серверної помилки
        req.log.error(err, 'Помилка запису');

        return reply.code(500).send({
            ok: false,
            error: 'Помилка сервера'
        });
    }
});

// Запуск сервера (порт і хост передаються об'єктом)
server.listen({ port: PORT, host: HOST }, function (err) {
    if (err) {
        server.log.error(err);
        process.exit(1);
    }
    console.log('Сервер запущено');
    console.log('http://localhost:3000');
});
