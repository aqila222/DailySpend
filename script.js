
const $ = id => document.getElementById(id);

const SUPABASE_URL = "https://mzxggvaaldpigzfyghtj.supabase.co";
const SUPABASE_ANON_KEY = "sb_publishable_-JEnAWaYXKlrl_6lAVxcww_TSQzw5Qa";

const supabaseClient = window.supabase.createClient(
    SUPABASE_URL,
    SUPABASE_ANON_KEY
);

let currentUser = null;

// AUTH ELEMENTS
const authSection = $("authSection");
const dashboardSection = $("dashboardSection");
const mainNavigation = document.querySelector(".main-navigation");
const authForm = $("authForm");
const authEmail = $("authEmail");
const authPassword = $("authPassword");
const confirmPassword = $("confirmPassword");
const confirmPasswordField = $("confirmPasswordField");
const authSubmit = $("authSubmit");
const authMessage = $("authMessage");
const loginTab = $("loginTab");
const signupTab = $("signupTab");
const userEmail = $("userEmail");
const logoutButton = $("logoutButton");

let authMode = "login";

// GET HTML ELEMENTS

const transactionForm = $("transactionForm");

const descriptionInput = $("description");
const amountInput = $("amount");
const typeInput = $("type");
const categoryInput = $("category");
const dateInput = $("date");

const balanceDisplay = $("balance");
const incomeDisplay = $("income");
const expenseDisplay = $("expense");

const transactionList = $("transactionList");

const searchInput = $("searchInput");
const filterType = $("filterType");
const filterCategory = $("filterCategory");
const filterMonth = $("filterMonth");

const overviewMonth = $("overviewMonth");

const monthlyIncomeDisplay = $("monthlyIncome");
const monthlyExpenseDisplay = $("monthlyExpense");
const monthlyBalanceDisplay = $("monthlyBalance");
const monthlyCountDisplay = $("monthlyCount");

const categoryChart = $("categoryChart");

const budgetForm = $("budgetForm");
const budgetInput = $("budgetInput");

const budgetAmountDisplay = $("budgetAmount");
const budgetSpentDisplay = $("budgetSpent");
const budgetRemainingDisplay = $("budgetRemaining");

const budgetProgress = $("budgetProgress");
const budgetMessage = $("budgetMessage");
const budgetPercent = $("budgetPercent");


// ======================================
// DATA STORAGE
// ======================================

let transactions = [];
let budgets = {};


// ======================================
// HELPER FUNCTIONS
// ======================================

const money = value =>
    `¥${Number(value || 0).toFixed(2)}`;


const monthNow = () => {

    const d = new Date();

    return `${d.getFullYear()}-${String(
        d.getMonth() + 1
    ).padStart(2, "0")}`;

};


const escapeHTML = value => {

    return String(value).replace(/[&<>"']/g, character => {

        return {
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#39;"
        }[character];

    });

};

// ======================================
// SAVE DATA TO SUPABASE
// ======================================

async function saveTransactions() {

    if (!currentUser) return;

    const rows = transactions.map(t => ({
        id: t.id,
        user_id: currentUser.id,
        title: t.description,
        type: t.type,
        category: t.category,
        amount: Number(t.amount),
        transaction_date: t.date
    }));

    if (rows.length === 0) return;

    const { error } = await supabaseClient
        .from("transactions")
        .upsert(rows);

    if (error) {
        console.error("Transaction save error:", error);
        alert("Could not save transactions. Please try again.");
        throw error;
    }
}

async function saveBudgets() {

    if (!currentUser) return;

    const rowsByMonth = new Map();

    Object.entries(budgets).forEach(([month, amount]) => {

        const normalizedMonth = month.slice(0, 7) + "-01";

        rowsByMonth.set(normalizedMonth, {
            user_id: currentUser.id,
            category: "Overall",
            month: normalizedMonth,
            amount: Number(amount)
        });

    });

    const rows = Array.from(rowsByMonth.values());

    if (rows.length === 0) return;

    const { error } = await supabaseClient
        .from("budgets")
        .upsert(rows, {
            onConflict: "user_id,category,month"
        });

    if (error) {
        console.error("Budget save error:", error);
        alert("Could not save budget: " + error.message);
        throw error;
    }
}

// ======================================
// LOAD USER DATA FROM SUPABASE
// ======================================

async function loadUserData() {

    if (!currentUser) return;

    const { data: transactionData, error: transactionError } =
        await supabaseClient
            .from("transactions")
            .select("*")
            .order("transaction_date", { ascending: false });

    if (transactionError) {
        console.error(transactionError);
        alert("Could not load your transactions.");
        return;
    }

    transactions = transactionData.map(t => ({
        id: t.id,
        description: t.title,
        amount: Number(t.amount),
        type: t.type,
        category: t.category,
        date: t.transaction_date
    }));


    const { data: budgetData, error: budgetError } =
        await supabaseClient
            .from("budgets")
            .select("*")
            .eq("category", "Overall");

    if (budgetError) {
        console.error(budgetError);
        alert("Could not load your budgets.");
        return;
    }

   budgets = {};

(budgetData || []).forEach(b => {
    const monthKey = String(b.month).slice(0, 7);
    budgets[monthKey] = Number(b.amount);
});

    refreshDashboard();
}

