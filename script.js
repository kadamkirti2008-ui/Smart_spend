
"use strict";

/* YOUR SUPABASE DETAILS */
const SUPABASE_URL = "https://jhhixgicaahkzxnenhxy.supabase.co";
const SUPABASE_KEY = "sb_publishable_0-6gL-1Dh2HEU5hKDUIdWg_jZB7Kn_R";

/* CONNECT TO SUPABASE SAFELY */
let db = null;

if (window.supabase && window.supabase.createClient) {
  db = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);
}

/* APP DATA */
let currentUser = null;
let profile = {};
let entries = [];

const $ = id => document.getElementById(id);

const pageIds = [
  "homePage", "expensePage", "budgetPage",
  "incomePage", "reportPage", "historyPage"
];

function today() {
  const d = new Date();
  return [
    d.getFullYear(),
    String(d.getMonth() + 1).padStart(2, "0"),
    String(d.getDate()).padStart(2, "0")
  ].join("-");
}

function monthNow() {
  return today().slice(0, 7);
}

function money(value) {
  return "₹" + Number(value || 0).toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  });
}

function message(id, text, success = false) {
  const el = $(id);
  el.textContent = text;
  el.style.color = success ? "#16845f" : "#c34d5b";
}

function showScreen(id) {
  ["welcomePage", "authPage", "appPage"].forEach(page => {
    $(page).classList.add("hidden");
  });
  $(id).classList.remove("hidden");
  $("logoutBtn").classList.toggle("hidden", id !== "appPage");
}

/* GET STARTED AND LOGIN/SIGNUP NAVIGATION */
function showSignup() {
  showScreen("authPage");
  $("signupForm").classList.remove("hidden");
  $("loginForm").classList.add("hidden");
  $("authTitle").textContent = "Create account";
  $("authDescription").textContent = "Start managing your money.";
  $("switchText").textContent = "Already have an account?";
  $("switchBtn").textContent = "Log in";
  message("authMessage", "");
}

function showLogin() {
  showScreen("authPage");
  $("signupForm").classList.add("hidden");
  $("loginForm").classList.remove("hidden");
  $("authTitle").textContent = "Welcome back";
  $("authDescription").textContent = "Log in to your SmartSpend account.";
  $("switchText").textContent = "Don't have an account?";
  $("switchBtn").textContent = "Sign up";
  message("authMessage", "");
}

/* THESE BUTTONS WORK INDEPENDENTLY OF DATABASE CONNECTION */
$("getStartedBtn").addEventListener("click", showSignup);
$("backBtn").addEventListener("click", () => showScreen("welcomePage"));
$("switchBtn").addEventListener("click", () => {
  if ($("signupForm").classList.contains("hidden")) {
    showSignup();
  } else {
    showLogin();
  }
});

/* ACCOUNT TYPE LABEL */
$("accountType").addEventListener("change", () => {
  $("incomeLabel").textContent =
    $("accountType").value === "student"
      ? "Monthly pocket money (₹)"
      : "Monthly income (₹)";
});

/* PAGE NAVIGATION */
function openPage(id) {
  if (!pageIds.includes(id)) return;

  pageIds.forEach(page => {
    $(page).classList.toggle("hidden", page !== id);
  });

  document.querySelectorAll(".nav").forEach(button => {
    button.classList.toggle("active", button.dataset.open === id);
  });

  if (id === "reportPage") renderReport();
  if (id === "historyPage") renderHistory();

  window.scrollTo(0, 0);
}

document.querySelectorAll("[data-open]").forEach(button => {
  button.addEventListener("click", () => {
    openPage(button.dataset.open);
  });
});

/* DATABASE CHECK */
function checkDatabase() {
  if (!db) {
    throw new Error(
      "Supabase library did not load. Check your internet connection and reload the page."
    );
  }

  if (SUPABASE_KEY === "PASTE_YOUR_PUBLISHABLE_KEY_HERE") {
    throw new Error("Please paste your Supabase publishable key in script.js.");
  }
}

/* SIGN UP */
$("signupForm").addEventListener("submit", async event => {
  event.preventDefault();

  try {
    checkDatabase();

    const name = $("fullName").value.trim();
    const email = $("signupEmail").value.trim();
    const password = $("signupPassword").value;
    const accountType = $("accountType").value;
    const monthlyIncome = Number($("monthlyIncome").value);

    if (!name || !email || password.length < 6 ||
        !Number.isFinite(monthlyIncome) || monthlyIncome < 0) {
      throw new Error("Please enter valid account details.");
    }

    const button = $("signupForm").querySelector("button[type=submit]");
    button.disabled = true;
    button.textContent = "Creating account...";

    const { data, error } = await db.auth.signUp({
      email,
      password,
      options: {
        data: {
          full_name: name,
          account_type: accountType,
          monthly_income: monthlyIncome
        }
      }
    });

    button.disabled = false;
    button.textContent = "Create Account";

    if (error) throw error;

    if (data.session) {
      currentUser = data.user;
      profile = data.user.user_metadata || {};
      await enterApp();
    } else {
      message(
        "authMessage",
        "Account created! Verify your email if requested, then log in.",
        true
      );
      $("signupForm").reset();
    }
  } catch (error) {
    message("authMessage", error.message);
    const button = $("signupForm").querySelector("button[type=submit]");
    button.disabled = false;
    button.textContent = "Create Account";
  }
});

