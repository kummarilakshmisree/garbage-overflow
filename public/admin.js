const loginPanel = document.getElementById("loginPanel");
const dashboard = document.getElementById("dashboard");
const loginMessage = document.getElementById("loginMessage");
let adminToken = sessionStorage.getItem("cleancity_admin_token") || "";

function escapeHtml(value = "") {
    return String(value).replace(/[&<>"']/g, char => ({
        "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#039;"
    }[char]));
}

function setLoggedIn(loggedIn) {
    loginPanel.hidden = loggedIn;
    dashboard.hidden = !loggedIn;
}

async function api(url, options = {}) {
    const response = await fetch(url, {
        ...options,
        headers: {
            ...(options.headers || {}),
            Authorization: `Bearer ${adminToken}`,
            "Content-Type": "application/json"
        }
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "Request failed.");
    return data;
}

document.getElementById("loginForm").addEventListener("submit", async function (event) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);

    try {
        const response = await fetch("/api/admin/login", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                username: formData.get("username"),
                password: formData.get("password")
            })
        });
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || "Login failed.");

        adminToken = data.token;
        sessionStorage.setItem("cleancity_admin_token", adminToken);
        setLoggedIn(true);
        loadReports();
    } catch (error) {
        loginMessage.textContent = error.message;
    }
});

async function loadReports() {
    const list = document.getElementById("reportsList");
    list.textContent = "Loading reports...";

    try {
        const reports = await api("/api/admin/reports");
        const counts = {
            Total: reports.length,
            Pending: reports.filter(r => r.status === "Pending").length,
            "In Progress": reports.filter(r => r.status === "In Progress").length,
            Collected: reports.filter(r => r.status === "Collected").length
        };

        document.getElementById("stats").innerHTML = Object.entries(counts).map(([label, count]) => `
            <div class="stat-card"><span>${escapeHtml(label)}</span><strong>${count}</strong></div>
        `).join("");

        if (reports.length === 0) {
            list.textContent = "No reports available.";
            return;
        }

        list.innerHTML = reports.map(report => `
            <article class="report-card" data-id="${escapeHtml(report.id)}">
                <h3>${escapeHtml(report.trackingCode)} - ${escapeHtml(report.name)}</h3>
                <p>Location: ${escapeHtml(report.location)}</p>
                <p>Phone: ${escapeHtml(report.phone)}</p>
                <p>Description: ${escapeHtml(report.description)}</p>
                ${report.photo ? `<img class="report-photo" src="${escapeHtml(report.photo)}" alt="Report photo">` : ""}
                <div class="report-controls">
                    <label>Status<select class="status-input">
                        ${["Pending", "Assigned", "In Progress", "Collected"].map(status => `
                            <option ${status === report.status ? "selected" : ""}>${status}</option>
                        `).join("")}
                    </select></label>
                    <label>Assigned Team<input class="assigned-input" value="${escapeHtml(report.assignedTo)}" placeholder="Team name"></label>
                    <label>Update for Resident<input class="note-input" value="${escapeHtml(report.adminNote)}" placeholder="Enter update"></label>
                    <button class="primary-button save-button" type="button">Save</button>
                </div>
                <p class="form-message update-message" role="status"></p>
            </article>
        `).join("");

        list.querySelectorAll(".save-button").forEach(button => {
            button.addEventListener("click", async function () {
                const card = button.closest(".report-card");
                const message = card.querySelector(".update-message");
                button.disabled = true;

                try {
                    await api(`/api/admin/reports/${encodeURIComponent(card.dataset.id)}`, {
                        method: "PATCH",
                        body: JSON.stringify({
                            status: card.querySelector(".status-input").value,
                            assignedTo: card.querySelector(".assigned-input").value,
                            adminNote: card.querySelector(".note-input").value
                        })
                    });
                    message.textContent = "Report updated successfully.";
                    await loadReports();
                } catch (error) {
                    message.textContent = error.message;
                } finally {
                    button.disabled = false;
                }
            });
        });
    } catch (error) {
        list.textContent = error.message;
        if (error.message.toLowerCase().includes("session")) logout();
    }
}

function logout() {
    adminToken = "";
    sessionStorage.removeItem("cleancity_admin_token");
    setLoggedIn(false);
}

document.getElementById("logoutButton").addEventListener("click", logout);
document.getElementById("refreshButton").addEventListener("click", loadReports);

if (adminToken) {
    setLoggedIn(true);
    loadReports();
} else {
    setLoggedIn(false);
}