// ======================================
// AUTHENTICATION
// ======================================

function showAuthMessage(message, isError = false) {
    authMessage.textContent = message;
    authMessage.style.color = isError ? "#b85f79" : "#67436F";
}


function switchAuthMode(mode) {

    authMode = mode;

    const isLogin = mode === "login";

    loginTab.classList.toggle("active", isLogin);
    signupTab.classList.toggle("active", !isLogin);

    confirmPasswordField.hidden = isLogin;

    authSubmit.textContent = isLogin ? "Login" : "Create Account";

    showAuthMessage("");
}


loginTab.addEventListener("click", () => {
    switchAuthMode("login");
});

signupTab.addEventListener("click", () => {
    switchAuthMode("signup");
});


authForm.addEventListener("submit", async event => {

    event.preventDefault();

    const email = authEmail.value.trim();
    const password = authPassword.value;

    authSubmit.disabled = true;
    showAuthMessage("Please wait...");

    try {

        if (authMode === "signup") {

            if (password !== confirmPassword.value) {
                showAuthMessage("Passwords do not match.", true);
                return;
            }

            const { data, error } = await supabaseClient.auth.signUp({
                email,
                password
            });

            if (error) throw error;

            if (data.session) {
                await openDashboard(data.session.user);
            } else {
                showAuthMessage(
                    "Account created! Please check your email to confirm your account."
                );
            }

        } else {

            const { data, error } =
                await supabaseClient.auth.signInWithPassword({
                    email,
                    password
                });

            if (error) throw error;

            await openDashboard(data.user);

        }

    } catch (error) {

        showAuthMessage(error.message, true);

    } finally {

        authSubmit.disabled = false;

    }

});


async function openDashboard(user) {

    currentUser = user;

    authSection.hidden = true;
    dashboardSection.hidden = false;
    mainNavigation.hidden = false;
    

    userEmail.textContent = user.email;

    await loadUserData();
}


logoutButton.addEventListener("click", async () => {

    const { error } = await supabaseClient.auth.signOut();

    if (error) {
        alert(error.message);
        return;
    }

    currentUser = null;
    transactions = [];
    budgets = {};

    dashboardSection.hidden = true;
    authSection.hidden = false;
    mainNavigation.hidden = true;

    authForm.reset();
    switchAuthMode("login");

});


async function initializeAuthentication() {

    const { data, error } = await supabaseClient.auth.getSession();

    if (error) {
        showAuthMessage(error.message, true);
        return;
    }

    if (data.session) {
        await openDashboard(data.session.user);
    } else {
        authSection.hidden = false;
        dashboardSection.hidden = true;
        mainNavigation.hidden = true;
    }
}

// ======================================
// UPDATE DASHBOARD SUMMARY
// ======================================

function updateDashboard() {

    const income = transactions
        .filter(t => t.type === "income")
        .reduce((sum, t) => sum + Number(t.amount), 0);


    const expense = transactions
        .filter(t => t.type === "expense")
        .reduce((sum, t) => sum + Number(t.amount), 0);


    incomeDisplay.textContent = money(income);

    expenseDisplay.textContent = money(expense);

    balanceDisplay.textContent = money(income - expense);

}


// ======================================
// MONTHLY OVERVIEW
// ======================================

function updateMonthlyOverview() {

    const month = overviewMonth.value;

    const list = transactions.filter(t =>
        t.date.startsWith(month)
    );


    const income = list
        .filter(t => t.type === "income")
        .reduce((sum, t) => sum + Number(t.amount), 0);


    const expense = list
        .filter(t => t.type === "expense")
        .reduce((sum, t) => sum + Number(t.amount), 0);


    monthlyIncomeDisplay.textContent = money(income);

    monthlyExpenseDisplay.textContent = money(expense);

    monthlyBalanceDisplay.textContent = money(income - expense);

    monthlyCountDisplay.textContent = list.length;

}


// ======================================
// MONTHLY REPORT
// ======================================

function updateMonthlyReport() {

    const month = reportMonth.value;

    const list = transactions.filter(t =>
        t.date.startsWith(month)
    );

    const income = list
        .filter(t => t.type === "income")
        .reduce((sum, t) => sum + Number(t.amount), 0);

    const expense = list
        .filter(t => t.type === "expense")
        .reduce((sum, t) => sum + Number(t.amount), 0);

    reportIncome.textContent = money(income);
    reportExpenses.textContent = money(expense);
    reportBalance.textContent = money(income - expense);
}

const reportMonth = document.getElementById("reportMonth");

reportMonth.value = new Date().toISOString().slice(0, 7);

reportMonth.addEventListener("change", updateMonthlyReport);


// ======================================
// YEARLY FINANCIAL OVERVIEW
// ======================================

const reportYear = document.getElementById("reportYear");

const yearIncome = document.getElementById("yearIncome");
const yearExpenses = document.getElementById("yearExpenses");
const yearBalance = document.getElementById("yearBalance");
const yearCount = document.getElementById("yearCount");

