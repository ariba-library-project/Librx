/* =========================================
   LIBRAX - LIBRARY MANAGEMENT SYSTEM
   Flask + SQLite Database Connection
========================================= */

const FINE_PER_DAY = 5;

let libraryData = {
    books: [],
    students: [],
    loans: [],
    history: []
};

// Communicate with Flask backend
async function apiRequest(url, method = "GET", data = null) {
    const options = {
        method,
        headers: {
            "Content-Type": "application/json"
        }
    };

    if (data !== null) {
        options.body = JSON.stringify(data);
    }

    const response = await fetch(url, options);
    const result = await response.json();

    if (!response.ok) {
        throw new Error(result.error || result.message || "Something went wrong.");
    }

    return result;
}

// Load records from SQLite database
async function loadData() {
    libraryData = await apiRequest("/api/data");
    renderAll();
}

// Show messages
function showMessage(elementId, message, success = true) {
    const element = document.getElementById(elementId);

    if (!element) return;

    element.textContent = message;
    element.style.color = success ? "#198754" : "#dc3545";
}

// Safely display text
function escapeHTML(value) {
    return String(value ?? "").replace(/[&<>"']/g, character => {
        const entities = {
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#039;"
        };

        return entities[character];
    });
}

// Generate unique IDs
function generateId(prefix, records) {
    let number = records.length + 1;
    let id = prefix + String(number).padStart(3, "0");

    while (records.some(record => record.id === id)) {
        number++;
        id = prefix + String(number).padStart(3, "0");
    }

    return id;
}

// Today's date
function getToday() {
    const date = new Date();

    return [
        date.getFullYear(),
        String(date.getMonth() + 1).padStart(2, "0"),
        String(date.getDate()).padStart(2, "0")
    ].join("-");
}

// Format date
function formatDate(dateString) {
    if (!dateString) return "-";

    const date = new Date(dateString + "T00:00:00");

    if (Number.isNaN(date.getTime())) return "-";

    return date.toLocaleDateString("en-IN");
}

// Find records
function findBook(bookId) {
    return libraryData.books.find(book => book.id === bookId);
}

function findStudent(studentId) {
    return libraryData.students.find(student => student.id === studentId);
}

// Update dashboard
function updateDashboard() {
    const totalBooks = libraryData.books.reduce(
        (sum, book) => sum + Number(book.quantity), 0
    );

    const availableBooks = libraryData.books.reduce(
        (sum, book) => sum + Number(book.available), 0
    );

    document.getElementById("totalBooks").textContent = totalBooks;
    document.getElementById("availableBooks").textContent = availableBooks;
    document.getElementById("issuedBooks").textContent =
        totalBooks - availableBooks;

    document.getElementById("totalStudents").textContent =
        libraryData.students.length;
}

// Display books
function renderBooks(searchTerm = "") {
    const tbody = document.getElementById("bookTableBody");
    const message = document.getElementById("noBooksMessage");

    const term = searchTerm.trim().toLowerCase();

    const filteredBooks = libraryData.books.filter(book =>
        [book.name, book.author, book.category, book.id]
            .some(value => String(value).toLowerCase().includes(term))
    );

    tbody.innerHTML = filteredBooks.map(book => `
        <tr>
            <td>${escapeHTML(book.id)}</td>
            <td>${escapeHTML(book.name)}</td>
            <td>${escapeHTML(book.author)}</td>
            <td>${escapeHTML(book.category)}</td>
            <td>${book.quantity}</td>
            <td>${book.available}</td>
            <td>${book.available > 0 ? "Available" : "Out of Stock"}</td>
            <td>
                <button type="button"
                    data-action="delete-book"
                    data-id="${escapeHTML(book.id)}">
                    Delete
                </button>
            </td>
        </tr>
    `).join("");

    message.hidden = filteredBooks.length !== 0;
}

// Display students
function renderStudents() {
    const tbody = document.getElementById("studentTableBody");

    tbody.innerHTML = libraryData.students.map(student => `
        <tr>
            <td>${escapeHTML(student.id)}</td>
            <td>${escapeHTML(student.name)}</td>
            <td>${escapeHTML(student.course)}</td>
            <td>${escapeHTML(student.email || "-")}</td>
            <td>${escapeHTML(student.status)}</td>
            <td>
                <button type="button"
                    data-action="delete-student"
                    data-id="${escapeHTML(student.id)}">
                    Delete
                </button>
            </td>
        </tr>
    `).join("");

    document.getElementById("noStudentsMessage").hidden =
        libraryData.students.length !== 0;
}

