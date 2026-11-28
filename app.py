import os
import sqlite3
from datetime import date, datetime
from flask import Flask, jsonify, request, send_from_directory

app = Flask(__name__)

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
DATABASE = os.path.join(BASE_DIR, "library.db")
FINE_PER_DAY = 5


def get_db():
    connection = sqlite3.connect(DATABASE)
    connection.row_factory = sqlite3.Row
    return connection


def initialize_database():
    connection = get_db()
    cursor = connection.cursor()

    cursor.execute("""
        CREATE TABLE IF NOT EXISTS books (
            id TEXT PRIMARY KEY,
            name TEXT NOT NULL,
            author TEXT NOT NULL,
            category TEXT NOT NULL,
            quantity INTEGER NOT NULL,
            available INTEGER NOT NULL
        )
    """)

    cursor.execute("""
        CREATE TABLE IF NOT EXISTS students (
            id TEXT PRIMARY KEY,
            name TEXT NOT NULL,
            course TEXT NOT NULL,
            email TEXT,
            status TEXT DEFAULT 'Active'
        )
    """)

    cursor.execute("""
        CREATE TABLE IF NOT EXISTS loans (
            id TEXT PRIMARY KEY,
            student_id TEXT NOT NULL,
            book_id TEXT NOT NULL,
            issue_date TEXT NOT NULL,
            due_date TEXT NOT NULL,
            return_date TEXT DEFAULT '',
            fine REAL DEFAULT 0,
            status TEXT DEFAULT 'Issued'
        )
    """)

    cursor.execute("""
        CREATE TABLE IF NOT EXISTS history (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            loan_id TEXT NOT NULL,
            student_name TEXT NOT NULL,
            book_name TEXT NOT NULL,
            action TEXT NOT NULL,
            date TEXT NOT NULL,
            fine REAL DEFAULT 0
        )
    """)

    cursor.execute("SELECT COUNT(*) FROM books")

    if cursor.fetchone()[0] == 0:
        books = [
            ("B001", "Python Programming", "John Smith", "Programming", 2, 2),
            ("B002", "Database Management", "K. Sharma", "Database", 2, 2),
            ("B003", "Computer Networks", "Andrew S. Tanenbaum", "Networking", 2, 2),
            ("B004", "Web Development", "Jon Duckett", "Web Development", 2, 2),
            ("B005", "Data Structures", "Mark Allen Weiss", "Programming", 2, 2)
        ]

        cursor.executemany(
            "INSERT INTO books VALUES (?, ?, ?, ?, ?, ?)",
            books
        )

    cursor.execute("SELECT COUNT(*) FROM students")

    if cursor.fetchone()[0] == 0:
        students = [
            ("ST001", "Ariba Khan", "BSc IT", "", "Active"),
            ("ST002", "Rahul Sharma", "BSc IT", "", "Active"),
            ("ST003", "Sarah Khan", "BSc CS", "", "Active"),
            ("ST004", "Aditya Patil", "BCA", "", "Active")
        ]

        cursor.executemany(
            "INSERT INTO students VALUES (?, ?, ?, ?, ?)",
            students
        )

    connection.commit()
    connection.close()


def rows_to_list(rows):
    return [dict(row) for row in rows]


# Serve the LibraX website
@app.route("/")
def home():
    return send_from_directory(BASE_DIR, "index.html")


@app.route("/style.css")
def style():
    return send_from_directory(BASE_DIR, "style.css")


@app.route("/script.js")
def script():
    return send_from_directory(BASE_DIR, "script.js")


# Get all library records
@app.route("/api/data", methods=["GET"])
def get_all_data():
    connection = get_db()

    books = rows_to_list(
        connection.execute("SELECT * FROM books").fetchall()
    )

    students = rows_to_list(
        connection.execute("SELECT * FROM students").fetchall()
    )

    loans = rows_to_list(
        connection.execute("""
            SELECT id, student_id AS studentId,
                   book_id AS bookId,
                   issue_date AS issueDate,
                   due_date AS dueDate,
                   return_date AS returnDate,
                   fine, status
            FROM loans
        """).fetchall()
    )

    history = rows_to_list(
        connection.execute("""
            SELECT id, loan_id AS loanId,
                   student_name AS studentName,
                   book_name AS bookName,
                   action, date, fine
            FROM history ORDER BY id
        """).fetchall()
    )

    connection.close()

    return jsonify({
        "books": books,
        "students": students,
        "loans": loans,
        "history": history
    })


# Add a book
@app.route("/api/books", methods=["POST"])
def add_book():
    data = request.get_json(silent=True) or {}

    try:
        connection = get_db()

        connection.execute("""
            INSERT INTO books
            VALUES (?, ?, ?, ?, ?, ?)
        """, (
            data["id"],
            data["name"],
            data["author"],
            data["category"],
            int(data["quantity"]),
            int(data["quantity"])
        ))

        connection.commit()
        connection.close()

        return jsonify({"message": "Book added successfully"}), 201

    except (KeyError, ValueError, TypeError):
        return jsonify({"error": "Invalid book details"}), 400

    except sqlite3.IntegrityError:
        return jsonify({"error": "Book ID already exists"}), 409


# Add a student
@app.route("/api/students", methods=["POST"])
def add_student():
    data = request.get_json(silent=True) or {}

    try:
        connection = get_db()

        connection.execute("""
            INSERT INTO students
            (id, name, course, email, status)
            VALUES (?, ?, ?, ?, 'Active')
        """, (
            data["id"],
            data["name"],
            data["course"],
            data.get("email", "")
        ))

        connection.commit()
        connection.close()

        return jsonify({"message": "Student added successfully"}), 201

    except KeyError:
        return jsonify({"error": "Invalid student details"}), 400

    except sqlite3.IntegrityError:
        return jsonify({"error": "Student ID already exists"}), 409


