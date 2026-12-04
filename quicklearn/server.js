/**
 * Quick Learn - Full-Stack Localhost Server
 * Powered by Session-based Authentication, Lesson Management,
 * Translation Services, and Quiz Evaluation Engines.
 */

const http = require("http");
const https = require("https");
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const { promisify } = require("util");
const { exec } = require("child_process");
const { DatabaseSync } = require("node:sqlite");

const PORT = Number(process.env.PORT) || 5500;
const ROOT_DIR = __dirname;
const SCHEMA_FILE = path.join(ROOT_DIR, "data", "schema.sql");
const DATABASE_FILE = process.env.QUICKLEARN_DATABASE_FILE || path.join(ROOT_DIR, "data", "quicklearn.sqlite");
const ASSESSMENTS_CSV_FILE = process.env.QUICKLEARN_ASSESSMENTS_CSV_FILE || path.join(ROOT_DIR, "data", "assessments-table.csv");
const USERS_FILE = process.env.QUICKLEARN_USERS_FILE || path.join(ROOT_DIR, "data", "users.json");
const LESSONS_FILE = process.env.QUICKLEARN_LESSONS_FILE || path.join(ROOT_DIR, "data", "lessons.json");
const QUIZZES_FILE = process.env.QUICKLEARN_QUIZZES_FILE || path.join(ROOT_DIR, "data", "quizzes.json");
const ASSESSMENTS_FILE = process.env.QUICKLEARN_ASSESSMENTS_FILE || path.join(ROOT_DIR, "data", "assessments.json");

const SESSION_TTL_MS = 24 * 60 * 60 * 1000;
const scrypt = promisify(crypto.scrypt);
const sessions = new Map();

let db;
let users = [];
let lessons = [];
let quizzes = {};
let assessments = [];

const MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".gif": "image/gif",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
  ".ttf": "font/ttf"
};

