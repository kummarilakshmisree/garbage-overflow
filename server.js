require("dotenv").config();

const express = require("express");
const path = require("path");
const fs = require("fs");
const crypto = require("crypto");
const multer = require("multer");
const jwt = require("jsonwebtoken");
const bcrypt = require("bcryptjs");
const helmet = require("helmet");
const rateLimit = require("express-rate-limit");

const app = express();

const PORT = process.env.PORT || 3000;
const JWT_SECRET = process.env.JWT_SECRET;
const ADMIN_USERNAME = process.env.ADMIN_USERNAME || "admin";
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD;

const DATA_DIR = path.join(__dirname, "data");
const UPLOAD_DIR = path.join(__dirname, "uploads");
const DB_FILE = path.join(DATA_DIR, "reports.json");

fs.mkdirSync(DATA_DIR, { recursive: true });
fs.mkdirSync(UPLOAD_DIR, { recursive: true });

if (!fs.existsSync(DB_FILE)) {
    fs.writeFileSync(DB_FILE, "[]");
}

app.use(helmet({
    crossOriginResourcePolicy: { policy: "cross-origin" }
}));

app.use(express.json());
app.use(express.urlencoded({ extended: true }));

app.use(express.static(path.join(__dirname, "public")));
app.use("/uploads", express.static(UPLOAD_DIR));

const reportLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 10
});

function readReports() {
    return JSON.parse(fs.readFileSync(DB_FILE, "utf8"));
}

function writeReports(reports) {
    fs.writeFileSync(DB_FILE, JSON.stringify(reports, null, 2));
}

function generateTrackingCode() {
    return "GOC-" + crypto.randomBytes(3).toString("hex").toUpperCase();
}

const storage = multer.diskStorage({
    destination: function (req, file, cb) {
        cb(null, UPLOAD_DIR);
    },
    filename: function (req, file, cb) {
        const extension = path.extname(file.originalname);
        cb(null, crypto.randomUUID() + extension);
    }
});

const upload = multer({
    storage: storage,
    limits: { fileSize: 5 * 1024 * 1024 },
    fileFilter: function (req, file, cb) {
        const allowedTypes = ["image/jpeg", "image/png", "image/webp"];
        if (!allowedTypes.includes(file.mimetype)) {
            return cb(new Error("Only JPG, PNG and WEBP images are allowed."));
        }
        cb(null, true);
    }
});

function requireAdmin(req, res, next) {
    const header = req.headers.authorization || "";
    const token = header.startsWith("Bearer ") ? header.slice(7) : "";

    if (!token) {
        return res.status(401).json({ error: "Admin login required." });
    }

    try {
        const decoded = jwt.verify(token, JWT_SECRET);
        if (decoded.role !== "admin") {
            throw new Error("Invalid role");
        }
        req.admin = decoded;
        next();
    } catch (error) {
        res.status(401).json({ error: "Session expired. Login again." });
    }
}

app.post("/api/admin/login", async (req, res) => {
    const { username, password } = req.body;

    if (
        username !== ADMIN_USERNAME ||
        typeof password !== "string" ||
        !ADMIN_PASSWORD ||
        !JWT_SECRET
    ) {
        return res.status(401).json({ error: "Incorrect username or password." });
    }

    const passwordHash = await bcrypt.hash(ADMIN_PASSWORD, 10);
    const valid = await bcrypt.compare(password, passwordHash);

    if (!valid) {
        return res.status(401).json({ error: "Incorrect username or password." });
    }

    const token = jwt.sign(
        { role: "admin", username: username },
        JWT_SECRET,
        { expiresIn: "8h" }
    );

    res.json({ token: token, username: username });
});

app.post("/api/reports", reportLimiter, upload.single("photo"), (req, res) => {
    const { name, phone, location, description, latitude, longitude } = req.body;

    if (!name || !phone || !location || !description) {
        if (req.file) {
            fs.unlinkSync(req.file.path);
        }
        return res.status(400).json({ error: "Please fill all required fields." });
    }

    const reports = readReports();
    let trackingCode = generateTrackingCode();
    while (reports.some(r => r.trackingCode === trackingCode)) {
        trackingCode = generateTrackingCode();
    }

    const report = {
        id: crypto.randomUUID(),
        trackingCode: trackingCode,
        name: name.trim(),
        phone: phone.trim(),
        location: location.trim(),
        description: description.trim(),
        latitude: latitude ? Number(latitude) : null,
        longitude: longitude ? Number(longitude) : null,
        photo: req.file ? "/uploads/" + req.file.filename : null,
        status: "Pending",
        assignedTo: "",
        adminNote: "",
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
    };

    reports.unshift(report);
    writeReports(reports);

    res.status(201).json({
        message: "Report submitted successfully.",
        trackingCode: trackingCode
    });
});

app.get("/api/reports/track/:code", (req, res) => {
    const code = req.params.code.toUpperCase();
    const reports = readReports();
    const report = reports.find(r => r.trackingCode === code);

    if (!report) {
        return res.status(404).json({ error: "Report not found." });
    }

    res.json({
        trackingCode: report.trackingCode,
        location: report.location,
        description: report.description,
        photo: report.photo,
        status: report.status,
        adminNote: report.adminNote,
        createdAt: report.createdAt,
        updatedAt: report.updatedAt
    });
});

app.get("/api/admin/reports", requireAdmin, (req, res) => {
    const reports = readReports();
    res.json(reports);
});

app.patch("/api/admin/reports/:id", requireAdmin, (req, res) => {
    const { status, assignedTo, adminNote } = req.body;
    const allowedStatuses = ["Pending", "Assigned", "In Progress", "Collected"];
    const reports = readReports();
    const report = reports.find(r => r.id === req.params.id);

    if (!report) {
        return res.status(404).json({ error: "Report not found." });
    }

    if (status !== undefined) {
        if (!allowedStatuses.includes(status)) {
            return res.status(400).json({ error: "Invalid status." });
        }
        report.status = status;
    }

    if (assignedTo !== undefined) {
        report.assignedTo = String(assignedTo).trim();
    }

    if (adminNote !== undefined) {
        report.adminNote = String(adminNote).trim();
    }

    report.updatedAt = new Date().toISOString();
    writeReports(reports);

    res.json({ message: "Report updated successfully.", report: report });
});

app.get("/api/health", (req, res) => {
    res.json({ status: "Server is running" });
});

app.use((err, req, res, next) => {
    res.status(400).json({ error: err.message || "Something went wrong." });
});

app.listen(PORT, () => {
    console.log(`Server running at http://localhost:${PORT}`);
});
