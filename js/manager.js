(function () {
  const $ = (id) => document.getElementById(id);
  const demo = new URLSearchParams(location.search).has("demo");
  const STATUSES = ["New", "In progress", "Resolved"];
  const KEY = "manager-passcode";
  let passcode = "";
  let complaints = [];
  let filter = "Open";

  const hoursAgo = (hours) => new Date(Date.now() - hours * 3600000).toISOString();
  const SAMPLE = [
    { id: "S-DEMO1", createdAt: hoursAgo(1), category: "Heat, AC or plumbing", staying: "yes", room: "214", name: "Sample Guest A", email: "guest.a@example.com", phone: "", details: "The heater in our room keeps shutting off after about ten minutes. It was cold all night.", status: "New", notes: "", notified: "yes" },
    { id: "S-DEMO2", createdAt: hoursAgo(20), category: "Noise", staying: "yes", room: "118", name: "Sample Guest B", email: "", phone: "719-555-0142", details: "Loud voices in the hallway until around 1 AM.", status: "In progress", notes: "Offered a room on the quiet side.", notified: "yes" },
    { id: "S-DEMO3", createdAt: hoursAgo(75), category: "Billing", staying: "no", room: "", name: "", email: "", phone: "", details: "I was charged a pet fee but we didn't bring a pet.", status: "Resolved", notes: "Fee refunded.", notified: "yes" },
  ];

  const call = (payload) => window.api.call({ ...payload, passcode });

  function show(element, text) {
    element.textContent = text;
    element.hidden = !text;
  }

  function messageFor(error) {
    return error.fromServer ? error.message : "Couldn't reach the complaint list. Check your connection and try again.";
  }

  function inFilter(complaint, name) {
    if (name === "All") return true;
    if (name === "Open") return complaint.status !== "Resolved";
    return complaint.status === name;
  }

  function renderTabs() {
    $("tabs").replaceChildren(...["Open", ...STATUSES, "All"].map((name) => {
      const tab = document.createElement("button");
      tab.type = "button";
      tab.textContent = `${name} ${complaints.filter((c) => inFilter(c, name)).length}`;
      tab.setAttribute("aria-pressed", String(name === filter));
      tab.addEventListener("click", () => {
        filter = name;
        render();
        $("tabs").querySelector('[aria-pressed="true"]').focus();
      });
      return tab;
    }));
  }

  function link(href, text) {
    const a = document.createElement("a");
    a.href = href;
    a.textContent = text;
    return a;
  }

  // Guest text is only ever set through textContent, never as HTML.
  function renderComplaint(complaint) {
    const item = $("complaint-template").content.firstElementChild.cloneNode(true);
    const find = (selector) => item.querySelector(selector);
    const status = find(".status");
    const showStatus = () => {
      status.textContent = complaint.status;
      status.dataset.status = complaint.status;
    };
    showStatus();
    find(".category").textContent = complaint.category;
    find(".preview").textContent = complaint.details;
    find(".who").textContent = [
      complaint.room && `Room ${complaint.room}`,
      complaint.staying === "yes" ? "still here when sent" : "checked out",
    ].filter(Boolean).join(", ").replace(/^\w/, (letter) => letter.toUpperCase());
    const time = find("time");
    time.dateTime = complaint.createdAt;
    time.textContent = new Date(complaint.createdAt).toLocaleString("en-US", {
      timeZone: "America/Denver", month: "short", day: "numeric", hour: "numeric", minute: "2-digit",
    });
    find(".details").textContent = complaint.details;

    const contact = find(".contact");
    contact.append(complaint.name || "No name given");
    if (complaint.email) {
      const subject = encodeURIComponent(`Your stay at Hampton Inn & Suites Salida (${complaint.id})`);
      contact.append(" · ", link(`mailto:${encodeURIComponent(complaint.email)}?subject=${subject}`, complaint.email));
    }
    if (complaint.phone) contact.append(" · ", link(`tel:${complaint.phone.replace(/[^\d+]/g, "")}`, complaint.phone));
    if (!complaint.email && !complaint.phone) contact.append(" · No contact details");
    find(".reference").textContent = `Reference ${complaint.id}` +
      (complaint.notified === "yes" ? "" : ". The email alert for this one didn't go out.");

    const form = find(".update");
    const saved = find(".saved");
    const button = form.querySelector("button");
    form.elements.status.value = complaint.status;
    form.elements.notes.value = complaint.notes;
    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      const changes = { status: form.elements.status.value, notes: form.elements.notes.value };
      button.disabled = true;
      saved.textContent = "Saving…";
      try {
        if (!demo) await call({ action: "update", id: complaint.id, ...changes });
        Object.assign(complaint, changes);
        showStatus();
        renderTabs();
        saved.textContent = demo ? "Changed in this sample only" : "Saved";
      } catch (error) {
        saved.textContent = `Not saved. ${messageFor(error)}`;
      } finally {
        button.disabled = false;
      }
    });
    return item;
  }

  function render() {
    renderTabs();
    const query = $("search").value.trim().toLowerCase();
    const visible = complaints.filter((c) => inFilter(c, filter) &&
      [c.id, c.name, c.room, c.email, c.phone, c.category, c.details, c.notes].join(" ").toLowerCase().includes(query));
    $("list").replaceChildren(...visible.map(renderComplaint));
    show($("empty"), visible.length ? "" : query ? "No complaints match that search."
      : filter === "Open" ? "No open complaints." : "Nothing here.");
  }

  async function load() {
    complaints = demo ? SAMPLE : (await call({ action: "list" })).complaints;
    $("sign-in").hidden = true;
    $("board").hidden = false;
    $("sign-out").hidden = demo;
    render();
  }

  function signOut() {
    sessionStorage.removeItem(KEY);
    location.reload();
  }

  async function signIn(code) {
    const button = $("sign-in-form").querySelector("button");
    button.disabled = true;
    show($("sign-in-error"), "");
    passcode = code;
    try {
      await load();
      sessionStorage.setItem(KEY, code);
    } catch (error) {
      if (error.code === "passcode") sessionStorage.removeItem(KEY);
      show($("sign-in-error"), messageFor(error));
    } finally {
      button.disabled = false;
    }
  }

  $("sign-in-form").addEventListener("submit", (event) => {
    event.preventDefault();
    if (window.api.connected) signIn($("passcode").value.trim());
  });
  $("sign-out").addEventListener("click", signOut);
  $("search").addEventListener("input", render);
  $("refresh").addEventListener("click", async () => {
    $("refresh").disabled = true;
    show($("board-error"), "");
    try {
      await load();
    } catch (error) {
      show($("board-error"), messageFor(error));
    } finally {
      $("refresh").disabled = false;
    }
  });

  $("offline").hidden = window.api.connected || demo;
  $("demo-note").hidden = !demo;
  if (demo) load();
  else if (window.api.connected && sessionStorage.getItem(KEY)) signIn(sessionStorage.getItem(KEY));
})();
