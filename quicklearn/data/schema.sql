CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    email TEXT NOT NULL COLLATE NOCASE UNIQUE,
    role TEXT NOT NULL CHECK (role IN ('student', 'teacher')),
    grade TEXT,
    department TEXT,
    mother_tongue TEXT NOT NULL DEFAULT 'en',
    avatar TEXT,
    salt TEXT NOT NULL,
    password_hash TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS lessons (
    id TEXT PRIMARY KEY,
    subject TEXT NOT NULL,
    subject_title TEXT NOT NULL,
    icon TEXT,
    title TEXT NOT NULL,
    read_time TEXT,
    level TEXT,
    summary TEXT,
    summaries TEXT NOT NULL DEFAULT '{}',
    key_concepts TEXT NOT NULL DEFAULT '[]',
    content TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS quizzes (
    id TEXT PRIMARY KEY,
    subject TEXT NOT NULL UNIQUE
);

CREATE TABLE IF NOT EXISTS questions (
    id TEXT PRIMARY KEY,
    quiz_id TEXT NOT NULL REFERENCES quizzes(id) ON DELETE CASCADE,
    question TEXT NOT NULL,
    options TEXT NOT NULL CHECK (json_valid(options) AND json_type(options) = 'array'),
    correct_option_index INTEGER NOT NULL CHECK (
        correct_option_index >= 0
        AND correct_option_index < json_array_length(options)
    ),
    explanation TEXT,
    difficulty TEXT
);

CREATE TABLE IF NOT EXISTS assessments (
    id TEXT PRIMARY KEY,
    student_id TEXT REFERENCES users(id) ON DELETE SET NULL,
    student_name TEXT NOT NULL,
    student_email TEXT NOT NULL,
    subject TEXT NOT NULL,
    subject_label TEXT NOT NULL,
    score REAL NOT NULL CHECK (score >= 0 AND score <= 100),
    total_questions INTEGER NOT NULL CHECK (total_questions > 0),
    correct_count INTEGER NOT NULL CHECK (
        correct_count >= 0 AND correct_count <= total_questions
    ),
    grade TEXT NOT NULL,
    taken_at TEXT NOT NULL,
    feedback TEXT
);

CREATE INDEX IF NOT EXISTS assessments_student_id_idx
    ON assessments (student_id);

CREATE INDEX IF NOT EXISTS assessments_student_email_idx
    ON assessments (LOWER(student_email));

CREATE TABLE IF NOT EXISTS translation_history (
    id TEXT PRIMARY KEY,
    user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
    original_text TEXT NOT NULL,
    translated_text TEXT NOT NULL,
    from_lang TEXT NOT NULL,
    to_lang TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS translation_history_user_created_idx
    ON translation_history (user_id, created_at DESC);