const yearChart = document.getElementById("yearChart");
const bestMonth = document.getElementById("bestMonth");
const worstMonth = document.getElementById("worstMonth");
const yearBreakdown = document.getElementById("yearBreakdown");

const monthNames = [
    "January", "February", "March", "April",
    "May", "June", "July", "August",
    "September", "October", "November", "December"
];

// Populate year selector
function initializeYearSelector() {

    const currentYear = new Date().getFullYear();

    const transactionYears = transactions
        .map(t => Number(String(t.date).slice(0, 4)))
        .filter(year => Number.isFinite(year) && year > 0);

    const minYear = Math.min(
        currentYear - 5,
        ...transactionYears
    );

    const maxYear = Math.max(
        currentYear,
        ...transactionYears
    );

    reportYear.innerHTML = "";

    for (let year = maxYear; year >= minYear; year--) {

        const option = document.createElement("option");

        option.value = year;
        option.textContent = year;

        reportYear.appendChild(option);
    }

    reportYear.value = currentYear;
}


// Update yearly report
function updateYearlyReport() {

    const selectedYear = reportYear.value;
    if (!selectedYear) return;

    const yearlyTransactions = transactions.filter(t =>
        String(t.date).startsWith(`${selectedYear}-`)
    );

    const monthlyData = monthNames.map((month, index) => {
        const monthNumber = String(index + 1).padStart(2, "0");
        const monthKey = `${selectedYear}-${monthNumber}`;

        const list = yearlyTransactions.filter(t =>
            String(t.date).startsWith(monthKey)
        );

        const income = list
            .filter(t => t.type === "income")
            .reduce((sum, t) => sum + Number(t.amount), 0);

        const expense = list
            .filter(t => t.type === "expense")
            .reduce((sum, t) => sum + Number(t.amount), 0);

        return {
            month,
            income,
            expense,
            balance: income - expense,
            count: list.length
        };
    });

    // Annual summary
    const totalIncome = monthlyData.reduce(
        (sum, month) => sum + month.income, 0
    );

    const totalExpenses = monthlyData.reduce(
        (sum, month) => sum + month.expense, 0
    );

    yearIncome.textContent = money(totalIncome);
    yearExpenses.textContent = money(totalExpenses);
    yearBalance.textContent = money(totalIncome - totalExpenses);
    yearCount.textContent = yearlyTransactions.length;

    // Line chart
    const chartWidth = 720;
    const chartHeight = 300;
    const padding = 45;

    const maxValue = Math.max(
        1,
        ...monthlyData.flatMap(month => [
            month.income,
            month.expense
        ])
    );

    const x = index =>
        padding + (index / 11) * (chartWidth - padding * 2);

    const y = value =>
        chartHeight - padding -
        (value / maxValue) * (chartHeight - padding * 2);

    const makeLine = key =>
        monthlyData.map((month, index) =>
            `${index === 0 ? "M" : "L"} ${x(index)} ${y(month[key])}`
        ).join(" ");

    yearChart.innerHTML = `
        <svg viewBox="0 0 ${chartWidth} ${chartHeight}"
             class="year-line-svg">

            ${monthlyData.map((month, index) => `
                <text x="${x(index)}" y="${chartHeight - 12}"
                      text-anchor="middle">
                    ${month.month.slice(0, 3)}
                </text>
            `).join("")}

            <path d="${makeLine("income")}" class="income-line"/>
            <path d="${makeLine("expense")}" class="expense-line"/>

            ${monthlyData.map((month, index) => `
                <circle cx="${x(index)}" cy="${y(month.income)}"
                        r="4" class="income-point"/>
                <circle cx="${x(index)}" cy="${y(month.expense)}"
                        r="4" class="expense-point"/>
            `).join("")}
        </svg>
    `;

    // Best and worst month
    const activeMonths = monthlyData.filter(month => month.count > 0);

    if (activeMonths.length > 0) {
        const best = activeMonths.reduce((a, b) =>
            b.balance > a.balance ? b : a
        );

        const worst = activeMonths.reduce((a, b) =>
            b.balance < a.balance ? b : a
        );

        bestMonth.textContent =
            `${best.month} (${money(best.balance)})`;

        worstMonth.textContent =
            `${worst.month} (${money(worst.balance)})`;

    } else {
        bestMonth.textContent = "No data yet";
        worstMonth.textContent = "No data yet";
    }

    // Monthly breakdown
    yearBreakdown.innerHTML = monthlyData.map(month => `
        <tr>
            <td>${month.month}</td>
            <td>${money(month.income)}</td>
            <td>${money(month.expense)}</td>
            <td>${money(month.balance)}</td>
        </tr>
    `).join("");
}


initializeYearSelector();

reportYear.addEventListener("change", updateYearlyReport);

updateYearlyReport();


// ======================================
// DISPLAY TRANSACTIONS
// ======================================

