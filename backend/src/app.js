
import "dotenv/config";

import express from "express";
import { createServer } from "node:http";
import mongoose from "mongoose";
import cors from "cors";

import { connectToSocket } from "./controllers/socketManager.js";
import userRoutes from "./routes/users.routes.js";

const app = express();
const server = createServer(app);

connectToSocket(server);

const PORT = process.env.PORT || 8000;
const RAW_MONGODB_URI = (process.env.MONGODB_URI || "").trim();
const MONGODB_URI = RAW_MONGODB_URI
    .replace(/^MONGODB_URI\s*=\s*/i, "")
    .replace(/^["']|["']$/g, "")
    .trim();
const FRONTEND_URL = process.env.FRONTEND_URL
    ? process.env.FRONTEND_URL.trim().replace(/\/$/, "")
    : "*";

app.use(cors({
    origin: FRONTEND_URL,
}));

app.use(express.json({ limit: "40kb" }));
app.use(express.urlencoded({
    limit: "40kb",
    extended: true
}));

app.get("/", (req, res) => {
    res.json({ status: "LinkRoom backend is running" });
});

app.use("/api/v1/users", userRoutes);

const startServer = async () => {
    try {
        if (!MONGODB_URI) {
            throw new Error("MONGODB_URI is missing in .env");
        }

        const connection = await mongoose.connect(MONGODB_URI);

        console.log(
            "MongoDB Connected:",
            connection.connection.host
        );

        server.listen(PORT, () => {
            console.log(`Server running on port ${PORT}`);
        });

    } catch (error) {
        console.error("Backend Error:", error.message);
        console.error(
            "MONGODB_URI check -> startsWith mongodb:",
            MONGODB_URI.startsWith("mongodb://") || MONGODB_URI.startsWith("mongodb+srv://"),
            "| length:",
            MONGODB_URI.length
        );
        process.exit(1);
    }
};

startServer();