# Delete a book
@app.route("/api/books/<book_id>", methods=["DELETE"])
def delete_book(book_id):
    connection = get_db()

    loan = connection.execute("""
        SELECT id FROM loans
        WHERE book_id = ? AND status = 'Issued'
    """, (book_id,)).fetchone()

    if loan:
        connection.close()
        return jsonify({"error": "Book is currently issued"}), 400

    connection.execute("DELETE FROM books WHERE id = ?", (book_id,))
    connection.commit()
    connection.close()

    return jsonify({"message": "Book deleted successfully"})


# Delete a student
@app.route("/api/students/<student_id>", methods=["DELETE"])
def delete_student(student_id):
    connection = get_db()

    loan = connection.execute("""
        SELECT id FROM loans
        WHERE student_id = ? AND status = 'Issued'
    """, (student_id,)).fetchone()

    if loan:
        connection.close()
        return jsonify({"error": "Student has an issued book"}), 400

    connection.execute(
        "DELETE FROM students WHERE id = ?", (student_id,)
    )

    connection.commit()
    connection.close()

    return jsonify({"message": "Student deleted successfully"})


# Issue a book
@app.route("/api/issue", methods=["POST"])
def issue_book():
    data = request.get_json(silent=True) or {}

    try:
        student_id = data["studentId"]
        book_id = data["bookId"]
        issue_date = data["issueDate"]
        due_date = data["dueDate"]
    except KeyError:
        return jsonify({"error": "Missing issue details"}), 400

    if due_date < issue_date:
        return jsonify({"error": "Invalid due date"}), 400

    connection = get_db()
    cursor = connection.cursor()

    book = cursor.execute(
        "SELECT * FROM books WHERE id = ?", (book_id,)
    ).fetchone()

    student = cursor.execute(
        "SELECT * FROM students WHERE id = ?", (student_id,)
    ).fetchone()

    if not book or not student:
        connection.close()
        return jsonify({"error": "Invalid book or student"}), 404

    if book["available"] < 1:
        connection.close()
        return jsonify({"error": "Book not available"}), 400

    existing = cursor.execute("""
        SELECT id FROM loans
        WHERE student_id = ? AND book_id = ? AND status = 'Issued'
    """, (student_id, book_id)).fetchone()

    if existing:
        connection.close()
        return jsonify({"error": "Book already issued to this student"}), 400

    loan_id = "T" + datetime.now().strftime("%Y%m%d%H%M%S%f")

    cursor.execute("""
        INSERT INTO loans
        (id, student_id, book_id, issue_date, due_date, status)
        VALUES (?, ?, ?, ?, ?, 'Issued')
    """, (loan_id, student_id, book_id, issue_date, due_date))

    cursor.execute("""
        UPDATE books SET available = available - 1 WHERE id = ?
    """, (book_id,))

    cursor.execute("""
        INSERT INTO history
        (loan_id, student_name, book_name, action, date, fine)
        VALUES (?, ?, ?, 'Issued', ?, 0)
    """, (loan_id, student["name"], book["name"], issue_date))

    connection.commit()
    connection.close()

    return jsonify({"message": "Book issued successfully"}), 201


# Return a book
@app.route("/api/return", methods=["POST"])
def return_book():
    data = request.get_json(silent=True) or {}

    student_id = data.get("studentId")
    book_id = data.get("bookId")

    if not student_id or not book_id:
        return jsonify({"error": "Select a student and book"}), 400

    return_date = date.today().isoformat()

    connection = get_db()
    cursor = connection.cursor()

    loan = cursor.execute("""
        SELECT * FROM loans
        WHERE student_id = ? AND book_id = ? AND status = 'Issued'
    """, (student_id, book_id)).fetchone()

    if not loan:
        connection.close()
        return jsonify({"error": "No active issue record found"}), 404

    if return_date < loan["issue_date"]:
        connection.close()
        return jsonify({"error": "Invalid return date"}), 400

    student = cursor.execute(
        "SELECT name FROM students WHERE id = ?", (student_id,)
    ).fetchone()

    book = cursor.execute(
        "SELECT name FROM books WHERE id = ?", (book_id,)
    ).fetchone()

    due = date.fromisoformat(loan["due_date"])
    returned = date.fromisoformat(return_date)

    late_days = max(0, (returned - due).days)
    fine = late_days * FINE_PER_DAY

    cursor.execute("""
        UPDATE loans
        SET return_date = ?, fine = ?, status = 'Returned'
        WHERE id = ?
    """, (return_date, fine, loan["id"]))

    cursor.execute("""
        UPDATE books SET available = available + 1 WHERE id = ?
    """, (book_id,))

    cursor.execute("""
        INSERT INTO history
        (loan_id, student_name, book_name, action, date, fine)
        VALUES (?, ?, ?, 'Returned', ?, ?)
    """, (
        loan["id"],
        student["name"] if student else student_id,
        book["name"] if book else book_id,
        return_date,
        fine
    ))

    connection.commit()
    connection.close()

    return jsonify({
        "message": "Book returned successfully",
        "fine": fine
    })


# Reset demo records
@app.route("/api/reset", methods=["POST"])
def reset_data():
    connection = get_db()

    for table in ("history", "loans", "students", "books"):
        connection.execute(f"DELETE FROM {table}")

    connection.commit()
    connection.close()

    initialize_database()

    return jsonify({"message": "Demo data restored successfully"})


initialize_database()

if __name__ == "__main__":
    app.run(debug=True)