function displayTransactions() {

    const search = searchInput.value.trim().toLowerCase();

    const type = filterType.value;

    const category = filterCategory.value;

    const month = filterMonth.value;


    const list = transactions
        .map((transaction, index) => ({
            transaction,
            index
        }))

        .filter(({ transaction: t }) => {

            return (

                String(t.description)
                    .toLowerCase()
                    .includes(search)

                &&

                (type === "all" || t.type === type)

                &&

                (category === "all" || t.category === category)

                &&

                (!month || t.date.startsWith(month))

            );

        })

        .sort((a, b) =>
            b.transaction.date.localeCompare(a.transaction.date)
        );


    transactionList.innerHTML = "";


    if (list.length === 0) {

        transactionList.innerHTML = `
            <p class="empty-state">
                No transactions found.
                Add your first little money note ♡
            </p>
        `;

        return;

    }


    list.forEach(({ transaction: t, index }) => {

        const item = document.createElement("article");

        item.className = "transaction-item";


        const sign =
            t.type === "income" ? "+" : "−";


        item.innerHTML = `

            <div class="transaction-main">

                <p class="transaction-title">
                    ${escapeHTML(t.description)}
                </p>

                <p class="transaction-meta">

                    Category: ${escapeHTML(t.category)}

                    ·

                    ${escapeHTML(t.type)}

                    ·

                    ${escapeHTML(t.date)}

                </p>

            </div>


            <div class="transaction-amount ${t.type}">

                ${sign}${money(t.amount)}

            </div>


            <div class="transaction-actions">

                <button
                    type="button"
                    class="edit-btn"
                    data-action="edit"
                    data-index="${index}"
                >
                    ✎ Edit
                </button>


                <button
                    type="button"
                    class="delete-btn"
                    data-action="delete"
                    data-index="${index}"
                >
                    ▤ Delete
                </button>

            </div>

        `;


        transactionList.appendChild(item);

    });

}


// ======================================
// SPENDING ANALYSIS
// ======================================

function updateCategoryAnalysis() {

    const month = overviewMonth.value;


    const categories = [

        "Food",
        "Transport",
        "Shopping",
        "Education",
        "Entertainment",
        "Other"

    ];


    const totals = Object.fromEntries(

        categories.map(category => [category, 0])

    );


    transactions.forEach(t => {

        if (

            t.type === "expense"

            &&

            t.date.startsWith(month)

            &&

            totals[t.category] !== undefined

        ) {

            totals[t.category] += Number(t.amount);

        }

    });


    const total = Object.values(totals)
        .reduce((sum, amount) => sum + amount, 0);


    categoryChart.innerHTML = "";


    if (total === 0) {

        categoryChart.innerHTML = `
            <p class="empty-state">
                No expense data available for this month.
            </p>
        `;

        return;

    }


    categories.forEach(category => {

        const amount = totals[category];


        if (amount === 0) return;


        const percentage = amount / total * 100;


        const row = document.createElement("div");

        row.className = "category-item";


        row.innerHTML = `

            <div class="category-info">

                <span>${category}</span>

                <span>
                    ${money(amount)}
                    ·
                    ${percentage.toFixed(1)}%
                </span>

            </div>


            <div class="progress-bar">

                <div
                    class="progress-fill"
                    style="width: ${percentage}%"
                ></div>

            </div>

        `;


        categoryChart.appendChild(row);

    });

}


// ======================================
// MONTHLY BUDGET TRACKER
// ======================================

function updateBudgetTracker() {

    const month = overviewMonth.value;


    const budget = Number(budgets[month]) || 0;


    const spent = transactions

        .filter(t =>

            t.type === "expense"

            &&

            t.date.startsWith(month)

        )

        .reduce((sum, t) => sum + Number(t.amount), 0);


    const remaining = budget - spent;


    const percentage =
        budget > 0 ? spent / budget * 100 : 0;


    budgetAmountDisplay.textContent = money(budget);

    budgetSpentDisplay.textContent = money(spent);

    budgetRemainingDisplay.textContent = money(remaining);


    budgetProgress.style.width =
        `${Math.min(percentage, 100)}%`;


    budgetPercent.textContent =
        `${percentage.toFixed(1)}%`;


    if (budget === 0) {

        budgetMessage.textContent =
            "Set your monthly budget to get started.";

    }

    else if (remaining < 0) {

        budgetMessage.textContent =
            `You exceeded your budget by ${money(Math.abs(remaining))}.`;

    }

    else {

        budgetMessage.textContent =
            `${percentage.toFixed(1)}% of your budget has been used.`;

    }


    budgetProgress.style.background =

        remaining < 0

            ? "linear-gradient(90deg, #e8bfcb, #b85f79)"

            : "linear-gradient(90deg, #d6b4e1, #a77db9)";

}


// ======================================
// REFRESH ALL DASHBOARD SECTIONS
// ======================================

function refreshDashboard() {

    updateDashboard();

    updateMonthlyOverview();

    updateCategoryAnalysis();

    updateBudgetTracker();

    displayTransactions();

    updateMonthlyReport();

    initializeYearSelector();
    updateYearlyReport();

}


// ======================================
// ADD TRANSACTION
// ======================================

