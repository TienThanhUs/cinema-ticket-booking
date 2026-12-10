import cors from 'cors';
import express from 'express';

const app = express();
const PORT = process.env.PORT || 4002;

app.use(cors());
app.use(express.json());

app.get('/health', (_req, res) => {
  res.json({ status: 'ok', service: 'notification' });
});

app.listen(PORT, () => {
  console.log(`notification service listening on port ${PORT}`);
});
