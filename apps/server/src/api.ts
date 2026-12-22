
import app from "./api/routes/app.js";

const PORT = 3001;

app.listen(PORT, "127.0.0.1", () => {
  console.log(
    `SecureOps REST API running at http://127.0.0.1:${PORT}`
  );
});