transactionForm.addEventListener("submit", async event => {

    event.preventDefault();

    const description = descriptionInput.value.trim();
    const amount = Number(amountInput.value);
    const date = dateInput.value;

    if (
        !description ||
        !Number.isFinite(amount) ||
        amount <= 0 ||
        !date
    ) {
        alert("Please enter valid transaction details.");
        return;
    }

    const newTransaction = {
        id: crypto.randomUUID(),
        description: description,
        amount: amount,
        type: typeInput.value,
        category: categoryInput.value,
        date: date
    };

    transactions.push(newTransaction);

    try {
        await saveTransactions();
        refreshDashboard();

        // Reset form
        transactionForm.reset();

        // Reset Type to Income
        typeInput.value = "income";
        typeInput.dispatchEvent(
            new Event("change", { bubbles: true })
        );

        // Reset date to today
        dateInput.value = new Date().toISOString().slice(0, 10);
        dateInput.dispatchEvent(
            new Event("change", { bubbles: true })
        );

    } catch (error) {
        transactions.pop();
        refreshDashboard();
    }

}); 


// ======================================
// CUSTOM MODAL - EDIT & DELETE
// ======================================

// Create modal container
const modalContainer = document.createElement("div");
modalContainer.id = "customModal";
modalContainer.className = "modal-overlay";

document.body.appendChild(modalContainer);


// Show modal
function showModal(content) {
    modalContainer.innerHTML = content;
    modalContainer.classList.add("active");
}


// Close modal
function closeModal() {
    modalContainer.classList.remove("active");
    modalContainer.innerHTML = "";
}


// Close when clicking outside
modalContainer.addEventListener("click", event => {
    if (event.target === modalContainer) {
        closeModal();
    }
});


// ======================================
// EDIT AND DELETE TRANSACTIONS
// ======================================

transactionList.addEventListener("click", event => {

    const button = event.target.closest("button[data-action]");

    if (!button) return;

    const index = Number(button.dataset.index);

    if (!Number.isInteger(index) || !transactions[index]) {
        return;
    }

    const t = transactions[index];

    // DELETE MODAL
    if (button.dataset.action === "delete") {

        showModal(`
            <div class="modal-card">

                <div class="modal-icon">♡</div>

                <h2>Delete Transaction?</h2>

                <p class="modal-description">
                    Are you sure you want to delete
                    <strong>${escapeHTML(t.description)}</strong>?
                    This action cannot be undone.
                </p>

                <div class="modal-actions">

                    <button
                        type="button"
                        class="modal-cancel"
                        id="cancelModal"
                    >
                        Cancel
                    </button>

                    <button
                        type="button"
                        class="modal-delete"
                        id="confirmDelete"
                    >
                        Delete
                    </button>

                </div>

            </div>
        `);

        $("cancelModal").addEventListener("click", closeModal);

        $("confirmDelete").addEventListener("click", async () => {

    const transactionId = transactions[index].id;
        

    const { error } = await supabaseClient
        .from("transactions")
        .delete()
        .eq("id", transactionId);

    if (error) {

        alert("Could not delete transaction: " + error.message);

        return;

    }

    transactions.splice(index, 1);

    refreshDashboard();

    closeModal();

});
    }


    // EDIT MODAL
    if (button.dataset.action === "edit") {

        showModal(`
            <div class="modal-card edit-modal">

                <button
                    type="button"
                    class="modal-close"
                    id="closeEditModal"
                >×</button>

                <div class="modal-icon">✎</div>

                <h2>Edit Transaction</h2>

                <p class="modal-description">
                    Update your transaction details.
                </p>

                <form id="editTransactionForm">

                    <label for="editDescription">
                        Description
                    </label>

                    <input
                        type="text"
                        id="editDescription"
                        value="${escapeHTML(t.description)}"
                        required
                    >

                    <label for="editAmount">
                        Amount (¥)
                    </label>

                    <input
                        type="number"
                        id="editAmount"
                        value="${Number(t.amount)}"
                        min="100"
                        step="100"
                        required
                    >

                    <label for="editType">
                        Transaction Type
                    </label>

                    <select id="editType">
                        <option value="income" ${t.type === "income" ? "selected" : ""}>
                            Income
                        </option>
                        <option value="expense" ${t.type === "expense" ? "selected" : ""}>
                            Expense
                        </option>
                    </select>

                    <label for="editCategory">
                        Category
                    </label>

                    <select id="editCategory">
                        ${[
                            "Food",
                            "Transport",
                            "Shopping",
                            "Education",
                            "Entertainment",
                            "Other"
                        ].map(category => `
                            <option
                                value="${category}"
                                ${t.category === category ? "selected" : ""}
                            >
                                ${category}
                            </option>
                        `).join("")}
                    </select>

                    <label for="editDate">
                        Date
                    </label>

                    <input
                        type="date"
                        id="editDate"
                        value="${escapeHTML(t.date)}"
                        required
                    >

                    <div class="modal-actions">

                        <button
                            type="button"
                            class="modal-cancel"
                            id="cancelEdit"
                        >
                            Cancel
                        </button>

                        <button
                            type="submit"
                            class="modal-save"
                        >
                            Save Changes
                        </button>

                    </div>

                </form>

            </div>
        `);

         // Initialize custom calendar inside Edit Modal
        initializeCalendarInputs();
        initializeCustomSelects();
        initializeAmountControls();

        $("closeEditModal").addEventListener("click", closeModal);
        $("cancelEdit").addEventListener("click", closeModal);

$("editTransactionForm").addEventListener("submit", async event => {

    event.preventDefault();

    const description = $("editDescription").value.trim();
    const amount = Number($("editAmount").value);
    const type = $("editType").value;
    const category = $("editCategory").value;
    const date = $("editDate").value;

    if (
        !description ||
        !Number.isFinite(amount) ||
        amount <= 0 ||
        !date
    ) {
        alert("Please enter valid transaction details.");
        return;
    }

    const originalTransaction = { ...transactions[index] };

    transactions[index] = {
        ...originalTransaction,
        description,
        amount,
        type,
        category,
        date
    };

    try {

        await saveTransactions();

        refreshDashboard();

        closeModal();

    } catch (error) {

        transactions[index] = originalTransaction;

        alert("Could not update transaction: " + error.message);

        refreshDashboard();

    }

});
    }
});