// Core Multilingual Dictionary for Backend Translation Engine
const BACKEND_DICTIONARY = [
  { en: "Photosynthesis is the process by which green plants make food using sunlight.", hi: "प्रकाश संश्लेषण वह प्रक्रिया है जिसके द्वारा हरे पौधे सूर्य के प्रकाश का उपयोग करके भोजन बनाते हैं।", bn: "সালোকসংশ্লেষণ হলো এমন একটি প্রক্রিয়া যার মাধ্যমে সবুজ উদ্ভিদ সূর্যালোক ব্যবহার করে খাদ্য তৈরি করে।", sat: "ᱯᱷᱚᱴᱚᱥᱤᱱᱛᱷᱮᱥᱤᱥ ᱫᱚ ᱢᱤᱫ ᱦᱩᱭᱩᱜ ᱠᱟᱱ ᱦᱚᱨᱟ ᱠᱟᱱᱟ ᱡᱟᱦᱟᱸ ᱛᱮ ᱦᱟᱹᱨᱭᱟᱹᱲ ᱫᱟᱨᱮ ᱥᱤᱸᱜᱤ ᱛᱟᱨᱟᱥ ᱛᱮ ᱡᱚᱢᱟᱜ ᱠᱚ ᱵᱮᱱᱟᱣᱟ᱾", es: "La fotosíntesis es el proceso por el cual las plantas verdes producen alimento usando luz solar.", fr: "La photosynthèse est le processus par lequel les plantes vertes fabriquent de la nourriture en utilisant la lumière du soleil.", de: "Die Photosynthese ist der Prozess, bei dem grüne Pflanzen mit Hilfe von Sonnenlicht Nahrung herstellen.", ta: "ஒளிச்சேர்க்கை என்பது பசுந்தாவரங்கள் சூரிய ஒளியைப் பயன்படுத்தி உணவு தயாரிக்கும் செயல்முறையாகும்.", te: "కిరణజన్య సంయోగక్రియ అనేది ఆకుపచ్చని మొక్కలు సూర్యరశ్మిని ఉపయోగించి ఆహారాన్ని తయారుచేసే ప్రక్రియ.", mr: "प्रकाशसंश्लेषण ही अशी प्रक्रिया आहे ज्याद्वारे हिरव्या वनस्पती सूर्यप्रकाशाचा वापर करून अन्न तयार करतात." },
  { en: "In any right-angled triangle, the square of the hypotenuse is equal to the sum of the squares of the other two sides.", hi: "किसी समकोण त्रिभुज में कर्ण का वर्ग अन्य दो भुजाओं के वर्गों के योग के बराबर होता है।", bn: "যেকোনো সমকোণী ত্রিভুজে অতিভুজের বর্গ অন্য দুই বাহুর বর্গের সমষ্টির সমান।", sat: "ᱡᱟᱦᱟᱸᱱ ᱥᱚᱢᱠᱚᱬᱤ ᱯᱮᱠᱳᱬ ᱨᱮ ᱠᱚᱨᱱᱚ ᱨᱮᱭᱟᱜ ᱵᱚᱨᱜᱚ ᱫᱚ ᱮᱴᱟᱜ ᱵᱟᱨ ᱫᱷᱟᱨᱮ ᱨᱮᱭᱟᱜ ᱵᱚᱨᱜᱚ ᱡᱚᱲ ᱥᱟᱶ ᱥᱚᱢᱟᱱᱟ᱾", es: "En cualquier triángulo rectángulo, el cuadrado de la hipotenusa es igual a la suma de los cuadrados de los otros dos lados.", fr: "Dans tout triangle rectangle, le carré de l'hypoténuse est égal à la somme des carrés des deux autres côtés.", de: "In jedem rechtwinkligen Dreieck ist das Quadrat der Hypotenuse gleich der Summe der Quadrate der anderen beiden Seiten.", ta: "எந்த ஒரு செங்கோண முக்கோணத்திலும், கர்ணத்தின் வர்க்கம் மற்ற இரு பக்கங்களின் வர்க்கங்களின் கூடுதலுக்கு சமம்.", te: "ఏదైనా లంబకోణ త్రిభుజంలో కర్ణం యొక్క వర్గం ఇతర రెండు భుజాల వర్గాల మొత్తానికి సమానం.", mr: "कोणत्याही काटकोन त्रिकोणात कर्णाचा वर्ग इतर दोन बाजूंच्या वर्गांच्या बेरजेइतका असतो." },
  { en: "Good morning teacher", hi: "सुप्रभात शिक्षक महोदय", bn: "সুপ্রভাত শিক্ষক মহাশয়", sat: "ᱥᱟᱹᱜᱩᱱ ᱥᱮᱛᱟᱜ ᱜᱩᱨᱩ ᱜᱚᱢᱠᱮ", es: "Buenos días profesor", fr: "Bonjour professeur", de: "Guten Morgen Lehrer", ta: "காலை வணக்கம் ஆசிரியர்", te: "శుభోదయం ఉపాధ్యాయులారా", mr: "शुभ प्रभात शिक्षक" },
  { en: "Thank you for the lesson", hi: "पाठ के लिए धन्यवाद", bn: "পাঠের জন্য আপনাকে ধন্যবাদ", sat: "ᱯᱟᱲᱦᱟᱣ ᱞᱟᱹᱜᱤᱫ ᱥᱟᱨᱦᱟᱣ", es: "Gracias por la lección", fr: "Merci pour la leçon", de: "Danke für die Lektion", ta: "பாடத்திற்கு நன்றி", te: "పాఠానికి ధన్యవాదాలు", mr: "धड्यासाठी धन्यवाद" },
  { en: "I want to take a quiz", hi: "मैं एक प्रश्नोत्तरी देना चाहता हूँ", bn: "আমি একটি কুইজে অংশ নিতে চাই", sat: "ᱤᱧ ᱢᱤᱫ ᱠᱩᱠᱞᱤ ᱨᱩᱣᱟᱹᱲ ᱮᱢᱚᱜ ᱥᱟᱱᱟᱧ ᱠᱟᱱᱟ", es: "Quiero hacer un cuestionario", fr: "Je veux faire un quiz", de: "Ich möchte ein Quiz machen", ta: "நான் வினாடி வினா எடுக்க விரும்புகிறேன்", te: "నేను క్విజ్ రాయాలనుకుంటున్నాను", mr: "मला एक क्विझ सोडवायची आहे" },
  { en: "mathematics", hi: "गणित", bn: "গণিত", sat: "ᱮᱞᱠᱷᱟ", es: "matemáticas", fr: "mathématiques", de: "mathematik", ta: "கணிதம்", te: "గణితం", mr: "गणित" },
  { en: "science", hi: "विज्ञान", bn: "বিজ্ঞান", sat: "ᱥᱟᱬᱮᱥ", es: "ciencia", fr: "science", de: "wissenschaft", ta: "அறிவியல்", te: "సైన్స్", mr: "विज्ञान" },
  { en: "english", hi: "अंग्रेज़ी", bn: "ইংরেজি", sat: "ᱤᱝᱞᱤᱥ", es: "inglés", fr: "anglais", de: "englisch", ta: "ஆங்கிலம்", te: "ఇంగ్లీష్", mr: "इंग्रजी" },
  { en: "student", hi: "विद्यार्थी", bn: "ছাত্র", sat: "ᱯᱟᱹᱴᱷᱩᱣᱟᱹ", es: "estudiante", fr: "étudiant", de: "schüler", ta: "மாணவர்", te: "విద్యార్థి", mr: "विद्यार्थी" },
  { en: "teacher", hi: "शिक्षक", bn: "শিক্ষক", sat: "ᱜᱩᱨᱩ", es: "profesor", fr: "enseignant", de: "lehrer", ta: "ஆசிரியர்", te: "ఉపాధ్యాయుడు", mr: "शिक्षक" },
  { en: "school", hi: "विद्यालय", bn: "বিদ্যালয়", sat: "ᱟᱥᱲᱟ", es: "escuela", fr: "école", de: "schule", ta: "பள்ளி", te: "పాఠశాల", mr: "शाळा" },
  { en: "book", hi: "पुस्तक", bn: "বই", sat: "ᱯᱩᱛᱷᱤ", es: "libro", fr: "livre", de: "buch", ta: "புத்தகம்", te: "పుస్తకం", mr: "पुस्तक" },
  { en: "lesson", hi: "पाठ", bn: "পাঠ", sat: "ᱯᱟᱲᱦᱟᱣ", es: "lección", fr: "leçon", de: "lektion", ta: "பாடம்", te: "పాఠం", mr: "धडा" },
  { en: "question", hi: "प्रश्न", bn: "প্রশ্ন", sat: "ᱠᱩᱠᱞᱤ", es: "pregunta", fr: "question", de: "frage", ta: "கேள்வி", te: "ప్రశ్న", mr: "प्रश्न" },
  { en: "answer", hi: "उत्तर", bn: "উত্তর", sat: "ᱛᱮᱞᱟ", es: "respuesta", fr: "réponse", de: "antwort", ta: "பதில்", te: "సమాధానం", mr: "उत्तर" },
  { en: "knowledge", hi: "ज्ञान", bn: "জ্ঞান", sat: "ᱜᱮᱭᱟᱱ", es: "conocimiento", fr: "connaissance", de: "wissen", ta: "அறிவு", te: "జ్ఞానం", mr: "ज्ञान" },
  { en: "score", hi: "अंक", bn: "নম্বর", sat: "ᱱᱚᱢᱵᱚᱨ", es: "puntuación", fr: "score", de: "punktzahl", ta: "மதிப்பெண்", te: "స్కోరు", mr: "गुण" },
  { en: "education", hi: "शिक्षा", bn: "শিক্ষা", sat: "ᱥᱮᱪᱮᱫ", es: "educación", fr: "éducation", de: "bildung", ta: "கல்வி", te: "విద్య", mr: "शिक्षण" }
];

