const $ = (id) => document.getElementById(id);

$("show").addEventListener("click", () => {
  const show = $("password").type === "password";
  $("password").type = show ? "text" : "password";
  $("show").setAttribute("aria-pressed", show);
});

$("login").addEventListener("submit", async (event) => {
  event.preventDefault();
  const button = $("submit");
  const label = button.textContent;
  button.disabled = true;
  button.textContent = "Signing in...";
  $("error").hidden = true;
  let problem = "No connection to the server. Check your internet and try again.";
  try {
    const response = await fetch("/admin/api/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username: $("username").value, password: $("password").value }),
    });
    // Back to the page that asked for the login, such as #payments/12.
    if (response.ok) return location.replace("/admin" + location.hash);
    problem = (await response.json().catch(() => ({}))).message || "Unable to sign in. Please try again.";
  } catch { /* no connection */ }
  $("error").textContent = problem;
  $("error").hidden = false;
  button.disabled = false;
  button.textContent = label;
});