// ======================================
// SEARCH AND FILTER
// ======================================

searchInput.addEventListener(
    "input",
    displayTransactions
);


filterType.addEventListener(
    "change",
    displayTransactions
);


filterCategory.addEventListener(
    "change",
    displayTransactions
);


filterMonth.addEventListener(
    "change",
    displayTransactions
);


// ======================================
// MONTH SELECTOR
// ======================================

overviewMonth.addEventListener("change", () => {

    updateMonthlyOverview();

    updateCategoryAnalysis();

    updateBudgetTracker();

});


// ======================================
// SET MONTHLY BUDGET
// ======================================

budgetForm.addEventListener("submit", async event => {

    event.preventDefault();

    const value = Number(budgetInput.value);

    if (
        !Number.isFinite(value) ||
        value <= 0
    ) {
        alert("Please enter a valid budget amount.");
        return;
    }

    const month = overviewMonth.value;
    const previousBudget = budgets[month];

    budgets[month] = value;

    try {

        await saveBudgets();

        updateBudgetTracker();

        budgetForm.reset();

    } catch (error) {

        if (previousBudget === undefined) {
            delete budgets[month];
        } else {
            budgets[month] = previousBudget;
        }

        alert("Could not save budget: " + error.message);

        updateBudgetTracker();

    }

});


// ======================================
// INITIALIZE WEBSITE
// ======================================

overviewMonth.value = monthNow();


dateInput.value =
    new Date().toISOString().slice(0, 10);


/* ======================================
   DAILYSPEND CUSTOM CALENDAR
====================================== */

let activeCalendar = null;

const calendarOverlay = document.createElement("div");
calendarOverlay.className = "calendar-overlay";
calendarOverlay.id = "calendarOverlay";
document.body.appendChild(calendarOverlay);


// Format display date
function formatCalendarValue(value, mode) {
    if (!value) {
        return mode === "month" ? "Select month" : "Select date";
    }

    const parts = value.split("-").map(Number);

    if (mode === "month") {
        return new Date(parts[0], parts[1] - 1, 1)
            .toLocaleDateString("en-US", {
                month: "long",
                year: "numeric"
            });
    }

    return new Date(parts[0], parts[1] - 1, parts[2])
        .toLocaleDateString("en-US", {
            month: "long",
            day: "numeric",
            year: "numeric"
        });
}


// Initialize all date and month inputs
function initializeCalendarInputs() {

    const inputs = document.querySelectorAll(
        'input[type="date"], input[type="month"]'
    );

    inputs.forEach(nativeInput => {

        if (nativeInput.dataset.customCalendar === "true") {
            return;
        }

        const mode = nativeInput.type === "month" ? "month" : "date";

        nativeInput.dataset.customCalendar = "true";

        const wrapper = document.createElement("div");
        wrapper.className = "calendar-field";

        const displayInput = document.createElement("input");
        displayInput.type = "text";
        displayInput.className = "calendar-display";
        displayInput.readOnly = true;
        displayInput.placeholder =
            mode === "month" ? "Select month" : "Select date";

        displayInput.value = formatCalendarValue(
            nativeInput.value,
            mode
        );

        displayInput.addEventListener("click", () => {
            openCustomCalendar(nativeInput, displayInput, mode);
        });

        nativeInput.parentNode.insertBefore(wrapper, nativeInput);

        wrapper.appendChild(displayInput);
        wrapper.appendChild(nativeInput);

        nativeInput.classList.add("calendar-original");

        nativeInput.addEventListener("change", () => {
            displayInput.value = formatCalendarValue(
                nativeInput.value,
                mode
            );
        });

    });
}