// Update dropdowns
function updateDropdowns() {
    const studentSelect = document.getElementById("studentSelect");
    const bookSelect = document.getElementById("bookSelect");

    const selectedStudent = studentSelect.value;
    const selectedBook = bookSelect.value;

    studentSelect.innerHTML = `
        <option value="">Choose student</option>
        ${libraryData.students
            .filter(student => student.status === "Active")
            .map(student => `
                <option value="${escapeHTML(student.id)}">
                    ${escapeHTML(student.name)} (${escapeHTML(student.id)})
                </option>
            `).join("")}
    `;

    // Include all books so issued books can also be returned
    bookSelect.innerHTML = `
        <option value="">Choose book</option>
        ${libraryData.books.map(book => `
            <option value="${escapeHTML(book.id)}">
                ${escapeHTML(book.name)} (${book.available} available)
            </option>
        `).join("")}
    `;

    if (libraryData.students.some(s => s.id === selectedStudent)) {
        studentSelect.value = selectedStudent;
    }

    if (libraryData.books.some(b => b.id === selectedBook)) {
        bookSelect.value = selectedBook;
    }
}

// Display issued books
function renderIssuedBooks() {
    const tbody = document.getElementById("issuedTableBody");

    const activeLoans = libraryData.loans.filter(
        loan => loan.status === "Issued"
    );

    if (activeLoans.length === 0) {
        tbody.innerHTML = `
            <tr><td colspan="6">No books are currently issued.</td></tr>
        `;
        return;
    }

    tbody.innerHTML = activeLoans.map(loan => {
        const student = findStudent(loan.studentId);
        const book = findBook(loan.bookId);

        return `
            <tr>
                <td>${escapeHTML(loan.id)}</td>
                <td>${escapeHTML(student ? student.name : "Unknown")}</td>
                <td>${escapeHTML(book ? book.name : "Unknown")}</td>
                <td>${formatDate(loan.issueDate)}</td>
                <td>${formatDate(loan.dueDate)}</td>
                <td>${escapeHTML(loan.status)}</td>
            </tr>
        `;
    }).join("");
}

// Display transaction history
function renderHistory() {
    const tbody = document.getElementById("transactionTableBody");

    const history = [...libraryData.history].reverse();

    if (history.length === 0) {
        tbody.innerHTML = `
            <tr><td colspan="6">No transactions recorded yet.</td></tr>
        `;
        return;
    }

    tbody.innerHTML = history.map(record => `
        <tr>
            <td>${escapeHTML(record.loanId || record.id)}</td>
            <td>${escapeHTML(record.studentName)}</td>
            <td>${escapeHTML(record.bookName)}</td>
            <td>${escapeHTML(record.action)}</td>
            <td>${formatDate(record.date)}</td>
            <td>₹${Number(record.fine).toFixed(2)}</td>
        </tr>
    `).join("");
}

// Refresh everything
function renderAll() {
    renderBooks(document.getElementById("searchBook").value);
    renderStudents();
    updateDropdowns();
    renderIssuedBooks();
    renderHistory();
    updateDashboard();
}

// Add book
document.getElementById("bookForm").addEventListener("submit", async function(event) {
    event.preventDefault();

    const name = document.getElementById("newBookName").value.trim();
    const author = document.getElementById("newBookAuthor").value.trim();
    const category = document.getElementById("newBookCategory").value.trim();
    const quantity = Number(document.getElementById("newBookQuantity").value);

    if (!name || !author || !category || !Number.isInteger(quantity) || quantity < 1) {
        showMessage("bookMessage", "Please enter valid book details.", false);
        return;
    }

    if (libraryData.books.some(book => book.name.toLowerCase() === name.toLowerCase())) {
        showMessage("bookMessage", "This book already exists.", false);
        return;
    }

    try {
        await apiRequest("/api/books", "POST", {
            id: generateId("B", libraryData.books),
            name,
            author,
            category,
            quantity
        });

        await loadData();

        this.reset();
        document.getElementById("newBookQuantity").value = 1;

        showMessage("bookMessage", "Book added successfully!");
    } catch (error) {
        showMessage("bookMessage", error.message, false);
    }
});

// Search books
document.getElementById("searchBook").addEventListener("input", function() {
    renderBooks(this.value);
});

