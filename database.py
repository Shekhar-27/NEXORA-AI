
import sqlite3

DATABASE = "chat_history.db"


def get_connection():
    return sqlite3.connect(DATABASE)


def initialize_database():

    with get_connection() as conn:

        conn.execute("""
            CREATE TABLE IF NOT EXISTS messages (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                session_id TEXT NOT NULL,
                role TEXT NOT NULL,
                message TEXT NOT NULL,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            )
        """)


def save_message(session_id, role, message):

    with get_connection() as conn:

        conn.execute("""
            INSERT INTO messages (session_id, role, message)
            VALUES (?, ?, ?)
        """, (session_id, role, message))


def get_history(session_id, limit=50):

    with get_connection() as conn:

        rows = conn.execute("""
            SELECT role, message, created_at
            FROM messages
            WHERE session_id = ?
            ORDER BY id DESC
            LIMIT ?
        """, (session_id, limit)).fetchall()

    return [
        {
            "role": row[0],
            "message": row[1],
            "time": row[2]
        }
        for row in reversed(rows)
    ]


def get_previous_user_message(session_id):

    with get_connection() as conn:

        row = conn.execute("""
            SELECT message
            FROM messages
            WHERE session_id = ? AND role = 'user'
            ORDER BY id DESC
            LIMIT 1 OFFSET 1
        """, (session_id,)).fetchone()

    return row[0] if row else None


def clear_history(session_id):

    with get_connection() as conn:

        conn.execute("""
            DELETE FROM messages
            WHERE session_id = ?
        """, (session_id,))