function hashPassword(password, salt = crypto.randomBytes(16).toString("hex")) {
  return scrypt(password, salt, 64).then((derivedKey) => ({
    salt,
    passwordHash: derivedKey.toString("hex")
  }));
}

function publicUser(user) {
  const { passwordHash, salt, ...profile } = user;
  return profile;
}

// -----------------------------------------------------------------------------
// Database Initializers & Store Handlers
// -----------------------------------------------------------------------------

function initializeDatabase() {
  fs.mkdirSync(path.dirname(DATABASE_FILE), { recursive: true });
  db = new DatabaseSync(DATABASE_FILE);
  db.exec("PRAGMA foreign_keys = ON");
  db.exec(fs.readFileSync(SCHEMA_FILE, "utf8"));
}

function mapDatabaseUser(row) {
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    role: row.role,
    ...(row.grade ? { grade: row.grade } : {}),
    ...(row.department ? { department: row.department } : {}),
    motherTongue: row.mother_tongue,
    ...(row.avatar ? { avatar: row.avatar } : {}),
    salt: row.salt,
    passwordHash: row.password_hash
  };
}

function insertUser(user) {
  db.prepare(
    `INSERT INTO users (id, name, email, role, grade, department, mother_tongue, avatar, salt, password_hash)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
      user.id,
      user.name,
      user.email.trim().toLowerCase(),
      user.role,
      user.grade || null,
      user.department || null,
      user.motherTongue || "en",
      user.avatar || null,
      user.salt,
      user.passwordHash
  );
}

async function initializeUsers() {
  const count = db.prepare("SELECT COUNT(*) AS count FROM users").get().count;
  if (count === 0) {
    let initialUsers;
    if (fs.existsSync(USERS_FILE)) {
      initialUsers = JSON.parse(await fs.promises.readFile(USERS_FILE, "utf8"));
      if (!Array.isArray(initialUsers)) {
        throw new Error("The Quick Learn user store must contain a JSON array.");
      }
    } else {
      const demoUsers = [
        {
          id: "usr-student-1",
          name: "Aryan Sharma",
          email: "student@quicklearn.com",
          password: "student123",
          role: "student",
          grade: "Grade 10",
          motherTongue: "hi",
          avatar: "🎓"
        },
        {
          id: "usr-teacher-1",
          name: "Prof. Sarah Jenkins",
          email: "teacher@quicklearn.com",
          password: "teacher123",
          role: "teacher",
          department: "Science & Mathematics Dept.",
          motherTongue: "en",
          avatar: "👩‍🏫"
        }
      ];

      initialUsers = await Promise.all(demoUsers.map(async ({ password, ...user }) => ({
        ...user,
        ...(await hashPassword(password))
      })));
    }

    db.exec("BEGIN");
    try {
      for (const user of initialUsers) {
        insertUser(user);
      }
      db.exec("COMMIT");
    } catch (error) {
      db.exec("ROLLBACK");
      throw error;
    }
  }

  users = db.prepare("SELECT * FROM users ORDER BY created_at, id").all().map(mapDatabaseUser);
}

async function initializeLessons() {
  if (fs.existsSync(LESSONS_FILE)) {
    lessons = JSON.parse(await fs.promises.readFile(LESSONS_FILE, "utf8"));
    return;
  }
  lessons = [];
}

async function saveLessons() {
  const temporaryFile = `${LESSONS_FILE}.${process.pid}.tmp`;
  await fs.promises.writeFile(temporaryFile, JSON.stringify(lessons, null, 2), { mode: 0o600 });
  await fs.promises.rename(temporaryFile, LESSONS_FILE);
}

async function initializeQuizzes() {
  if (fs.existsSync(QUIZZES_FILE)) {
    quizzes = JSON.parse(await fs.promises.readFile(QUIZZES_FILE, "utf8"));
    return;
  }
  quizzes = {};
}

async function initializeAssessments() {
  const count = db.prepare("SELECT COUNT(*) AS count FROM assessments").get().count;
  if (count === 0 && fs.existsSync(ASSESSMENTS_FILE)) {
    const existingAssessments = JSON.parse(await fs.promises.readFile(ASSESSMENTS_FILE, "utf8"));
    if (!Array.isArray(existingAssessments)) {
      throw new Error("The Quick Learn assessment store must contain a JSON array.");
    }
    const insertAssessment = db.prepare(
      `INSERT INTO assessments (id, student_id, student_name, student_email, subject, subject_label, score, total_questions, correct_count, grade, taken_at, feedback)
       VALUES (?, (SELECT id FROM users WHERE LOWER(email) = LOWER(?)), ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT (id) DO NOTHING`
    );
    db.exec("BEGIN");
    try {
      for (const record of existingAssessments) {
        insertAssessment.run(
          record.id,
          record.studentEmail,
          record.studentName,
          record.studentEmail,
          record.subject,
          record.subjectLabel,
          record.score,
          record.total ?? record.totalQuestions,
          record.correctCount,
          record.grade,
          record.date,
          record.feedback || null
        );
      }
      db.exec("COMMIT");
    } catch (error) {
      db.exec("ROLLBACK");
      throw error;
    }
  }

  assessments = db.prepare(
    `SELECT id, student_name AS "studentName", student_email AS "studentEmail", subject,
            subject_label AS "subjectLabel", score, total_questions AS total,
            correct_count AS "correctCount", grade, taken_at AS date, feedback
     FROM assessments
     ORDER BY taken_at DESC, id DESC`
  ).all().map((record) => ({ ...record, score: Number(record.score) }));
  syncAssessmentsCsv();
}

function csvValue(value) {
  const text = value === null || value === undefined ? "" : String(value);
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

function csvDate(value) {
  const match = /^(\d{4})-(\d{2})-(\d{2})(?:\s+(\d{2}:\d{2}))?$/.exec(String(value));
  if (!match) return value;
  return `${match[3]}-${match[2]}-${match[1]}${match[4] ? ` ${match[4]}` : ""}`;
}

function syncAssessmentsCsv() {
  const records = db.prepare(
    `SELECT id, student_name, subject_label, score, correct_count, total_questions, grade, taken_at
     FROM assessments
     ORDER BY taken_at DESC, id DESC`
  ).all();
  const rows = [
    ["ID", "Student", "Subject", "Score (%)", "Correct", "Grade", "Date"],
    ...records.map((record) => [
      record.id,
      record.student_name,
      record.subject_label,
      record.score,
      `${record.correct_count}/${record.total_questions}`,
      record.grade,
      csvDate(record.taken_at)
    ])
  ];
  const contents = `${rows.map((row) => row.map(csvValue).join(",")).join("\r\n")}\r\n`;
  const temporaryFile = `${ASSESSMENTS_CSV_FILE}.${process.pid}.tmp`;
  fs.writeFileSync(temporaryFile, contents, { mode: 0o600 });
  fs.renameSync(temporaryFile, ASSESSMENTS_CSV_FILE);
}

// -----------------------------------------------------------------------------
// Translation Service Engine
// -----------------------------------------------------------------------------

async function executeTranslation(text, fromLang, toLang) {
  if (!text || !text.trim()) return "";
  if (fromLang === toLang) return text;

  const clean = text.trim();
  const lower = clean.toLowerCase();

  // 1. Direct match in backend dictionary
  const exact = BACKEND_DICTIONARY.find(item =>
    item[fromLang] && item[fromLang].toLowerCase() === lower
  );
  if (exact && exact[toLang]) return exact[toLang];

  // 2. Single word lookup
  const words = clean.split(/\s+/);
  if (words.length === 1) {
    const wordMatch = BACKEND_DICTIONARY.find(item =>
      item[fromLang] && item[fromLang].toLowerCase() === words[0].toLowerCase()
    );
    if (wordMatch && wordMatch[toLang]) return wordMatch[toLang];
  }

  // 3. Online Translation Service Integration (with strict timeout)
  try {
    const langPair = `${fromLang}|${toLang}`;
    const url = `https://api.mymemory.translated.net/get?q=${encodeURIComponent(clean)}&langpair=${langPair}`;

    const onlineResult = await new Promise((resolve) => {
      const request = https.get(url, (res) => {
        let raw = "";
        res.on("data", chunk => raw += chunk);
        res.on("end", () => {
          try {
            const data = JSON.parse(raw);
            if (data?.responseData?.translatedText && !data.responseData.translatedText.includes("MYMEMORY WARNING")) {
              resolve(data.responseData.translatedText);
            } else {
              resolve(null);
            }
          } catch {
            resolve(null);
          }
        });
      });
      request.on("error", () => resolve(null));
      request.setTimeout(2500, () => {
        request.destroy();
        resolve(null);
      });
    });

    if (onlineResult) return onlineResult;
  } catch (err) {
    // Fall back to dictionary parsing
  }

  // 4. Substring dictionary search
  for (const item of BACKEND_DICTIONARY) {
    if (item[fromLang] && lower.includes(item[fromLang].toLowerCase())) {
      return item[toLang];
    }
  }

  return clean;
}

// -----------------------------------------------------------------------------
// HTTP Helpers & Sessions
// -----------------------------------------------------------------------------

function sendJson(res, status, body, headers = {}) {
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
    ...headers
  });
  res.end(JSON.stringify(body));
}

