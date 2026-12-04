const IS_PROD = process.env.NODE_ENV === "production";
const PROD_URL = (process.env.REACT_APP_SERVER_URL || "http://localhost:8000").trim().replace(/\/$/, "");

const server = IS_PROD ? PROD_URL : "http://localhost:8000";

export default server;
