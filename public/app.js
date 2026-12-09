const reportForm = document.getElementById("reportForm");
const reportMessage = document.getElementById("reportMessage");
const submitButton = document.getElementById("submitButton");
const locationButton = document.getElementById("locationButton");

locationButton.addEventListener("click", function () {
    if (!navigator.geolocation) {
        reportMessage.textContent = "Location is not supported by this browser.";
        return;
    }

    locationButton.disabled = true;
    locationButton.textContent = "Getting location...";

    navigator.geolocation.getCurrentPosition(
        function (position) {
            const latitude = position.coords.latitude;
            const longitude = position.coords.longitude;
            document.getElementById("latitude").value = latitude;
            document.getElementById("longitude").value = longitude;

            const locationInput = document.getElementById("location");
            if (!locationInput.value.trim()) {
                locationInput.value = `Current location (${latitude.toFixed(5)}, ${longitude.toFixed(5)})`;
            }

            reportMessage.textContent = "Location captured successfully.";
            locationButton.disabled = false;
            locationButton.textContent = "◎ Use My Current Location";
        },
        function () {
            reportMessage.textContent = "Unable to get location. Please type it manually.";
            locationButton.disabled = false;
            locationButton.textContent = "◎ Use My Current Location";
        }
    );
});

reportForm.addEventListener("submit", async function (event) {
    event.preventDefault();
    submitButton.disabled = true;
    submitButton.textContent = "Submitting...";

    try {
        const response = await fetch("/api/reports", {
            method: "POST",
            body: new FormData(reportForm)
        });
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || "Unable to submit report.");

        reportMessage.textContent = "Report submitted successfully! Your tracking code is: " + data.trackingCode + ". Please save this code.";
        reportForm.reset();
    } catch (error) {
        reportMessage.textContent = error.message || "Something went wrong.";
    } finally {
        submitButton.disabled = false;
        submitButton.textContent = "Submit Report →";
    }
});

document.getElementById("trackForm").addEventListener("submit", async function (event) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    const code = formData.get("code").trim();
    const result = document.getElementById("trackResult");
    result.textContent = "Checking report...";

    try {
        const response = await fetch(`/api/reports/track/${encodeURIComponent(code)}`);
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || "Unable to find report.");

        const card = document.createElement("div");
        card.className = "result-card";
        const title = document.createElement("h3");
        title.textContent = data.trackingCode;
        const status = document.createElement("p");
        status.textContent = "Status: " + data.status;
        const location = document.createElement("p");
        location.textContent = "Location: " + data.location;
        const description = document.createElement("p");
        description.textContent = data.description;
        const note = document.createElement("p");
        note.textContent = data.adminNote ? "Team update: " + data.adminNote : "No additional team update yet.";
        card.append(title, status, location, description, note);

        if (data.photo) {
            const image = document.createElement("img");
            image.src = data.photo;
            image.alt = "Uploaded garbage report";
            card.append(image);
        }
        result.replaceChildren(card);
    } catch (error) {
        result.textContent = error.message;
    }
});
