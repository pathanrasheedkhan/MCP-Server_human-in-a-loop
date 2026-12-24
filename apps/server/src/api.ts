
import { validateApiConfiguration } from "./config.js";
import app from "./api/routes/app.js";

validateApiConfiguration();

const PORT = Number.parseInt(process.env.PORT ?? "3001", 10);
const HOST = process.env.HOST ?? (process.env.NODE_ENV === "production" ? "0.0.0.0" : "127.0.0.1");

if (!Number.isInteger(PORT) || PORT < 0 || PORT > 65535) {
  throw new Error("PORT must be an integer between 0 and 65535");
}

app.listen(PORT, HOST, () => {
  console.log(
    `SecureOps REST API running on ${HOST}:${PORT}`
  );
});