/* LOGIN */
$("loginForm").addEventListener("submit", async event => {
  event.preventDefault();

  try {
    checkDatabase();

    const button = $("loginForm").querySelector("button[type=submit]");
    button.disabled = true;
    button.textContent = "Logging in...";

    const { data, error } = await db.auth.signInWithPassword({
      email: $("loginEmail").value.trim(),
      password: $("loginPassword").value
    });

    button.disabled = false;
    button.textContent = "Log In";

    if (error) throw error;

    currentUser = data.user;
    profile = data.user.user_metadata || {};
    await enterApp();
  } catch (error) {
    message("authMessage", error.message);
    const button = $("loginForm").querySelector("button[type=submit]");
    button.disabled = false;
    button.textContent = "Log In";
  }
});

/* LOG OUT */
$("logoutBtn").addEventListener("click", async () => {
  if (!db) return;

  const { error } = await db.auth.signOut();

  if (error) {
    alert(error.message);
    return;
  }

  currentUser = null;
  profile = {};
  entries = [];
  showScreen("welcomePage");
});

/* OPEN DASHBOARD */
async function enterApp() {
  $("greeting").textContent =
    "Hello, " + (profile.full_name || currentUser.email) + "!";

  const type = profile.account_type || "student";

  $("accountInfo").textContent =
    type === "student" ? "Student account" :
    type === "working" ? "Working / Office account" :
    "Other account";

  $("incomeLabelCard").textContent =
    type === "student" ? "Monthly pocket money" : "Monthly income";

  $("expenseDate").value = today();
  $("budgetDate").value = today();
  $("incomeDate").value = today();

  showScreen("appPage");
  openPage("homePage");

  await loadEntries();
}

/* LOAD SUPABASE ENTRIES */
async function loadEntries() {
  try {
    const { data, error } = await db
      .from("smartspend_entries")
      .select("*")
      .eq("user_id", currentUser.id)
      .order("record_date", { ascending: false });

    if (error) throw error;

    entries = data || [];
    renderDashboard();
    renderHistory();
  } catch (error) {
    alert("Loading entries failed: " + error.message);
  }
}

/* MONTHLY TOTALS */
function totals() {
  const current = monthNow();

  const list = entries.filter(entry =>
    String(entry.record_date).slice(0, 7) === current
  );

  const base = Number(profile.monthly_income || 0);

  const expense = list
    .filter(entry => entry.entry_type === "expense")
    .reduce((sum, entry) => sum + Number(entry.amount), 0);

  const extra = list
    .filter(entry => entry.entry_type === "income")
    .reduce((sum, entry) => sum + Number(entry.amount), 0);

  const budgets = list.filter(entry => entry.entry_type === "budget");
  const budget = budgets.length ? Number(budgets[0].amount) : 0;

  const income = base + extra;
  const balance = income - expense;
  const ratio = income > 0 ? expense / income * 100 : 0;

  return { base, extra, income, expense, budget, balance, ratio };
}

/* DASHBOARD */
function renderDashboard() {
  const t = totals();

  $("incomeTotal").textContent = money(t.income);
  $("expenseTotal").textContent = money(t.expense);
  $("balanceTotal").textContent = money(t.balance);
  $("budgetTotal").textContent = t.budget ? money(t.budget) : "Not set";

  $("ratioText").textContent = t.ratio.toFixed(1) + "% spent";
  $("ratioBar").style.width = Math.min(t.ratio, 100) + "%";

  $("ratioInfo").textContent = t.income
    ? money(t.expense) + " spent from " + money(t.income)
    : "Add monthly income to calculate your ratio.";

  const alertBox = $("budgetAlert");
  alertBox.classList.add("hidden");

  if (t.budget && t.expense > t.budget) {
    alertBox.textContent =
      "Warning! You exceeded your budget by " +
      money(t.expense - t.budget);
    alertBox.classList.remove("hidden");
  } else if (t.balance < 0) {
    alertBox.textContent = "Warning! Expenses are higher than income.";
    alertBox.classList.remove("hidden");
  }

  renderRecent();
}

/* SAVE RECORD */
async function saveRecord(record, messageId, successText) {
  try {
    const { error } = await db
      .from("smartspend_entries")
      .insert({
        user_id: currentUser.id,
        entry_type: record.entry_type,
        title: record.title,
        category: record.category || null,
        amount: record.amount,
        record_date: record.record_date
      });

    if (error) throw error;

    message(messageId, successText, true);
    await loadEntries();
    return true;
  } catch (error) {
    message(messageId, error.message);
    return false;
  }
}

