require("dotenv").config();
const express = require("express");
const twilio = require("twilio");
const { chat } = require("./claude");

const app = express();
app.use(express.urlencoded({ extended: false }));
app.use(express.json());

const { TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, TWILIO_WHATSAPP_FROM, PORT = 3000 } = process.env;

// Validate incoming Twilio requests in production
function validateTwilio(req, res, next) {
  if (process.env.NODE_ENV !== "production") return next();
  const valid = twilio.validateRequest(
    TWILIO_AUTH_TOKEN,
    req.headers["x-twilio-signature"],
    `${req.protocol}://${req.get("host")}${req.originalUrl}`,
    req.body
  );
  if (!valid) return res.status(403).send("Forbidden");
  next();
}

// WhatsApp webhook
app.post("/webhook", validateTwilio, async (req, res) => {
  const from = req.body.From;       // e.g. whatsapp:+1234567890
  const body = req.body.Body?.trim();

  if (!from || !body) return res.sendStatus(200);

  console.log(`[${new Date().toISOString()}] ${from}: ${body}`);

  // Respond immediately so Twilio doesn't time out, then send reply async
  res.sendStatus(200);

  try {
    const reply = await chat(from, body);
    await sendWhatsApp(from, reply);
  } catch (err) {
    console.error("Error:", err);
    await sendWhatsApp(from, "Error processing your request. Check server logs.");
  }
});

// Health check
app.get("/", (req, res) => res.json({ status: "ok", time: new Date() }));

async function sendWhatsApp(to, message) {
  const client = twilio(TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN);
  // WhatsApp messages max 1600 chars — split if needed
  const chunks = chunkMessage(message, 1500);
  for (const chunk of chunks) {
    await client.messages.create({
      from: TWILIO_WHATSAPP_FROM,
      to,
      body: chunk,
    });
  }
}

function chunkMessage(text, maxLen) {
  if (text.length <= maxLen) return [text];
  const chunks = [];
  let i = 0;
  while (i < text.length) {
    chunks.push(text.slice(i, i + maxLen));
    i += maxLen;
  }
  return chunks;
}

app.listen(PORT, () => {
  console.log(`WhatsApp-Claude bridge running on port ${PORT}`);
  console.log(`Webhook URL: http://localhost:${PORT}/webhook`);
});