// Add student
document.getElementById("studentForm").addEventListener("submit", async function(event) {
    event.preventDefault();

    const id = document.getElementById("newStudentId").value.trim();
    const name = document.getElementById("newStudentName").value.trim();
    const course = document.getElementById("newStudentCourse").value.trim();
    const email = document.getElementById("newStudentEmail").value.trim();

    if (!id || !name || !course) {
        showMessage("studentMessage", "Please enter all required details.", false);
        return;
    }

    try {
        await apiRequest("/api/students", "POST", {
            id,
            name,
            course,
            email
        });

        await loadData();

        this.reset();

        showMessage("studentMessage", "Student registered successfully!");
    } catch (error) {
        showMessage("studentMessage", error.message, false);
    }
});

// Delete books and students
document.addEventListener("click", async function(event) {
    const button = event.target.closest("button[data-action]");

    if (!button) return;

    const id = button.dataset.id;
    const action = button.dataset.action;

    if (!confirm("Are you sure you want to delete this record?")) return;

    try {
        if (action === "delete-book") {
            await apiRequest("/api/books/" + encodeURIComponent(id), "DELETE");
        } else if (action === "delete-student") {
            await apiRequest("/api/students/" + encodeURIComponent(id), "DELETE");
        }

        await loadData();
        alert("Record deleted successfully!");

    } catch (error) {
        alert(error.message);
    }
});

// Issue a book
document.getElementById("issueButton").addEventListener("click", async function() {
    const studentId = document.getElementById("studentSelect").value;
    const bookId = document.getElementById("bookSelect").value;
    const issueDate = document.getElementById("issueDate").value;
    const dueDate = document.getElementById("dueDate").value;

    if (!studentId || !bookId || !issueDate || !dueDate) {
        showMessage("transactionMessage", "Please select all required details.", false);
        return;
    }

    if (dueDate < issueDate) {
        showMessage("transactionMessage", "Due date cannot be before issue date.", false);
        return;
    }

    try {
        await apiRequest("/api/issue", "POST", {
            studentId,
            bookId,
            issueDate,
            dueDate
        });

        await loadData();

        showMessage("transactionMessage", "Book issued successfully!");

    } catch (error) {
        showMessage("transactionMessage", error.message, false);
    }
});

// Return a book
document.getElementById("returnButton").addEventListener("click", async function() {
    const studentId = document.getElementById("studentSelect").value;
    const bookId = document.getElementById("bookSelect").value;

    if (!studentId || !bookId) {
        showMessage("transactionMessage", "Select a student and book to return.", false);
        return;
    }

    try {
        const result = await apiRequest("/api/return", "POST", {
            studentId,
            bookId
        });

        await loadData();

        if (result.fine > 0) {
            showMessage(
                "transactionMessage",
                `Book returned successfully. Late fine: ₹${result.fine}`
            );
        } else {
            showMessage(
                "transactionMessage",
                "Book returned successfully. No fine is applicable."
            );
        }

    } catch (error) {
        showMessage("transactionMessage", error.message, false);
    }
});

// Reset demo data
document.getElementById("resetButton").addEventListener("click", async function() {
    const confirmed = confirm(
        "Are you sure? This will delete all saved library records and restore demo data."
    );

    if (!confirmed) return;

    try {
        await apiRequest("/api/reset", "POST");

        await loadData();

        document.getElementById("bookForm").reset();
        document.getElementById("studentForm").reset();
        document.getElementById("transactionForm").reset();

        document.getElementById("newBookQuantity").value = 1;

        showMessage("bookMessage", "");
        showMessage("studentMessage", "");
        showMessage("transactionMessage", "");

        alert("Library demo data restored successfully!");

    } catch (error) {
        alert(error.message);
    }
});

// Set default dates
function setDefaultDates() {
    const today = getToday();

    const due = new Date();
    due.setDate(due.getDate() + 14);

    const dueDate = [
        due.getFullYear(),
        String(due.getMonth() + 1).padStart(2, "0"),
        String(due.getDate()).padStart(2, "0")
    ].join("-");

    document.getElementById("issueDate").value = today;
    document.getElementById("issueDate").min = today;

    document.getElementById("dueDate").value = dueDate;
    document.getElementById("dueDate").min = today;
}

// Start application
async function startApplication() {
    setDefaultDates();

    try {
        await loadData();
        console.log("LibraX connected to the database successfully!");
    } catch (error) {
        console.error("Database connection failed:", error);
        alert("Could not connect to LibraX database. Please check that Flask is running.");
    }
}

startApplication();