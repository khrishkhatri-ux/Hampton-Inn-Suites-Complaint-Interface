// Sends one request to the Apps Script backend and returns its JSON reply.
(function () {
  const endpoint = window.SITE_CONFIG.endpoint.trim();

  async function callApi(payload) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 30000);
    try {
      const response = await fetch(endpoint, {
        method: "POST",
        // text/plain avoids a CORS preflight, which Apps Script cannot answer.
        headers: { "Content-Type": "text/plain;charset=utf-8" },
        body: JSON.stringify(payload),
        signal: controller.signal,
      });
      const data = await response.json();
      if (!data.ok) {
        const error = new Error(data.error || "Something went wrong.");
        error.fromServer = true;
        error.code = data.code;
        throw error;
      }
      return data;
    } finally {
      clearTimeout(timer);
    }
  }

  window.api = { connected: endpoint !== "", call: callApi };
})();