function parseCookies(req) {
  return Object.fromEntries(
    (req.headers.cookie || "")
      .split(";")
      .map((cookie) => cookie.trim().split("="))
      .filter(([name]) => name)
      .map(([name, ...value]) => [name, value.join("=")])
  );
}

function getSessionUser(req) {
  const token = parseCookies(req).quicklearn_session;
  const session = token && sessions.get(token);
  if (!session) return null;
  if (session.expiresAt <= Date.now()) {
    sessions.delete(token);
    return null;
  }
  return users.find((user) => user.id === session.userId) || null;
}

function setSessionCookie(res, req, token) {
  const secure = req.socket.encrypted ? "; Secure" : "";
  res.setHeader(
    "Set-Cookie",
    `quicklearn_session=${encodeURIComponent(token)}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${SESSION_TTL_MS / 1000}${secure}`
  );
}

function clearSessionCookie(res, req) {
  const secure = req.socket.encrypted ? "; Secure" : "";
  res.setHeader(
    "Set-Cookie",
    `quicklearn_session=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0${secure}`
  );
}

function createSession(user, res, req) {
  const previousToken = parseCookies(req).quicklearn_session;
  if (previousToken) sessions.delete(previousToken);
  const token = crypto.randomBytes(32).toString("hex");
  sessions.set(token, { userId: user.id, expiresAt: Date.now() + SESSION_TTL_MS });
  setSessionCookie(res, req, token);
}