// Open custom calendar
function openCustomCalendar(nativeInput, displayInput, mode) {

    activeCalendar = {
        nativeInput,
        displayInput,
        mode
    };

    let year;
    let month;

    if (nativeInput.value) {
        const parts = nativeInput.value.split("-").map(Number);
        year = parts[0];
        month = parts[1] - 1;
    } else {
        const today = new Date();
        year = today.getFullYear();
        month = today.getMonth();
    }

    renderCustomCalendar(year, month);
    calendarOverlay.classList.add("active");
}


// Render calendar
function renderCustomCalendar(year, month) {

    const { mode, nativeInput } = activeCalendar;

    const monthName = new Date(year, month, 1)
        .toLocaleDateString("en-US", { month: "long" });

    let content = `
        <div class="calendar-card">

            <button class="calendar-close" type="button">×</button>

            <div class="calendar-heading">
                <p>DailySpend Calendar ♡</p>
                <h2>${mode === "month" ? "Choose a Month" : "Choose a Date"}</h2>
            </div>

            <div class="calendar-navigation">

                <button type="button" id="calendarPrev">‹</button>

                <strong>${mode === "month" ? year : `${monthName} ${year}`}</strong>

                <button type="button" id="calendarNext">›</button>

            </div>
    `;


    if (mode === "month") {

        const months = [
            "Jan", "Feb", "Mar", "Apr",
            "May", "Jun", "Jul", "Aug",
            "Sep", "Oct", "Nov", "Dec"
        ];

        content += `<div class="calendar-month-grid">`;

        months.forEach((name, index) => {

            const selected =
                nativeInput.value ===
                `${year}-${String(index + 1).padStart(2, "0")}`;

            content += `
                <button
                    type="button"
                    class="calendar-month ${selected ? "selected" : ""}"
                    data-month="${index}"
                >
                    ${name}
                </button>
            `;

        });

        content += `</div>`;

    } else {

        const weekdays = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

        content += `<div class="calendar-grid">`;

        weekdays.forEach(day => {
            content += `<span class="calendar-weekday">${day}</span>`;
        });

        const firstDay = new Date(year, month, 1).getDay();
        const daysInMonth = new Date(year, month + 1, 0).getDate();

        for (let i = 0; i < firstDay; i++) {
            content += `<span class="calendar-empty"></span>`;
        }

        for (let day = 1; day <= daysInMonth; day++) {

            const value =
                `${year}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;

            const selected = nativeInput.value === value;

            const today = new Date();
            const isToday =
                today.getFullYear() === year &&
                today.getMonth() === month &&
                today.getDate() === day;

            content += `
                <button
                    type="button"
                    class="calendar-day
                        ${selected ? "selected" : ""}
                        ${isToday ? "today" : ""}"
                    data-date="${value}"
                >
                    ${day}
                </button>
            `;

        }

        content += `</div>`;

    }

    content += `
            <div class="calendar-footer">
                <button type="button" id="calendarToday">
                    ${mode === "month" ? "This month" : "Today"}
                </button>

                <button type="button" id="calendarClear">
                    Clear
                </button>
            </div>

        </div>
    `;

    calendarOverlay.innerHTML = content;


    // Close calendar
    calendarOverlay.querySelector(".calendar-close")
        .addEventListener("click", closeCustomCalendar);


    // Previous and next
    document.getElementById("calendarPrev")
        .addEventListener("click", () => {

            if (mode === "month") {
                renderCustomCalendar(year - 1, month);
            } else {
                const previous = new Date(year, month - 1, 1);
                renderCustomCalendar(
                    previous.getFullYear(),
                    previous.getMonth()
                );
            }

        });


    document.getElementById("calendarNext")
        .addEventListener("click", () => {

            if (mode === "month") {
                renderCustomCalendar(year + 1, month);
            } else {
                const next = new Date(year, month + 1, 1);
                renderCustomCalendar(
                    next.getFullYear(),
                    next.getMonth()
                );
            }

        });


    // Select date
    calendarOverlay.querySelectorAll("[data-date]")
        .forEach(button => {

            button.addEventListener("click", () => {
                selectCalendarValue(button.dataset.date);
            });

        });


    // Select month
    calendarOverlay.querySelectorAll("[data-month]")
        .forEach(button => {

            button.addEventListener("click", () => {

                const value =
                    `${year}-${String(Number(button.dataset.month) + 1).padStart(2, "0")}`;

                selectCalendarValue(value);

            });

        });


    // Today / This month
    document.getElementById("calendarToday")
        .addEventListener("click", () => {

            const today = new Date();

            const value = mode === "month"
                ? `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}`
                : `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;

            selectCalendarValue(value);

        });


    // Clear
    document.getElementById("calendarClear")
        .addEventListener("click", () => {
            selectCalendarValue("");
        });

}


// Select a date or month
function selectCalendarValue(value) {

    const { nativeInput, displayInput } = activeCalendar;

    nativeInput.value = value;

    displayInput.value = formatCalendarValue(
        value,
        activeCalendar.mode
    );

    nativeInput.dispatchEvent(
        new Event("change", { bubbles: true })
    );

    closeCustomCalendar();
}


// Close calendar
function closeCustomCalendar() {
    calendarOverlay.classList.remove("active");
    calendarOverlay.innerHTML = "";
    activeCalendar = null;
}


