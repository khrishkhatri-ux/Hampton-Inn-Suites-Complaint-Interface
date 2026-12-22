(function () {
  const form = document.getElementById("complaint-form");
  const thanks = document.getElementById("thanks");
  const sendError = document.getElementById("send-error");
  const button = form.querySelector("button[type=submit]");
  const FRONT_DESK = "719-539-7850";
  // Kept across retries so a repeated send is not saved twice.
  let submissionId = crypto.randomUUID();

  document.getElementById("offline").hidden = window.api.connected;

  function check(name, valid) {
    document.getElementById(name + "-error").hidden = valid;
    const field = form.elements[name];
    if (field instanceof RadioNodeList) {
      field.forEach((input) => input.setAttribute("aria-invalid", String(!valid)));
      return valid ? null : field[0];
    }
    field.setAttribute("aria-invalid", String(!valid));
    return valid ? null : field;
  }

  function firstInvalid() {
    const { category, staying, details, email } = form.elements;
    return [
      check("category", category.value !== ""),
      check("staying", staying.value !== ""),
      check("details", details.value.trim() !== ""),
      check("email", email.validity.valid),
    ].find(Boolean);
  }

  function showError(text) {
    sendError.textContent = text;
    sendError.hidden = false;
  }

  form.addEventListener("input", (event) => {
    if (document.getElementById(event.target.name + "-error")) check(event.target.name, true);
  });

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    sendError.hidden = true;
    const invalid = firstInvalid();
    if (invalid) return invalid.focus();
    if (!window.api.connected) {
      return showError(`Your message was not sent because this form isn't connected yet. Please call the front desk at ${FRONT_DESK}.`);
    }

    const complaint = Object.fromEntries(new FormData(form));
    button.disabled = true;
    button.textContent = "Sending…";
    try {
      const reply = await window.api.call({ action: "submit", submissionId, complaint });
      document.getElementById("reference").textContent = reply.id;
      document.getElementById("reply-note").textContent =
        complaint.email.trim() || complaint.phone.trim()
          ? "The manager can reach you with the contact details you left."
          : "You didn't leave contact details, so the manager can't reply to you directly.";
      form.hidden = true;
      thanks.hidden = false;
      thanks.focus();
    } catch (error) {
      showError(error.fromServer
        ? error.message
        : `We couldn't confirm that your message was sent. Check your connection and try again, or call the front desk at ${FRONT_DESK}.`);
    } finally {
      button.disabled = false;
      button.textContent = "Send to the manager";
    }
  });

  document.getElementById("another").addEventListener("click", () => {
    form.reset();
    submissionId = crypto.randomUUID();
    thanks.hidden = true;
    form.hidden = false;
    form.elements.category[0].focus();
  });
})();
