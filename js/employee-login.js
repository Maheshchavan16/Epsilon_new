const statusMessage = document.querySelector("#employee-status");
const loginForm = document.querySelector("#employee-login-form");
const setupForm = document.querySelector("#employee-setup-form");
const dashboard = document.querySelector("#employee-dashboard");
const accountEmail = document.querySelector("#employee-account-email");

function showStatus(message, isError = false) {
  statusMessage.textContent = message;
  statusMessage.classList.toggle("employee-status--error", isError);
  statusMessage.hidden = false;
}

function showDashboard(email) {
  loginForm.hidden = true;
  setupForm.hidden = true;
  dashboard.hidden = false;
  accountEmail.textContent = email;
  statusMessage.hidden = true;
}

function setFormBusy(form, isBusy) {
  form.querySelector('button[type="submit"]').disabled = isBusy;
}

async function requestJson(path, options = {}) {
  const response = await fetch(path, {
    credentials: "same-origin",
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...options.headers,
    },
  });
  const result = await response.json();
  if (!response.ok) {
    const error = new Error(result.message || "The request could not be completed.");
    error.status = response.status;
    throw error;
  }
  return result;
}

async function loadEmployeeStatus() {
  const result = await requestJson("/api/employee/status");
  if (result.authenticated) {
    showDashboard(result.email);
    return;
  }

  if (result.setupRequired) {
    setupForm.hidden = false;
    showStatus("The employee database is ready for its first account. Use the one-time token shown in the server terminal.");
    return;
  }

  loginForm.hidden = false;
  statusMessage.hidden = true;
}

loginForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const form = new FormData(loginForm);
  setFormBusy(loginForm, true);

  try {
    const result = await requestJson("/api/employee/login", {
      method: "POST",
      body: JSON.stringify({
        email: form.get("email"),
        password: form.get("password"),
        remember: form.has("remember"),
      }),
    });
    loginForm.reset();
    showDashboard(result.email);
  } catch (error) {
    console.error("Employee sign-in failed.", error);
    showStatus(error.status === 401 || error.status === 429
      ? error.message
      : "Could not sign in. Check that the employee service is running and try again.", true);
  } finally {
    setFormBusy(loginForm, false);
  }
});

setupForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const form = new FormData(setupForm);
  if (form.get("password") !== form.get("confirmPassword")) {
    showStatus("The passwords do not match.", true);
    return;
  }

  setFormBusy(setupForm, true);
  try {
    await requestJson("/api/employee/setup", {
      method: "POST",
      headers: { "X-Employee-Setup-Token": form.get("setupToken") },
      body: JSON.stringify({
        email: form.get("email"),
        password: form.get("password"),
      }),
    });
    setupForm.reset();
    loginForm.hidden = false;
    setupForm.hidden = true;
    showStatus("Employee account created. Sign in with the new password.");
  } catch (error) {
    console.error("Initial employee account setup failed.", error);
    showStatus(error.status === 401 || error.status === 409
      ? error.message
      : "The account could not be created. Check that the employee service is running and try again.", true);
  } finally {
    setFormBusy(setupForm, false);
  }
});

document.querySelector("#employee-logout").addEventListener("click", async () => {
  try {
    await requestJson("/api/employee/logout", { method: "POST" });
    dashboard.hidden = true;
    loginForm.hidden = false;
    showStatus("You have signed out.");
  } catch (error) {
    console.error("Employee sign-out failed.", error);
    showStatus("Could not sign out. Please close this browser and contact the administrator.", true);
  }
});

loadEmployeeStatus().catch((error) => {
  console.error("Unable to reach the employee service.", error);
  showStatus("Employee sign-in is unavailable. Start the website with `npm start` and refresh this page.", true);
});