// Close by clicking outside
calendarOverlay.addEventListener("click", event => {
    if (event.target === calendarOverlay) {
        closeCustomCalendar();
    }
});


// Close with Escape
document.addEventListener("keydown", event => {
    if (event.key === "Escape" && activeCalendar) {
        closeCustomCalendar();
    }
});


// Initialize existing calendar fields
initializeCalendarInputs();


/* ======================================
   DAILYSPEND CUSTOM DROPDOWN
====================================== */

function initializeCustomSelects() {

    document.querySelectorAll("select").forEach(select => {

        if (select.dataset.customSelect === "true") return;

        select.dataset.customSelect = "true";

        const wrapper = document.createElement("div");
        wrapper.className = "custom-select";

        const trigger = document.createElement("button");
        trigger.type = "button";
        trigger.className = "custom-select-trigger";

        const menu = document.createElement("div");
        menu.className = "custom-select-menu";

        select.parentNode.insertBefore(wrapper, select);

        wrapper.appendChild(select);
        wrapper.appendChild(trigger);
        wrapper.appendChild(menu);

        select.classList.add("native-select-hidden");

        function updateSelection() {
            const option = select.options[select.selectedIndex];
            trigger.innerHTML = `
                <span>${escapeHTML(option.textContent)}</span>
                <span class="select-chevron">⌄</span>
            `;

            menu.querySelectorAll(".custom-option").forEach(item => {
                item.classList.toggle(
                    "selected",
                    item.dataset.value === select.value
                );
            });
        }

        function buildOptions() {
            menu.innerHTML = "";

            Array.from(select.options).forEach(option => {

                const item = document.createElement("button");
                item.type = "button";
                item.className = "custom-option";
                item.dataset.value = option.value;
                item.textContent = option.textContent;

                item.addEventListener("click", () => {
                    select.value = option.value;
                    select.dispatchEvent(
                        new Event("change", { bubbles: true })
                    );

                    updateSelection();
                    wrapper.classList.remove("open");
                });

                menu.appendChild(item);
            });

            updateSelection();
        }

        trigger.addEventListener("click", () => {

            document.querySelectorAll(".custom-select.open")
                .forEach(other => {
                    if (other !== wrapper) {
                        other.classList.remove("open");
                    }
                });

            wrapper.classList.toggle("open");
        });

        select.addEventListener("change", updateSelection);

        buildOptions();
    });
}


// Close dropdown when clicking outside
document.addEventListener("click", event => {

    if (!event.target.closest(".custom-select")) {
        document.querySelectorAll(".custom-select.open")
            .forEach(item => item.classList.remove("open"));
    }

});


// ======================================
// CUSTOM AMOUNT CONTROL
// ======================================

function initializeAmountControls() {

    const amountInputs = document.querySelectorAll(
        '#amount, #editAmount'
    );

    amountInputs.forEach(input => {

        if (input.dataset.customAmount === "true") return;

        input.dataset.customAmount = "true";
        input.step = "any";
        input.min = "0.01";

        const wrapper = document.createElement("div");
        wrapper.className = "amount-control";

        const decrease = document.createElement("button");
        decrease.type = "button";
        decrease.className = "amount-step";
        decrease.textContent = "−";
        decrease.setAttribute("aria-label", "Decrease by 100");

        const increase = document.createElement("button");
        increase.type = "button";
        increase.className = "amount-step";
        increase.textContent = "+";
        increase.setAttribute("aria-label", "Increase by 100");

        input.parentNode.insertBefore(wrapper, input);
        wrapper.appendChild(input);
        wrapper.appendChild(decrease);
        wrapper.appendChild(increase);

        function changeAmount(amount) {
            const current = Number(input.value) || 0;
            input.value = Math.max(0, current + amount).toString();
            input.dispatchEvent(
                new Event("input", { bubbles: true })
            );
            input.dispatchEvent(
                new Event("change", { bubbles: true })
            );
        }

        decrease.addEventListener("click", () => changeAmount(-100));
        increase.addEventListener("click", () => changeAmount(100));

    });
}



initializeCustomSelects();
initializeAmountControls();

// ======================================
// MONTHLY REPORT NAVIGATION
// ======================================

const dashboardNav = document.getElementById("dashboardNav");
const monthlyReportNav = document.getElementById("monthlyReportNav");
const monthlyReportSection = document.getElementById("monthlyReportSection");

if (
    dashboardNav &&
    monthlyReportNav &&
    dashboardSection &&
    monthlyReportSection
) {
    dashboardNav.addEventListener("click", () => {
        dashboardSection.style.display = "";
        monthlyReportSection.style.display = "none";

        dashboardNav.classList.add("active");
        monthlyReportNav.classList.remove("active");
    });

    monthlyReportNav.addEventListener("click", () => {
        dashboardSection.style.display = "none";
        monthlyReportSection.style.display = "block";

        monthlyReportNav.classList.add("active");
        dashboardNav.classList.remove("active");
    });
}

// ======================================
// START APPLICATION
// ======================================

initializeAuthentication();