/* ADD EXPENSE */
$("expenseForm").addEventListener("submit", async event => {
  event.preventDefault();

  if (!currentUser) return;

  const amount = Number($("expenseAmount").value);

  if (!Number.isFinite(amount) || amount <= 0) {
    message("expenseMessage", "Enter a valid amount.");
    return;
  }

  const saved = await saveRecord({
    entry_type: "expense",
    title: $("expenseTitle").value.trim(),
    category: $("expenseCategory").value,
    amount,
    record_date: $("expenseDate").value
  }, "expenseMessage", "Expense saved successfully!");

  if (saved) {
    $("expenseForm").reset();
    $("expenseDate").value = today();
  }
});

/* ADD OR REPLACE THIS MONTH'S BUDGET */
function nextMonthDate() {
  const [year, month] = monthNow().split("-").map(Number);
  const d = new Date(year, month, 1);
  return d.getFullYear() + "-" +
    String(d.getMonth() + 1).padStart(2, "0") + "-01";
}

$("budgetForm").addEventListener("submit", async event => {
  event.preventDefault();

  if (!currentUser) return;

  const amount = Number($("budgetAmount").value);
  const date = $("budgetDate").value;

  if (!Number.isFinite(amount) || amount <= 0) {
    message("budgetMessage", "Enter a valid budget amount.");
    return;
  }

  if (!date || date.slice(0, 7) !== monthNow()) {
    message("budgetMessage", "Choose a date in the current month.");
    return;
  }

  try {
    const { error: deleteError } = await db
      .from("smartspend_entries")
      .delete()
      .eq("user_id", currentUser.id)
      .eq("entry_type", "budget")
      .gte("record_date", monthNow() + "-01")
      .lt("record_date", nextMonthDate());

    if (deleteError) throw deleteError;

    const saved = await saveRecord({
      entry_type: "budget",
      title: $("budgetTitle").value.trim(),
      category: "Monthly",
      amount,
      record_date: date
    }, "budgetMessage", "Monthly budget saved!");

    if (saved) {
      $("budgetForm").reset();
      $("budgetTitle").value = "Monthly Budget";
      $("budgetDate").value = today();
    }
  } catch (error) {
    message("budgetMessage", error.message);
  }
});

/* ADD EXTRA INCOME */
$("incomeForm").addEventListener("submit", async event => {
  event.preventDefault();

  if (!currentUser) return;

  const amount = Number($("incomeAmount").value);

  if (!Number.isFinite(amount) || amount <= 0) {
    message("incomeMessage", "Enter a valid amount.");
    return;
  }

  const saved = await saveRecord({
    entry_type: "income",
    title: $("incomeTitle").value.trim(),
    category: "Extra Income",
    amount,
    record_date: $("incomeDate").value
  }, "incomeMessage", "Income saved successfully!");

  if (saved) {
    $("incomeForm").reset();
    $("incomeDate").value = today();
  }
});

/* TRANSACTION DISPLAY */
function transactionElement(entry) {
  const row = document.createElement("div");
  row.className = "transaction";

  const detail = document.createElement("div");
  const title = document.createElement("strong");
  const sub = document.createElement("small");

  title.textContent = entry.title;
  sub.textContent = entry.category + " • " + entry.record_date;
  detail.append(title, sub);

  const value = document.createElement("span");
  value.className = "value " + entry.entry_type;

  const sign = entry.entry_type === "expense" ? "−" :
    entry.entry_type === "income" ? "+" : "";

  value.textContent = sign + money(entry.amount);

  row.append(detail, value);
  return row;
}

function renderRecent() {
  const box = $("recentList");
  box.replaceChildren();

  if (!entries.length) {
    box.textContent = "No transactions yet.";
    return;
  }

  entries.slice(0, 5).forEach(entry => {
    box.append(transactionElement(entry));
  });
}

function renderHistory() {
  const box = $("historyList");
  box.replaceChildren();

  if (!entries.length) {
    box.textContent = "No transactions yet.";
    return;
  }

  entries.forEach(entry => {
    box.append(transactionElement(entry));
  });
}

/* MONTHLY REPORT */
function renderReport() {
  const t = totals();

  $("reportMonth").textContent = new Date().toLocaleDateString("en-IN", {
    month: "long",
    year: "numeric"
  });

  $("rBase").textContent = money(t.base);
  $("rExtra").textContent = money(t.extra);
  $("rIncome").textContent = money(t.income);
  $("rExpense").textContent = money(t.expense);
  $("rBalance").textContent = money(t.balance);
  $("rRatio").textContent = t.ratio.toFixed(1) + "%";
}

/* RESTORE LOGIN SESSION */
async function startApp() {
  if (!db) {
    $("welcomeMessage").textContent =
      "Supabase library did not load. Check your internet and reload.";
    return;
  }

  if (SUPABASE_KEY === "PASTE_YOUR_PUBLISHABLE_KEY_HERE") {
    $("welcomeMessage").textContent =
      "Add your Supabase publishable key in script.js before logging in.";
    return;
  }

  try {
    const { data, error } = await db.auth.getSession();
    if (error) throw error;

    if (data.session) {
      currentUser = data.session.user;
      profile = currentUser.user_metadata || {};
      await enterApp();
    }
  } catch (error) {
    $("welcomeMessage").textContent = error.message;
  }
}

/* START APP */
startApp();
