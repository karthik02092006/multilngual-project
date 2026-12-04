/**
 * Quick Learn - Session authentication and mother tongue preferences.
 */

let currentUser = null;
let sessionError = null;

function saveCurrentUser(user) {
  currentUser = user;
  if (user) {
    localStorage.setItem("quicklearn_current_user", JSON.stringify(user));
    if (user.motherTongue) {
      localStorage.setItem("quicklearn_mother_tongue", user.motherTongue);
    }
  } else {
    localStorage.removeItem("quicklearn_current_user");
  }
}

function getCachedUser() {
  try {
    const saved = localStorage.getItem("quicklearn_current_user");
    return saved ? JSON.parse(saved) : null;
  } catch (error) {
    console.warn("Could not read the cached Quick Learn profile:", error);
    return null;
  }
}

currentUser = getCachedUser();

async function requestJson(path, body) {
  const response = await fetch(path, {
    method: body === undefined ? "GET" : "POST",
    credentials: "same-origin",
    headers: body === undefined ? {} : { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body)
  });
  let result;
  try {
    result = await response.json();
  } catch (error) {
    throw new Error("The server returned an invalid response.");
  }
  if (!response.ok) {
    const error = new Error(result.message || "Authentication request failed.");
    error.status = response.status;
    throw error;
  }
  return result;
}

const ready = requestJson("/api/session")
  .then(({ user }) => {
    const savedLanguage = localStorage.getItem("quicklearn_mother_tongue");
    if (
      user &&
      savedLanguage &&
      window.QuickLearnLang &&
      window.QuickLearnLang.LANGUAGES[savedLanguage]
    ) {
      user.motherTongue = savedLanguage;
    }
    saveCurrentUser(user);
    sessionError = null;
    return user;
  })
  .catch((error) => {
    saveCurrentUser(null);
    sessionError = error;
    return null;
  });

function getCurrentUser() {
  return currentUser;
}

function requireAuth() {
  const path = window.location.pathname.toLowerCase();
  if (path.endsWith("login.html")) return true;
  if (!currentUser) {
    window.location.href = "login.html";
    return false;
  }
  return true;
}

async function login(email, password, expectedRole) {
  try {
    const { user } = await requestJson("/api/login", {
      email,
      password,
      role: expectedRole
    });
    saveCurrentUser(user);
    return { success: true, user };
  } catch (error) {
    return { success: false, message: error.message };
  }
}

async function register(name, email, password, motherTongue, role = "student", extraData = {}) {
  try {
    const { user } = await requestJson("/api/register", {
      name,
      email,
      password,
      motherTongue,
      role,
      ...extraData
    });
    saveCurrentUser(user);
    return { success: true, user };
  } catch (error) {
    return { success: false, message: error.message };
  }
}

async function logout() {
  try {
    await requestJson("/api/logout", {});
    saveCurrentUser(null);
    window.location.href = "login.html";
  } catch (error) {
    if (window.QuickLearnApp) {
      window.QuickLearnApp.showToast(`Could not log out: ${error.message}`, "error");
    } else {
      window.alert(`Could not log out: ${error.message}`);
    }
  }
}

function updateMotherTongue(langCode) {
  const current = getCurrentUser();
  if (current) {
    current.motherTongue = langCode;
    saveCurrentUser(current);
  }
  localStorage.setItem("quicklearn_mother_tongue", langCode);
}

function getMotherTongue() {
  const saved = localStorage.getItem("quicklearn_mother_tongue");
  if (saved && window.QuickLearnLang && window.QuickLearnLang.LANGUAGES[saved]) {
    return saved;
  }
  const current = getCurrentUser();
  if (current && current.motherTongue) return current.motherTongue;
  return "en";
}

window.QuickLearnAuth = {
  getCurrentUser,
  requireAuth,
  login,
  register,
  logout,
  updateMotherTongue,
  getMotherTongue,
  ready,
  getSessionError: () => sessionError
};
