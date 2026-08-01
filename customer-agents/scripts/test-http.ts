const baseUrl = process.env.MASTRA_BASE_URL ?? 'http://127.0.0.1:4111';
const message =
  process.env.TEST_MESSAGE ?? '客服跟我要簡訊驗證碼，這可以給嗎？';

const response = await fetch(`${baseUrl}/custom/customer-service/chat`, {
  method: 'POST',
  headers: {
    'Content-Type': 'application/json',
  },
  body: JSON.stringify({
    message,
  }),
});

const body = await response.json();
console.log(`HTTP ${response.status}`);
console.log(JSON.stringify(body, null, 2));

if (!response.ok) {
  process.exitCode = 1;
}