async function readJsonBody(req) {
  let body = "";
  for await (const chunk of req) {
    body += chunk;
    if (body.length > 32 * 1024) {
      const error = new Error("Request body is too large.");
      error.statusCode = 413;
      throw error;
    }
  }
  let parsedBody;
  try {
    parsedBody = JSON.parse(body || "{}");
  } catch {
    const error = new Error("Request body must be valid JSON.");
    error.statusCode = 400;
    throw error;
  }
  if (!parsedBody || typeof parsedBody !== "object" || Array.isArray(parsedBody)) {
    const error = new Error("Request body must be a JSON object.");
    error.statusCode = 400;
    throw error;
  }
  return parsedBody;
}

function validEmail(email) {
  return typeof email === "string" && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

// -----------------------------------------------------------------------------
// API Router (Authentication, Lessons, Translation, Quizzes, Progress)
// -----------------------------------------------------------------------------

async function handleApi(req, res, pathname, searchParams) {
  // 1. Session & Auth Endpoints
  if (pathname === "/api/session" && req.method === "GET") {
    const user = getSessionUser(req);
    return sendJson(res, 200, { user: user ? publicUser(user) : null });
  }

  if (pathname === "/api/login" && req.method === "POST") {
    const body = await readJsonBody(req);
    const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
    const password = typeof body.password === "string" ? body.password : "";
    const user = users.find((candidate) => candidate.email === email);
    if (!user || !password) {
      return sendJson(res, 401, { message: "Invalid email or password." });
    }

    const candidateHash = await scrypt(password, user.salt, 64);
    const storedHash = Buffer.from(user.passwordHash, "hex");
    if (candidateHash.length !== storedHash.length || !crypto.timingSafeEqual(candidateHash, storedHash)) {
      return sendJson(res, 401, { message: "Invalid email or password." });
    }
    if (body.role && body.role !== user.role) {
      return sendJson(res, 403, {
        message: `This account is registered as a ${user.role}. Please switch to the ${user.role === "teacher" ? "Teacher" : "Student"} portal.`
      });
    }

    createSession(user, res, req);
    return sendJson(res, 200, { user: publicUser(user) });
  }

  if (pathname === "/api/register" && req.method === "POST") {
    const body = await readJsonBody(req);
    const name = typeof body.name === "string" ? body.name.trim() : "";
    const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
    const password = typeof body.password === "string" ? body.password : "";
    const role = body.role === "teacher" ? "teacher" : "student";

    if (name.length < 2 || name.length > 100) {
      return sendJson(res, 400, { message: "Enter a name between 2 and 100 characters." });
    }
    if (!validEmail(email)) {
      return sendJson(res, 400, { message: "Enter a valid email address." });
    }
    if (password.length < 8 || password.length > 128) {
      return sendJson(res, 400, { message: "Password must be between 8 and 128 characters." });
    }
    if (users.some((user) => user.email === email)) {
      return sendJson(res, 409, { message: "An account with this email already exists." });
    }
    const supportedLanguages = ["en", "bn", "sat", "hi", "ta", "te", "mr", "es", "fr", "de"];
    const motherTongue = supportedLanguages.includes(body.motherTongue) ? body.motherTongue : "en";

    const department = typeof body.department === "string" && body.department.trim()
      ? body.department.trim()
      : "Science & Mathematics Dept.";

    const grade = typeof body.grade === "string" && body.grade.trim()
      ? body.grade.trim()
      : "Grade 10";

    const newUser = {
      id: `usr-${crypto.randomUUID()}`,
      name,
      email,
      role,
      motherTongue,
      avatar: role === "teacher" ? "👩‍🏫" : "🎓",
      ...(role === "teacher" ? { department } : { grade }),
      ...(await hashPassword(password))
    };
    try {
      insertUser(newUser);
    } catch (error) {
      if (error.code === "ERR_SQLITE_CONSTRAINT_UNIQUE" || error.code === "ERR_SQLITE_CONSTRAINT_PRIMARYKEY") {
        return sendJson(res, 409, { message: "An account with this email already exists." });
      }
      throw error;
    }
    users.push(newUser);
    createSession(newUser, res, req);
    return sendJson(res, 201, { user: publicUser(newUser) });
  }

  if (pathname === "/api/logout" && req.method === "POST") {
    const token = parseCookies(req).quicklearn_session;
    if (token) sessions.delete(token);
    clearSessionCookie(res, req);
    return sendJson(res, 200, { success: true });
  }

  // 2. Lesson & Educational Content Management Endpoints
  if (pathname === "/api/lessons" && req.method === "GET") {
    const subject = searchParams.get("subject");
    let result = lessons;
    if (subject) {
      result = lessons.filter(l => l.subject.toLowerCase() === subject.toLowerCase());
    }
    return sendJson(res, 200, { success: true, count: result.length, lessons: result });
  }

  if (pathname.startsWith("/api/lessons/") && req.method === "GET") {
    const id = pathname.replace("/api/lessons/", "");
    const lesson = lessons.find(l => l.id === id);
    if (!lesson) {
      return sendJson(res, 404, { message: "Lesson not found." });
    }
    return sendJson(res, 200, { success: true, lesson });
  }

  if (pathname === "/api/lessons" && req.method === "POST") {
    const user = getSessionUser(req);
    if (!user || user.role !== "teacher") {
      return sendJson(res, 403, { message: "Teacher access required to manage educational content." });
    }
    const body = await readJsonBody(req);
    if (!body.title || !body.subject) {
      return sendJson(res, 400, { message: "Title and subject are required." });
    }
    const id = body.id || `${body.subject.substring(0, 3)}-${Date.now()}`;
    const newLesson = {
      id,
      subject: body.subject,
      subjectTitle: body.subjectTitle || body.subject,
      icon: body.icon || "📖",
      title: body.title,
      readTime: body.readTime || "5 min read",
      level: body.level || "Intermediate",
      summary: body.summary || "",
      summaries: body.summaries || { en: body.summary || "" },
      keyConcepts: Array.isArray(body.keyConcepts) ? body.keyConcepts : [],
      content: body.content || ""
    };

    const existingIndex = lessons.findIndex(l => l.id === id);
    if (existingIndex >= 0) {
      lessons[existingIndex] = newLesson;
    } else {
      lessons.push(newLesson);
    }
    await saveLessons();
    return sendJson(res, 201, { success: true, lesson: newLesson });
  }

  // 3. Translation Service Integration Endpoint
  if (pathname === "/api/translate" && req.method === "POST") {
    const body = await readJsonBody(req);
    const text = typeof body.text === "string" ? body.text : "";
    const fromLang = typeof body.fromLang === "string" ? body.fromLang : "en";
    const toLang = typeof body.toLang === "string" ? body.toLang : "hi";

    if (!text.trim()) {
      return sendJson(res, 200, { success: true, original: "", translated: "" });
    }

    const translated = await executeTranslation(text, fromLang, toLang);
    const user = getSessionUser(req);
    db.prepare(
      `INSERT INTO translation_history (id, user_id, original_text, translated_text, from_lang, to_lang)
       VALUES (?, ?, ?, ?, ?, ?)`
    ).run(`tr-${crypto.randomUUID()}`, user ? user.id : null, text, translated, fromLang, toLang);
    return sendJson(res, 200, {
      success: true,
      original: text,
      translated,
      fromLang,
      toLang,
      service: "quicklearn-backend-translation-engine"
    });
  }

  // 4. Quiz Evaluation & Score Calculation Endpoints
  if (pathname === "/api/quizzes" && req.method === "GET") {
    const subject = searchParams.get("subject");
    const user = getSessionUser(req);
    const isTeacher = user && user.role === "teacher";

    if (subject) {
      const qList = quizzes[subject] || [];
      const sanitized = isTeacher ? qList : qList.map(({ correct, ...q }) => q);
      return sendJson(res, 200, { success: true, subject, count: sanitized.length, questions: sanitized });
    }

    const responseData = {};
    for (const [subj, qList] of Object.entries(quizzes)) {
      responseData[subj] = isTeacher ? qList : qList.map(({ correct, ...q }) => q);
    }
    return sendJson(res, 200, { success: true, quizzes: responseData });
  }

  if (pathname === "/api/quiz/evaluate" && req.method === "POST") {
    const body = await readJsonBody(req);
    const subject = typeof body.subject === "string" ? body.subject.toLowerCase() : "";
    const answers = Array.isArray(body.answers) ? body.answers : [];

    const subjectQuestions = quizzes[subject];
    if (!subjectQuestions || !Array.isArray(subjectQuestions)) {
      return sendJson(res, 400, { message: `No active question bank for subject: ${subject}` });
    }

    const total = subjectQuestions.length;
    let correctCount = 0;
    const breakdown = [];

    subjectQuestions.forEach((q, idx) => {
      const submitted = answers.find(a => a.questionId === q.id || a.index === idx);
      const selectedIndex = submitted ? Number(submitted.selected) : null;
      const isCorrect = selectedIndex !== null && selectedIndex === q.correct;
      if (isCorrect) correctCount++;

      breakdown.push({
        questionId: q.id,
        question: q.question,
        options: q.options,
        selected: selectedIndex,
        correct: q.correct,
        isCorrect,
        explanation: q.explanation
      });
    });

    const score = Math.round((correctCount / total) * 100);
    let grade = "C";
    let headline = "Practice Makes Perfect!";
    let feedback = "Review the explanations and try once more to solidify your mastery.";

    if (score === 100) {
      grade = "A+";
      headline = "Outstanding Mastery! 🌟";
      feedback = "Flawless score! You have perfected this subject topic.";
    } else if (score >= 80) {
      grade = "A";
      headline = "Excellent Performance! 👏";
      feedback = "Very strong conceptual understanding with just minor room for review.";
    } else if (score >= 60) {
      grade = "B";
      headline = "Good Effort! 👍";
      feedback = "Good foundation. Taking a second run at the lessons will help you reach top marks.";
    }

    const user = getSessionUser(req);
    const studentName = user ? user.name : (body.studentName || "Guest Learner");
    const studentEmail = user ? user.email : (body.studentEmail || "student@quicklearn.com");

    const subjectTitles = {
      mathematics: "Mathematics",
      science: "Science",
      english: "English"
    };

    const record = {
      id: `rec-${crypto.randomUUID()}`,
      studentName,
      studentEmail,
      subject,
      subjectLabel: subjectTitles[subject] || subject,
      score,
      total,
      correctCount,
      grade,
      date: new Date().toISOString().replace("T", " ").substring(0, 16),
      feedback
    };

    db.prepare(
      `INSERT INTO assessments (id, student_id, student_name, student_email, subject, subject_label, score, total_questions, correct_count, grade, taken_at, feedback)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
        record.id,
        user ? user.id : null,
        record.studentName,
        record.studentEmail,
        record.subject,
        record.subjectLabel,
        record.score,
        record.total,
        record.correctCount,
        record.grade,
        record.date,
        record.feedback
    );
    assessments.unshift(record);
    syncAssessmentsCsv();

    return sendJson(res, 200, {
      success: true,
      score,
      total,
      correctCount,
      grade,
      headline,
      feedback,
      record,
      breakdown
    });
  }

  // 5. Learning Progress Dashboard & Assessment Records Endpoints
  if (pathname === "/api/assessments" && req.method === "GET") {
    const user = getSessionUser(req);
    const isTeacher = user && user.role === "teacher";

    // Teachers see full class logs; Students see their own records
    let result = assessments;
    if (user && !isTeacher) {
      result = assessments.filter(a => a.studentEmail.toLowerCase() === user.email.toLowerCase());
    }

    return sendJson(res, 200, { success: true, count: result.length, records: result });
  }

  if (pathname.startsWith("/api/assessments/") && req.method === "DELETE") {
    const user = getSessionUser(req);
    if (!user || user.role !== "teacher") {
      return sendJson(res, 403, { message: "Only teachers can delete assessment records." });
    }
    const id = pathname.replace("/api/assessments/", "");
    const deleted = db.prepare("DELETE FROM assessments WHERE id = ?").run(id);
    assessments = assessments.filter(a => a.id !== id);
    syncAssessmentsCsv();
    return sendJson(res, 200, {
      success: true,
      message: deleted.changes ? "Record deleted." : "No matching record was found."
    });
  }

  return sendJson(res, 404, { message: "API endpoint not found." });
}

function sendErrorPage(res, status, message) {
  res.writeHead(status, {
    "Content-Type": "text/html; charset=utf-8",
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff"
  });
  res.end(`<!doctype html><html lang="en"><meta charset="utf-8"><title>${status}</title><body><h1>${status}</h1><p>${message}</p><a href="/login.html">Go to login</a></body></html>`);
}

async function statFile(filePath) {
  try {
    const stats = await fs.promises.stat(filePath);
    return stats.isFile() ? stats : null;
  } catch (error) {
    if (error.code === "ENOENT" || error.code === "ENOTDIR") return null;
    throw error;
  }
}

async function handleRequest(req, res) {
  let pathname;
  let searchParams;
  try {
    const parsedUrl = new URL(req.url, "http://localhost");
    pathname = decodeURIComponent(parsedUrl.pathname);
    searchParams = parsedUrl.searchParams;
  } catch {
    return sendErrorPage(res, 400, "Invalid request URL.");
  }

  if (pathname.startsWith("/api/")) {
    try {
      return await handleApi(req, res, pathname, searchParams);
    } catch (error) {
      if (!error.statusCode) console.error("Backend API error:", error);
      return sendJson(res, error.statusCode || 500, {
        message: error.statusCode ? error.message : "The server could not complete the request."
      });
    }
  }

  if (pathname === "/" || pathname === "") {
    res.writeHead(302, { Location: "/login.html", "Cache-Control": "no-store" });
    return res.end();
  }

  const requestedFile = path.resolve(ROOT_DIR, `.${pathname}`);
  const relativePath = path.relative(ROOT_DIR, requestedFile);
  if (relativePath === ".." || relativePath.startsWith(`..${path.sep}`) || path.isAbsolute(relativePath)) {
    return sendErrorPage(res, 403, "Access denied.");
  }

  let filePath = requestedFile;
  if (!(await statFile(filePath))) {
    if (path.extname(filePath)) {
      return sendErrorPage(res, 404, "Page not found.");
    }
    filePath = `${filePath}.html`;
    if (!(await statFile(filePath))) {
      return sendErrorPage(res, 404, "Page not found.");
    }
  }

  if (path.extname(filePath).toLowerCase() === ".html" && path.basename(filePath).toLowerCase() !== "login.html") {
    const user = getSessionUser(req);
    if (!user) {
      res.writeHead(302, { Location: "/login.html", "Cache-Control": "no-store" });
      return res.end();
    }
    if (path.basename(filePath).toLowerCase() === "teacher.html" && user.role !== "teacher") {
      return sendErrorPage(res, 403, "A teacher account is required to open this page.");
    }
  }

  try {
    const content = await fs.promises.readFile(filePath);
    res.writeHead(200, {
      "Content-Type": MIME_TYPES[path.extname(filePath).toLowerCase()] || "application/octet-stream",
      "Cache-Control": "no-cache, no-store, must-revalidate",
      "X-Content-Type-Options": "nosniff"
    });
    return res.end(content);
  } catch (error) {
    console.error("Could not read requested file:", error);
    return sendErrorPage(res, 500, "Could not read the requested file.");
  }
}

async function startServer() {
  initializeDatabase();
  await initializeUsers();
  await initializeLessons();
  await initializeQuizzes();
  await initializeAssessments();

  const server = http.createServer((req, res) => {
    handleRequest(req, res).catch((error) => {
      console.error("Request failed:", error);
      if (!res.headersSent) sendErrorPage(res, 500, "The server could not complete the request.");
      else res.end();
    });
  });

  server.listen(PORT, () => {
    const url = `http://localhost:${PORT}/login.html`;
    console.log("\n==================================================");
    console.log("⚡  Quick Learn Full-Stack Server is Running!");
    console.log("==================================================");
    console.log(`📡 Local URL:   ${url}`);
    console.log(`🌐 Port:        ${PORT}`);
    console.log(`📁 Directory:   ${ROOT_DIR}`);
    console.log("--------------------------------------------------");
    console.log("👉 Press Ctrl + C in this terminal to stop server.\n");

    if (process.env.QUICKLEARN_NO_BROWSER !== "1") {
      const openCmd = process.platform === "win32" ? `start ${url}` : `open ${url}`;
      exec(openCmd, (error) => {
        if (error) console.log(`Please open ${url} in your browser.`);
      });
    }
  });
}

startServer().catch((error) => {
  console.error("Could not initialize Quick Learn server:", error);
  process.exitCode = 1;
});
