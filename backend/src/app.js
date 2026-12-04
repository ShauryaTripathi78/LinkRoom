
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
const MONGODB_URI = process.env.MONGODB_URI;

app.use(cors());

app.use(express.json({ limit: "40kb" }));
app.use(express.urlencoded({
    limit: "40kb",
    extended: true
}));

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
        process.exit(1);
    }
};

startServer();
